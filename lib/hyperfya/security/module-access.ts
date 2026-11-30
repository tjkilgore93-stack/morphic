import { getHyperfyaModule } from '@/lib/hyperfya/modules'

/**
 * These values must be assembled server-side from the authenticated session,
 * the workspace membership store, and the approval register. Never accept
 * them from request bodies, query parameters, or client component props.
 */
export interface VerifiedWorkspaceAccess {
  userId: string
  membershipStatus: 'active' | 'suspended' | 'revoked'
  role: 'founder' | 'admin' | 'manager' | 'member'
  /** Explicit module grants resolved by a trusted server-side data source. */
  moduleGrants: readonly string[]
}

export interface VerifiedModuleApproval {
  moduleId: string
  status: 'approved' | 'pending' | 'rejected' | 'revoked'
  approvedByUserId: string
  /** Resolved from the trusted approval authority, never client input. */
  approvedByRole: 'founder' | 'admin' | 'member'
}

export type ModuleAccessReason =
  | 'allowed'
  | 'unauthenticated'
  | 'membership-missing'
  | 'membership-inactive'
  | 'module-unknown'
  | 'module-not-integrated'
  | 'grant-missing'
  | 'approval-required'
  | 'approval-invalid'

export interface ModuleAccessDecision {
  allowed: boolean
  reason: ModuleAccessReason
}

/**
 * Fail-closed module access policy.
 *
 * A registry status or a navigation link is never an authorization grant.
 * Callers must resolve the current identity and membership on the server.
 * Planned integrations remain unavailable; approval-gated modules require
 * an independently approved, module-specific approval record.
 */
export function authorizeHyperfyaModuleAccess(input: {
  userId: string | null | undefined
  access: VerifiedWorkspaceAccess | null | undefined
  moduleId: string
  approval?: VerifiedModuleApproval | null
}): ModuleAccessDecision {
  const { userId, access, moduleId, approval } = input

  if (!userId) return { allowed: false, reason: 'unauthenticated' }
  if (!access) return { allowed: false, reason: 'membership-missing' }
  if (access.userId !== userId) {
    return { allowed: false, reason: 'membership-missing' }
  }
  if (access.membershipStatus !== 'active') {
    return { allowed: false, reason: 'membership-inactive' }
  }

  const module = getHyperfyaModule(moduleId)
  if (!module) return { allowed: false, reason: 'module-unknown' }
  if (module.status === 'planned') {
    return { allowed: false, reason: 'module-not-integrated' }
  }

  if (!access.moduleGrants.includes(moduleId)) {
    return { allowed: false, reason: 'grant-missing' }
  }

  if (module.status === 'approval-gated') {
    // The founder must be able to enter Governance to review and decide requests.
    // Other members still require a separate, non-self founder approval.
    if (access.role === 'founder') {
      return { allowed: true, reason: 'allowed' }
    }
    if (!approval || approval.moduleId !== moduleId) {
      return { allowed: false, reason: 'approval-required' }
    }
    if (
      approval.status !== 'approved' ||
      !approval.approvedByUserId ||
      approval.approvedByUserId === userId ||
      approval.approvedByRole !== 'founder'
    ) {
      return { allowed: false, reason: 'approval-invalid' }
    }
  }

  return { allowed: true, reason: 'allowed' }
}
