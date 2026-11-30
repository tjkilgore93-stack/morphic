import 'server-only'

import { and, desc, eq, gt } from 'drizzle-orm'

import { getAuthProvider } from '@/lib/auth/provider'
import {
  approvalEvents,
  approvalRequests,
  moduleGrants,
  workspaceMembers,
  workspaces
} from '@/lib/db/hyperfya-workspace-schema'
import { generateId } from '@/lib/db/schema'
import { withRLS } from '@/lib/db/with-rls'
import { getHyperfyaModule } from '@/lib/hyperfya/modules'
import { authorizeHyperfyaModuleAccess } from '@/lib/hyperfya/security/module-access'
import type {
  VerifiedModuleApproval,
  VerifiedWorkspaceAccess
} from '@/lib/hyperfya/security/module-access'

export type WorkspaceRole = 'founder' | 'admin' | 'manager' | 'member'

export type WorkspaceMemberStatus = 'active' | 'suspended' | 'revoked'

export type ApprovalDecision = 'approved' | 'rejected'

async function requireCurrentUser() {
  const user = await getAuthProvider().getCurrentUser()
  if (!user) {
    throw new Error('Authentication is required for workspace access.')
  }
  return user
}

/**
 * Creates a workspace and its founder membership atomically.
 * The identity is always derived from the verified server-side auth provider.
 */
export async function createWorkspace(name: string) {
  const user = await requireCurrentUser()
  const normalizedName = name.trim()
  if (!normalizedName || normalizedName.length > 160) {
    throw new Error('Workspace name must contain 1–160 characters.')
  }

  return withRLS(user.id, async tx => {
    const workspaceId = generateId()
    const [workspace] = await tx
      .insert(workspaces)
      .values({
        id: workspaceId,
        name: normalizedName,
        ownerUserId: user.id
      })
      .returning()

    await tx.insert(workspaceMembers).values({
      id: generateId(),
      workspaceId,
      userId: user.id,
      role: 'founder',
      status: 'active'
    })

    await tx.insert(moduleGrants).values(
      ['command-center', 'ai-studio', 'governance'].map(moduleId => ({
        id: generateId(),
        workspaceId,
        userId: user.id,
        moduleId,
        grantedByUserId: user.id,
        status: 'active' as const
      }))
    )

    return workspace
  })
}

/** Lists only workspaces visible to the authenticated active member. */
export async function listMyWorkspaces() {
  const user = await requireCurrentUser()
  return withRLS(user.id, tx =>
    tx
      .select({
        id: workspaces.id,
        name: workspaces.name,
        ownerUserId: workspaces.ownerUserId,
        status: workspaces.status,
        role: workspaceMembers.role,
        memberStatus: workspaceMembers.status
      })
      .from(workspaces)
      .innerJoin(
        workspaceMembers,
        and(
          eq(workspaceMembers.workspaceId, workspaces.id),
          eq(workspaceMembers.userId, user.id)
        )
      )
      .where(eq(workspaces.status, 'active'))
  )
}

/**
 * Resolves workspace membership and explicit module grants from trusted DB rows.
 * Never pass a user ID or grant list from the browser.
 */
export async function resolveWorkspaceAccess(
  workspaceId: string
): Promise<VerifiedWorkspaceAccess | null> {
  const user = await requireCurrentUser()
  return withRLS(user.id, async tx => {
    const [workspace] = await tx
      .select({ id: workspaces.id })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1)

    if (!workspace) return null

    const [membership] = await tx
      .select({
        userId: workspaceMembers.userId,
        status: workspaceMembers.status,
        role: workspaceMembers.role
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, user.id)
        )
      )
      .limit(1)

    if (!membership) return null

    const grants = await tx
      .select({ moduleId: moduleGrants.moduleId })
      .from(moduleGrants)
      .where(
        and(
          eq(moduleGrants.workspaceId, workspaceId),
          eq(moduleGrants.userId, user.id),
          eq(moduleGrants.status, 'active')
        )
      )

    return {
      userId: membership.userId,
      membershipStatus: membership.status as WorkspaceMemberStatus,
      role: membership.role as WorkspaceRole,
      moduleGrants: grants.map(grant => grant.moduleId)
    }
  })
}

/** Returns only a currently valid approval backed by an active founder record. */
export async function resolveModuleApproval(
  workspaceId: string,
  moduleId: string
): Promise<VerifiedModuleApproval | null> {
  const user = await requireCurrentUser()
  return withRLS(user.id, async tx => {
    const [approval] = await tx
      .select()
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.workspaceId, workspaceId),
          eq(approvalRequests.requesterUserId, user.id),
          eq(approvalRequests.moduleId, moduleId),
          eq(approvalRequests.status, 'approved'),
          gt(approvalRequests.expiresAt, new Date())
        )
      )
      .orderBy(desc(approvalRequests.decidedAt))
      .limit(1)

    if (!approval?.decidedByUserId) return null

    const [approver] = await tx
      .select({ role: workspaceMembers.role })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, approval.decidedByUserId),
          eq(workspaceMembers.role, 'founder'),
          eq(workspaceMembers.status, 'active')
        )
      )
      .limit(1)

    if (!approver) return null

    return {
      moduleId: approval.moduleId,
      status: approval.status as VerifiedModuleApproval['status'],
      approvedByUserId: approval.decidedByUserId,
      approvedByRole: 'founder'
    }
  })
}

/** Resolve and evaluate module access entirely on the server. */
export async function authorizeWorkspaceModule(
  workspaceId: string,
  moduleId: string
) {
  const user = await requireCurrentUser()
  const [access, approval] = await Promise.all([
    resolveWorkspaceAccess(workspaceId),
    resolveModuleApproval(workspaceId, moduleId)
  ])
  return authorizeHyperfyaModuleAccess({
    userId: user.id,
    access,
    moduleId,
    approval
  })
}

/** A member can request review; they cannot approve their own request. */
export async function requestModuleApproval(input: {
  workspaceId: string
  moduleId: string
  action: string
  reason: string
}) {
  const user = await requireCurrentUser()
  const module = getHyperfyaModule(input.moduleId)
  if (!module || module.status === 'planned') {
    throw new Error(
      'Approval requests are limited to known, integrated modules.'
    )
  }
  const action = input.action.trim()
  const reason = input.reason.trim()
  if (!action || action.length > 160) {
    throw new Error('Approval action must contain 1–160 characters.')
  }
  if (!reason || reason.length > 4000) {
    throw new Error('Approval reason must contain 1–4,000 characters.')
  }

  return withRLS(user.id, async tx => {
    const [request] = await tx
      .insert(approvalRequests)
      .values({
        id: generateId(),
        workspaceId: input.workspaceId,
        requesterUserId: user.id,
        moduleId: input.moduleId,
        action,
        reason,
        status: 'pending'
      })
      .returning()

    if (!request) throw new Error('Approval request could not be created.')
    await tx.insert(approvalEvents).values({
      id: generateId(),
      workspaceId: input.workspaceId,
      approvalRequestId: request.id,
      actorUserId: user.id,
      eventType: 'requested',
      details: { moduleId: input.moduleId, action }
    })
    return request
  })
}

/** Only the database's founder policy can accept this decision. */
export async function decideModuleApproval(input: {
  workspaceId: string
  requestId: string
  decision: ApprovalDecision
  note?: string
  expiresAt?: Date
}) {
  const user = await requireCurrentUser()
  const now = new Date()
  if (input.decision === 'approved') {
    if (!input.expiresAt || input.expiresAt <= now) {
      throw new Error('Approved access must have a future expiration time.')
    }
  }

  return withRLS(user.id, async tx => {
    const [request] = await tx
      .update(approvalRequests)
      .set({
        status: input.decision,
        decidedByUserId: user.id,
        decisionNote: input.note?.trim() || null,
        decidedAt: now,
        expiresAt: input.decision === 'approved' ? input.expiresAt! : null
      })
      .where(
        and(
          eq(approvalRequests.id, input.requestId),
          eq(approvalRequests.workspaceId, input.workspaceId),
          eq(approvalRequests.status, 'pending')
        )
      )
      .returning()

    if (!request) {
      throw new Error('Request not found, already decided, or founder approval is required.')
    }

    await tx.insert(approvalEvents).values({
      id: generateId(),
      workspaceId: input.workspaceId,
      approvalRequestId: request.id,
      actorUserId: user.id,
      eventType: input.decision,
      details: {
        decisionNote: input.note?.trim() || null,
        expiresAt: input.expiresAt?.toISOString() ?? null
      }
    })
    return request
  })
}

/**
 * Suspend/revoke a member without deleting their history.
 * Active module grants are revoked and their pending approvals are closed in
 * the same transaction. Founder membership is protected by a database trigger.
 */
export async function setWorkspaceMemberStatus(input: {
  workspaceId: string
  memberUserId: string
  status: WorkspaceMemberStatus
}) {
  const user = await requireCurrentUser()
  const now = new Date()

  return withRLS(user.id, async tx => {
    const [member] = await tx
      .update(workspaceMembers)
      .set({ status: input.status, updatedAt: now })
      .where(
        and(
          eq(workspaceMembers.workspaceId, input.workspaceId),
          eq(workspaceMembers.userId, input.memberUserId)
        )
      )
      .returning()

    if (!member) {
      throw new Error(
        'Member not found or the current user cannot manage this membership.'
      )
    }

    if (input.status !== 'active') {
      await tx
        .update(moduleGrants)
        .set({ status: 'revoked', revokedAt: now })
        .where(
          and(
            eq(moduleGrants.workspaceId, input.workspaceId),
            eq(moduleGrants.userId, input.memberUserId),
            eq(moduleGrants.status, 'active')
          )
        )

      const pending = await tx
        .select({ id: approvalRequests.id })
        .from(approvalRequests)
        .where(
          and(
            eq(approvalRequests.workspaceId, input.workspaceId),
            eq(approvalRequests.requesterUserId, input.memberUserId),
            eq(approvalRequests.status, 'pending')
          )
        )

      if (pending.length > 0) {
        const revoked = await tx
          .update(approvalRequests)
          .set({
            status: 'revoked',
            decidedByUserId: user.id,
            decidedAt: now,
            decisionNote:
              'Automatically revoked when workspace membership was suspended or revoked.'
          })
          .where(
            and(
              eq(approvalRequests.workspaceId, input.workspaceId),
              eq(approvalRequests.requesterUserId, input.memberUserId),
              eq(approvalRequests.status, 'pending')
            )
          )
          .returning({ id: approvalRequests.id })

        if (revoked.length > 0) {
          await tx.insert(approvalEvents).values(
            revoked.map(request => ({
              id: generateId(),
              workspaceId: input.workspaceId,
              approvalRequestId: request.id,
              actorUserId: user.id,
              eventType: 'membership_access_revoked',
              details: {
                memberUserId: input.memberUserId,
                membershipStatus: input.status
              }
            }))
          )
        }
      }
    }

    return member
  })
}

/** Lists a workspace roster for the authenticated founder/admin/manager. */
export async function listWorkspaceMembers(workspaceId: string) {
  const user = await requireCurrentUser()
  return withRLS(user.id, tx =>
    tx
      .select({
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        status: workspaceMembers.status,
        createdAt: workspaceMembers.createdAt
      })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.workspaceId, workspaceId))
      .orderBy(workspaceMembers.createdAt)
  )
}

/** Assigns or reactivates an explicit module grant for an active member. */
export async function grantWorkspaceModuleAccess(input: {
  workspaceId: string
  memberUserId: string
  moduleId: string
}) {
  const user = await requireCurrentUser()
  const module = getHyperfyaModule(input.moduleId)
  if (!module || module.status === 'planned') {
    throw new Error('Module grants are limited to known, integrated modules.')
  }
  return withRLS(user.id, async tx => {
    const [member] = await tx
      .select({ status: workspaceMembers.status })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, input.workspaceId),
          eq(workspaceMembers.userId, input.memberUserId)
        )
      )
      .limit(1)

    if (!member || member.status !== 'active') {
      throw new Error('Module access can only be granted to an active workspace member.')
    }

    const [grant] = await tx
      .insert(moduleGrants)
      .values({
        id: generateId(),
        workspaceId: input.workspaceId,
        userId: input.memberUserId,
        moduleId: input.moduleId,
        grantedByUserId: user.id,
        status: 'active'
      })
      .onConflictDoUpdate({
        target: [
          moduleGrants.workspaceId,
          moduleGrants.userId,
          moduleGrants.moduleId
        ],
        set: {
          grantedByUserId: user.id,
          status: 'active',
          createdAt: new Date(),
          revokedAt: null
        }
      })
      .returning()

    if (!grant) throw new Error('Module grant could not be saved.')
    return grant
  })
}

/**
 * Role changes are checked against the founder/admin hierarchy by PostgreSQL RLS.
 */
export async function setWorkspaceMemberRole(input: {
  workspaceId: string
  memberUserId: string
  role: WorkspaceRole
}) {
  const user = await requireCurrentUser()
  return withRLS(user.id, async tx => {
    const [member] = await tx
      .update(workspaceMembers)
      .set({ role: input.role, updatedAt: new Date() })
      .where(
        and(
          eq(workspaceMembers.workspaceId, input.workspaceId),
          eq(workspaceMembers.userId, input.memberUserId)
        )
      )
      .returning()

    if (!member) {
      throw new Error('Role change denied or workspace member not found.')
    }
    return member
  })
}
