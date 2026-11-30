import { sql } from 'drizzle-orm'
import {
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar
} from 'drizzle-orm/pg-core'

const ID_LENGTH = 191
const USER_ID_LENGTH = 255

// These table definitions mirror the raw SQL migration 0021. The migration is
// the source of truth for RLS policies, triggers, and database constraints.
export const workspaces = pgTable(
  'workspaces',
  {
    id: varchar('id', { length: ID_LENGTH }).primaryKey(),
    name: varchar('name', { length: 160 }).notNull(),
    ownerUserId: varchar('owner_user_id', { length: USER_ID_LENGTH }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  table => [index('workspaces_owner_status_idx').on(table.ownerUserId, table.status)]
)

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    id: varchar('id', { length: ID_LENGTH }).primaryKey(),
    workspaceId: varchar('workspace_id', { length: ID_LENGTH })
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: USER_ID_LENGTH }).notNull(),
    role: varchar('role', { length: 24 }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
  },
  table => [
    uniqueIndex('workspace_members_workspace_user_unique').on(table.workspaceId, table.userId),
    index('workspace_members_user_status_idx').on(table.userId, table.status)
  ]
)

export const moduleGrants = pgTable(
  'module_grants',
  {
    id: varchar('id', { length: ID_LENGTH }).primaryKey(),
    workspaceId: varchar('workspace_id', { length: ID_LENGTH }).notNull(),
    userId: varchar('user_id', { length: USER_ID_LENGTH }).notNull(),
    moduleId: varchar('module_id', { length: 128 }).notNull(),
    grantedByUserId: varchar('granted_by_user_id', { length: USER_ID_LENGTH }).notNull(),
    status: varchar('status', { length: 24 }).notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp('revoked_at', { withTimezone: true })
  },
  table => [
    foreignKey({
      name: 'module_grants_member_fk',
      columns: [table.workspaceId, table.userId],
      foreignColumns: [workspaceMembers.workspaceId, workspaceMembers.userId]
    }).onDelete('cascade'),
    uniqueIndex('module_grants_unique').on(table.workspaceId, table.userId, table.moduleId),
    index('module_grants_user_status_idx').on(table.workspaceId, table.userId, table.status)
  ]
)

export const approvalRequests = pgTable(
  'approval_requests',
  {
    id: varchar('id', { length: ID_LENGTH }).primaryKey(),
    workspaceId: varchar('workspace_id', { length: ID_LENGTH }).notNull(),
    requesterUserId: varchar('requester_user_id', { length: USER_ID_LENGTH }).notNull(),
    moduleId: varchar('module_id', { length: 128 }).notNull(),
    action: varchar('action', { length: 160 }).notNull(),
    reason: text('reason').notNull(),
    status: varchar('status', { length: 24 }).notNull().default('pending'),
    decidedByUserId: varchar('decided_by_user_id', { length: USER_ID_LENGTH }),
    decisionNote: text('decision_note'),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true })
  },
  table => [
    foreignKey({
      name: 'approval_requests_requester_fk',
      columns: [table.workspaceId, table.requesterUserId],
      foreignColumns: [workspaceMembers.workspaceId, workspaceMembers.userId]
    }).onDelete('cascade'),
    uniqueIndex('approval_requests_id_workspace_unique').on(table.id, table.workspaceId),
    index('approval_requests_workspace_status_idx').on(table.workspaceId, table.status, table.requestedAt)
  ]
)

export const approvalEvents = pgTable(
  'approval_events',
  {
    id: varchar('id', { length: ID_LENGTH }).primaryKey(),
    workspaceId: varchar('workspace_id', { length: ID_LENGTH }).notNull(),
    approvalRequestId: varchar('approval_request_id', { length: ID_LENGTH }).notNull(),
    actorUserId: varchar('actor_user_id', { length: USER_ID_LENGTH }).notNull(),
    eventType: varchar('event_type', { length: 48 }).notNull(),
    details: jsonb('details').notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
  },
  table => [
    foreignKey({
      name: 'approval_events_request_workspace_fk',
      columns: [table.approvalRequestId, table.workspaceId],
      foreignColumns: [approvalRequests.id, approvalRequests.workspaceId]
    }).onDelete('restrict'),
    index('approval_events_request_created_idx').on(table.approvalRequestId, table.createdAt)
  ]
)

export type Workspace = typeof workspaces.$inferSelect
export type NewWorkspace = typeof workspaces.$inferInsert
export type WorkspaceMember = typeof workspaceMembers.$inferSelect
export type NewWorkspaceMember = typeof workspaceMembers.$inferInsert
export type ModuleGrant = typeof moduleGrants.$inferSelect
export type NewModuleGrant = typeof moduleGrants.$inferInsert
export type ApprovalRequest = typeof approvalRequests.$inferSelect
export type NewApprovalRequest = typeof approvalRequests.$inferInsert
export type ApprovalEvent = typeof approvalEvents.$inferSelect
export type NewApprovalEvent = typeof approvalEvents.$inferInsert
