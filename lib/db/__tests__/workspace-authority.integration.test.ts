import { sql } from 'drizzle-orm'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { withRLS } from '@/lib/db/with-rls'

const ownerUrl = process.env.DATABASE_URL
const restrictedUrl = process.env.DATABASE_RESTRICTED_URL
const enabled = Boolean(ownerUrl && restrictedUrl)

describe.skipIf(!enabled)('Hyperfya workspace authority PostgreSQL policies', () => {
  const suffix = `workspace-it-${process.pid}-${Date.now()}`
  const workspaceA = `${suffix}-a`
  const workspaceB = `${suffix}-b`
  const founderA = `${suffix}-founder-a`
  const founderB = `${suffix}-founder-b`
  const memberA = `${suffix}-member-a`
  const adminA = `${suffix}-admin-a`
  const requestByMember = `${suffix}-request-member`
  const requestByFounder = `${suffix}-request-founder`
  const requestForSuspendedMember = `${suffix}-request-suspended`
  let owner: ReturnType<typeof postgres>

  beforeAll(async () => {
    owner = postgres(ownerUrl!, { max: 1, prepare: false })
    await owner.begin(async tx => {
      await tx`
        INSERT INTO workspaces (id, name, owner_user_id)
        VALUES
          (${workspaceA}, 'Workspace A', ${founderA}),
          (${workspaceB}, 'Workspace B', ${founderB})
      `
      await tx`
        INSERT INTO workspace_members (id, workspace_id, user_id, role)
        VALUES
          (${`${suffix}-m1`}, ${workspaceA}, ${founderA}, 'founder'),
          (${`${suffix}-m2`}, ${workspaceA}, ${memberA}, 'member'),
          (${`${suffix}-m3`}, ${workspaceA}, ${adminA}, 'admin'),
          (${`${suffix}-m4`}, ${workspaceB}, ${founderB}, 'founder')
      `
      await tx`
        INSERT INTO module_grants
          (id, workspace_id, user_id, module_id, granted_by_user_id)
        VALUES
          (${`${suffix}-g1`}, ${workspaceA}, ${memberA}, 'ai-studio', ${founderA}),
          (${`${suffix}-g2`}, ${workspaceB}, ${founderB}, 'ai-studio', ${founderB})
      `
      await tx`
        INSERT INTO approval_requests
          (id, workspace_id, requester_user_id, module_id, action, reason)
        VALUES
          (${requestByMember}, ${workspaceA}, ${memberA}, 'governance', 'publish-policy', 'Needs founder review'),
          (${requestByFounder}, ${workspaceA}, ${founderA}, 'governance', 'change-owner-policy', 'Self-approval must be blocked'),
          (${requestForSuspendedMember}, ${workspaceA}, ${memberA}, 'governance', 'deploy-integration', 'Must be revoked on suspension')
      `
    })
  })

  afterAll(async () => {
    if (!owner) return
    await owner`DELETE FROM approval_events WHERE workspace_id = ${workspaceA}`
    await owner`DELETE FROM approval_requests WHERE workspace_id = ${workspaceA}`
    await owner`DELETE FROM module_grants WHERE workspace_id IN (${workspaceA}, ${workspaceB})`
    await owner`DELETE FROM workspace_members WHERE workspace_id IN (${workspaceA}, ${workspaceB})`
    await owner`DELETE FROM workspaces WHERE id IN (${workspaceA}, ${workspaceB})`
    await owner.end()
  })

  it('limits SECURITY DEFINER helper execution to the runtime role', async () => {
    const privileges = await owner`
      SELECT
        p.proname,
        EXISTS (
          SELECT 1
          FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS acl
          WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
        ) AS public_execute,
        has_function_privilege('app_user', p.oid, 'EXECUTE') AS app_user_execute
      FROM pg_proc AS p
      INNER JOIN pg_namespace AS n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname IN (
          'hyperfya_has_workspace_role',
          'hyperfya_has_workspace_role_any_status',
          'hyperfya_is_workspace_owner'
        )
      ORDER BY p.proname
    `
    expect(privileges).toHaveLength(3)
    for (const privilege of privileges) {
      expect(privilege.public_execute).toBe(false)
      expect(privilege.app_user_execute).toBe(true)
    }
  })
  it('isolates workspace reads between two users', async () => {
    const rows = await withRLS(founderA, tx =>
      tx.execute(sql`SELECT id FROM workspaces ORDER BY id`)
    )
    const ids = rows.map(row => row.id)
    expect(ids).toContain(workspaceA)
    expect(ids).not.toContain(workspaceB)
  })

  it('limits module-grant visibility to the grantee or workspace managers', async () => {
    const own = await withRLS(memberA, tx =>
      tx.execute(sql`SELECT module_id FROM module_grants WHERE workspace_id = ${workspaceA}`)
    )
    const foreign = await withRLS(memberA, tx =>
      tx.execute(sql`SELECT module_id FROM module_grants WHERE workspace_id = ${workspaceB}`)
    )
    expect(own.map(row => row.module_id)).toEqual(['ai-studio'])
    expect(foreign).toEqual([])
  })

  it('does not let ordinary members create module grants', async () => {
    await expect(
      withRLS(memberA, tx =>
        tx.execute(sql`
          INSERT INTO module_grants
            (id, workspace_id, user_id, module_id, granted_by_user_id)
          VALUES
            (${`${suffix}-forbidden-grant`}, ${workspaceA}, ${memberA}, 'developer-studio', ${memberA})
        `)
      )
    ).rejects.toThrow(/row-level security policy/i)
  })

  it('prevents a founder from reassigning an existing module grant', async () => {
    await expect(
      withRLS(founderA, tx =>
        tx.execute(sql`
          UPDATE module_grants
          SET user_id = ${founderA}
          WHERE workspace_id = ${workspaceA}
            AND user_id = ${memberA}
            AND module_id = 'ai-studio'
        `)
      )
    ).rejects.toThrow(/module grant identity is immutable/i)
  })

  it('does not allow a founder to approve their own request', async () => {
    const rows = await withRLS(founderA, tx =>
      tx.execute(sql`
        UPDATE approval_requests
        SET status = 'approved',
            decided_by_user_id = ${founderA},
            decided_at = now(),
            expires_at = now() + interval '1 day'
        WHERE id = ${requestByFounder}
        RETURNING id
      `)
    )
    expect(rows).toEqual([])
  })

  it('does not allow an admin to decide a founder-gated request', async () => {
    const rows = await withRLS(adminA, tx =>
      tx.execute(sql`
        UPDATE approval_requests
        SET status = 'approved',
            decided_by_user_id = ${adminA},
            decided_at = now(),
            expires_at = now() + interval '1 day'
        WHERE id = ${requestByMember}
        RETURNING id
      `)
    )
    expect(rows).toEqual([])
  })

  it('does not let an admin change another admin membership', async () => {
    const rows = await withRLS(adminA, tx =>
      tx.execute(sql`
        UPDATE workspace_members
        SET status = 'suspended'
        WHERE workspace_id = ${workspaceA} AND user_id = ${adminA}
        RETURNING user_id
      `)
    )
    expect(rows).toEqual([])
  })

  it('does not let an admin promote a user to admin', async () => {
    await expect(
      withRLS(adminA, tx =>
        tx.execute(sql`
          INSERT INTO workspace_members (id, workspace_id, user_id, role)
          VALUES (${`${suffix}-forbidden-admin`}, ${workspaceA}, ${`${suffix}-new-admin`}, 'admin')
        `)
      )
    ).rejects.toThrow(/row-level security policy/i)
  })

  it('allows a different founder to approve a pending request with an expiry', async () => {
    const rows = await withRLS(founderA, tx =>
      tx.execute(sql`
        UPDATE approval_requests
        SET status = 'approved',
            decided_by_user_id = ${founderA},
            decided_at = now(),
            expires_at = now() + interval '1 day'
        WHERE id = ${requestByMember}
        RETURNING id, status, decided_by_user_id
      `)
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]?.status).toBe('approved')
    expect(rows[0]?.decided_by_user_id).toBe(founderA)
  })

  it('revokes a suspended member’s grants and pending approvals in one transaction', async () => {
    await withRLS(founderA, async tx => {
      await tx.execute(sql`
        UPDATE workspace_members
        SET status = 'suspended'
        WHERE workspace_id = ${workspaceA} AND user_id = ${memberA}
      `)
      await tx.execute(sql`
        UPDATE module_grants
        SET status = 'revoked', revoked_at = now()
        WHERE workspace_id = ${workspaceA}
          AND user_id = ${memberA}
          AND status = 'active'
      `)
      const revoked = await tx.execute(sql`
        UPDATE approval_requests
        SET status = 'revoked',
            decided_by_user_id = ${founderA},
            decided_at = now(),
            decision_note = 'Automatically revoked after membership suspension'
        WHERE workspace_id = ${workspaceA}
          AND requester_user_id = ${memberA}
          AND status = 'pending'
        RETURNING id
      `)
      for (const request of revoked) {
        await tx.execute(sql`
          INSERT INTO approval_events
            (id, workspace_id, approval_request_id, actor_user_id, event_type, details)
          VALUES
            (${`${suffix}-event-${request.id}`}, ${workspaceA}, ${request.id}, ${founderA},
             'membership_access_revoked', '{}'::jsonb)
        `)
      }
    })

    const grantRows = await withRLS(memberA, tx =>
      tx.execute(sql`
        SELECT status FROM module_grants
        WHERE workspace_id = ${workspaceA} AND user_id = ${memberA}
      `)
    )
    const approvalRows = await withRLS(founderA, tx =>
      tx.execute(sql`
        SELECT status FROM approval_requests WHERE id = ${requestForSuspendedMember}
      `)
    )
    expect(grantRows.map(row => row.status)).toEqual(['revoked'])
    expect(approvalRows.map(row => row.status)).toEqual(['revoked'])
  })
})
