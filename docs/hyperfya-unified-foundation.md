# Hyperfya Unified Workspace Foundation

**Status:** Development-only foundation plan  
**Host application:** Morphic  
**Implementation branch:** `feature/hyperfya-workspace-foundation`  
**Production status:** No production systems, data, credentials, DNS, or deployments are changed by this work.

## Objective

Evolve Morphic into the primary, mobile-first Hyperfya workspace while integrating existing Dynafuse capabilities through explicit, authenticated module adapters. This is an integration architecture, not a source-code merger.

## System boundaries

| System | Responsibility | Integration rule |
|---|---|---|
| Morphic | Primary workspace shell, AI interaction, navigation, module entry points | Owns the user-facing workspace experience |
| Hyperfya Auth | Identity and session authority | Must be verified before protected modules are exposed; do not equate user IDs across providers without an explicit mapping |
| GitSync | Native developer and Git operations | Remains a separate client; mutations require policy checks and human approval |
| Ingestion Engine | Document ingestion and processing | Remains a separate service and retains its existing Supabase project and data |
| Hyperfy | 3D worlds and virtual experiences | Remains a separate product/runtime; integrate through documented APIs or links |
| Dynafuse Operations | Governance, decisions, risks, and operating procedures | Remains the authoritative operations register |
| Evidence Workbench | Evidence, source traceability, and claim verification | Integrate as a knowledge capability; preserve evidence provenance |

## Workspace navigation

1. Command Center — work overview, assigned actions, system health, and pending approvals.
2. AI Studio — Morphic search, research, and agent workflows.
3. Developer Studio — GitSync entry point, repositories, development tasks, and build status.
4. Knowledge Center — library, ingestion jobs, evidence records, and verified research.
5. Team Operations — roles, work queues, projects, and operating procedures.
6. Virtual Worlds — Hyperfy worlds and related experiences.
7. Governance & Approvals — decision register, risk review, and approval queue.

On narrow screens, expose the highest-frequency destinations in a compact bottom navigation and place secondary destinations in an accessible drawer. Navigation visibility is not authorization: every protected route and action must enforce access on the server.

## Module contract

Each module must declare:
- A stable module ID and display name.
- Its owning system and integration type.
- Its entry route or external destination.
- Required capabilities/roles.
- Whether it is read-only or can request mutations.
- Health/status reporting behavior.
- An explicit unavailable/error state.

Module discovery must never grant access. The server must independently authorize every request.

## Action and approval policy

- Read-only status, search, and inspection may be available to authorized users.
- Staging, unstaging, commits, branch changes, deployments, data changes, billing changes, and access changes are not silent actions.
- Destructive actions, force operations, production changes, and irreversible data operations are blocked by default and require explicit approval with a scoped impact summary.
- AI may prepare a proposed action; it cannot approve its own consequential action.
- Record actor, action, target, decision, timestamp, and outcome for auditable operations.

## Identity and data isolation

- Do not assume Morphic, Hyperfya Auth, Ingestion Engine, or Hyperfy user identifiers are interchangeable.
- Define and test an explicit identity mapping before cross-system user data is joined.
- Enforce authorization server-side and tenant/workspace isolation at the data layer.
- Do not place GitHub tokens, SSH keys, signing keys, or AI-provider secrets in a shared application database.
- Keep service credentials scoped to the minimum required operations.

## Visual direction

Use a restrained black-and-gold system:
- Base: `#090909`
- Surface: `#141414`
- Elevated surface: `#1C1C1C`
- Gold accent: `#D6AD55`
- Highlight: `#F2D58A`
- Primary text: `#F5F5F5`
- Secondary text: `#A3A3A3`
- Border: `#33302A`

Preserve accessible contrast, visible focus states, reduced-motion preferences, and responsive behavior. Prefer existing Morphic design tokens and components over a parallel design system.

## Delivery sequence

### Foundation 0 — this branch
- Preserve Morphic main and all connected systems.
- Record architecture boundaries and module contract.
- Build the branded shell and navigation without enabling cross-system mutations.

### Foundation 1 — secure workspace
- Verify the authentication provider and session behavior.
- Add role/capability-aware server authorization.
- Separate application runtime database permissions from migration permissions.
- Add cross-user and cross-workspace isolation tests.

### Foundation 2 — read-only integrations
- Add typed adapters and health/status checks.
- Connect read-only module views one system at a time.
- Handle unavailable services without exposing secrets or leaking tenant data.

### Foundation 3 — approval-gated actions
- Add a central approval policy and durable audit events.
- Require human approval for repository mutations and consequential operations.
- Keep production actions disabled until separately reviewed and approved.

### Release gate
No production release until build, lint, typecheck, authorization, isolation, audit, backup/restore, and rollback checks pass; integration owners review their boundaries; and the founder explicitly approves the release.

## Known source-audit cautions

- Morphic's local Docker defaults include anonymous mode; they are development defaults, not acceptable production access policy for Hyperfya.
- The inspected Docker configuration uses the same database identity for normal and restricted URLs; production must establish genuine least-privilege separation.
- Morphic's analytics import is conditionally rendered for cloud deployment; review optional hosted dependencies before self-hosting.
- Existing Morphic authentication supports multiple providers. Hyperfya Auth integration must be proven through a supported adapter and session validation, not assumed.
- Existing connected systems have independent licenses and data boundaries. Review license obligations before copying or redistributing source code.

## Non-goals for this phase

- No production deployment or infrastructure changes.
- No DNS, customer-data, or credential changes.
- No database migrations or data consolidation.
- No merging GitSync, Hyperfy, Ingestion Engine, or Dynafuse Operations source into Morphic.
- No enabling billing, payment entitlements, or production automation.

## Verified Hyperfya Auth integration findings

Read-only inspection of the existing `Hyperfya Auth` Supabase project (ref `yxrspvibmnfgnytijedd`) on 2026-11-30 found:

- Project status is healthy and its Postgres engine is version 17.
- The only application table in the inspected `public` schema is `profiles`.
- `profiles.id` is a UUID primary key referencing `auth.users.id`; RLS is enabled.
- The table currently has zero rows.
- Its four policies restrict select, insert, update, and delete to the matching authenticated user via `auth.uid() = id`.
- No workspace-membership table, module-grant table, or approval register was present in the inspected public schema.

Morphic's existing Supabase provider resolves users from the Supabase project configured for Morphic and returns that provider's UUID as `AppUser.id`. It does not establish that this UUID belongs to the separate Hyperfya Auth project. Pointing Morphic at Hyperfya Auth or joining user records by email/UUID without an explicit identity design would therefore be unsafe.

**Integration decision remains open:** select and document one supported identity bridge (for example, a verified OIDC/JWT trust arrangement or a deliberate account-linking mapping) before wiring authentication. Then create or designate an authoritative workspace membership/grant source and approval register. Do not use Supabase `user_metadata` as an authorization source; it is user-editable. No schema, auth settings, users, or sessions were changed during this inspection.

## Access-policy implementation status

The development branch now contains `lib/hyperfya/security/module-access.ts` and focused Vitest coverage. The policy requires a server-resolved active membership, a matching authenticated user ID, an explicit module grant, and a separate founder approval for approval-gated modules. Planned integrations remain denied. This is a pure policy layer only: it is not yet connected to routes or actions because the authoritative membership and approval stores do not exist in the inspected Hyperfya Auth schema.

The repository CI workflow currently runs on pushes to `main` and pull requests targeting `main`; it does not run on pushes to this feature branch. No pull request has been opened. Consequently the new tests, lint, typecheck, formatting, and build remain unexecuted and must not be described as passing.

### Preferred identity integration path for staging

The source review confirms Morphic's Supabase auth adapter uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for identity/session operations, while Morphic application records are stored through its separate Drizzle `DATABASE_URL`. The Supabase project is therefore an authentication dependency, not Morphic's application database.

The least-complex staging candidate is to use the existing Hyperfya Auth project as the Supabase Auth provider for a **separate Morphic staging deployment**, without changing Morphic's production environment or the Hyperfya Auth schema:

```env
AUTH_PROVIDER=supabase
ENABLE_AUTH=true
NEXT_PUBLIC_SUPABASE_URL=<Hyperfya Auth project URL>
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<Hyperfya Auth publishable key>
SUPABASE_SECRET_KEY=<Hyperfya Auth secret key; server-side only>
DATABASE_URL=<Morphic application database connection>
```

The secret key is only needed for privileged account deletion and must never use a `NEXT_PUBLIC_` prefix. If it is not configured, account deletion should remain unavailable rather than weakening key handling. Configure the Hyperfya Auth project's allowed redirect URLs for the staging origin before attempting sign-in.

A read-only count query found zero rows in `auth.users` at inspection time, so the Hyperfya Auth project appears unused and clean for a first staging identity test. This does **not** prove that Morphic's own application database is empty or that existing Morphic user IDs can be discarded. Preserve all existing Morphic records; do not match or rewrite ownership by email. Before rollout, inventory existing Morphic user IDs and define an explicit migration/linking plan if they represent existing accounts.

This is a staging recommendation only. No environment variables, auth settings, redirect allowlists, database schemas, or deployments were changed. Validate sign-in, sign-out, refresh, password recovery, account deletion controls, and cross-user data isolation in staging before considering any production switch.

## Database authorization boundary — verified

Morphic's `lib/db/with-rls.ts` uses a PostgreSQL transaction and `set_config('app.current_user_id', userId, true)`; the third argument makes the setting transaction-local. This is the correct isolation pattern for pooled connections when every protected operation uses `withRLS`. Do not set this identity with a session-wide `SET`, and do not run user-scoped queries outside the transaction callback.

Important limitation: `withOptionalRLS(null, callback)` deliberately executes against the base database connection without a user RLS context. This is suitable only for explicitly public/system operations. Workspace membership, module grants, approvals, files, and integration credentials must never use the null-user path. A route must derive its user ID from `getCurrentUser()` on the server; never accept the identity from a request body or client-provided parameter.

### Proposed Morphic application-database tables (design only; not migrated)

Keep authorization records in Morphic's application Postgres database, not in the Hyperfya Auth `public` schema. Supabase Auth remains the identity authority; Morphic stores only the verified Supabase subject ID as an opaque text value.

| Table | Purpose | Key controls |
|---|---|---|
| `workspaces` | Tenant/workspace root | Immutable ID, name, lifecycle status, created timestamp |
| `workspace_members` | User-to-workspace relationship | Unique workspace + auth subject; active/suspended/revoked; role; invited/accepted timestamps |
| `module_grants` | Explicit module entitlement | Workspace + member + module key; granted/revoked; actor and reason |
| `approval_requests` | Consequential-action approval workflow | Target action/resource, requester, status, expiry, immutable decision metadata |
| `approval_events` | Append-only audit history | Request ID, actor, event type, timestamp, reason; no client-side mutation |
| `integration_connections` | External system connection metadata | Workspace scope, provider, secret reference only; never store raw OAuth/API secrets in ordinary rows |

Initial roles should be deliberately small: `founder`, `admin`, `manager`, and `member`. Roles are not interchangeable with module grants: a role may authorize administration of grants, while each module still requires an explicit entitlement. Only a verified founder authority may approve governance-sensitive actions. The founder's authority must come from a server-controlled assignment, not user-editable Supabase metadata.

RLS policies for these tables must scope rows to the workspace(s) the current subject is actively a member of, with write policies separated by action and role. Enforce the same policy in server-side service functions; RLS is defense in depth, not a replacement for authorization. Use transactions for membership/grant changes and append approval events atomically. Revoke module grants and pending approvals when membership is suspended or revoked.

### Test coverage gap found

The existing `rls-policies.integration.test.ts` file is not a live database integration test: it mocks `dbActions` and simulates RLS behavior in JavaScript. `with-rls.test.ts` also mocks the database transaction. These are useful unit tests, but they do not prove PostgreSQL policy enforcement or isolation across pooled connections. Before adding workspace tables, add a real disposable-Postgres CI job that:
1. Creates two distinct users and two workspaces.
2. Exercises reads and writes under each user's `withRLS` transaction.
3. Proves cross-workspace reads and writes are denied.
4. Proves a missing identity cannot read private workspace records.
5. Reuses pooled connections across alternating users to prove transaction-local identity does not leak.
6. Tests revocation, approval expiry, and append-only audit behavior.

No workspace tables, migrations, or database settings have been changed. This section is a reviewed implementation design, not a claim that the controls already exist.

### PostgreSQL RLS integration test implementation

A real-database integration test now exists at `lib/db/__tests__/rls-postgres.integration.test.ts`. It is enabled when both `DATABASE_URL` (owner/setup connection) and `DATABASE_RESTRICTED_URL` (non-owner runtime connection) are configured. It uses the repository's migrated `chats` table and the actual `withRLS` helper to verify:
- user A can read their private row but cannot read user B's row;
- user B can read their own private row;
- an unscoped runtime connection cannot read private rows;
- user A cannot insert a row claiming user B as owner;
- a transaction-local identity does not remain set after commit on a single-connection pool.

The CI test job now provisions a disposable PostgreSQL 17 service, applies the repository migrations to that disposable database, creates a non-superuser/non-BYPASSRLS `app_user`, grants only the database/table privileges required by the test suite, and runs Vitest with the owner and restricted URLs separated. The workflow is configured for pushes to `feature/hyperfya-workspace-foundation` as well as `main`.

**Execution status at documentation time:** GitHub's checks and Actions-run endpoints returned zero runs/checks for the latest workflow commits. Therefore the integration test and pipeline are implemented but have not yet been observed executing. Do not treat them as passing until a run appears and all required jobs succeed.


### Workspace authority implementation — development branch only

The first database-backed authority layer is now implemented in this branch.

**Migration:** `drizzle/0021_hyperfya_workspace_authority.sql` (registered in the Drizzle migration journal; not applied to any existing database).

**Tables introduced:**
- `workspaces`: workspace owner and active/suspended state.
- `workspace_members`: one membership per user/workspace, with founder/admin/manager/member roles and active/suspended/revoked status.
- `module_grants`: explicit per-user, per-workspace module grants.
- `approval_requests`: module/action-specific requests with requester, decision-maker, decision note, and mandatory expiry for approved requests.
- `approval_events`: append-only approval history linked to the request and workspace.

**Database enforcement:**
- RLS is enabled on all five tables.
- Membership helper functions use fixed search paths and `SECURITY DEFINER` to avoid recursive RLS checks; they expose only boolean authorization results.
- Suspended workspaces and inactive memberships fail the active membership check.
- Founder membership identity cannot be reassigned, demoted, or suspended through ordinary membership updates.
- Founders may appoint admins; admins may assign manager/member roles but cannot create, promote, or manage another admin.
- Module grants require founder/admin authority and an active target membership.
- Only a different founder can approve a founder-gated request; self-approval is denied. A founder with an explicit Governance grant can enter the Governance module to review and administer requests; this does not waive action-level approval requirements for other members.
- Approved requests require a future expiry. Request identity and submitted reason are immutable after submission.
- Admins may revoke pending requests only after the requester has been suspended or revoked.
- Approval events have no runtime UPDATE/DELETE grant and are protected by RLS.
- Membership suspension/revocation is performed transactionally with active module-grant revocation and pending-approval closure by the repository operation.

**Server-side repository:** `lib/hyperfya/workspaces/repository.ts` derives the actor from the configured server auth provider, then uses `withRLS` for workspace creation, workspace listing, access resolution, module approval requests/decisions, module grants, member role changes, roster reads, and membership suspension/revocation. Workspace creation atomically creates the founder membership and initial Command Center, AI Studio, and Governance grants. Founder access to Governance is required to administer approval requests.

**Typed database integration:** `lib/db/hyperfya-workspace-schema.ts` defines the new tables for Drizzle queries; `lib/db/index.ts` registers them with the runtime database client. The SQL migration remains authoritative for RLS policies, triggers, and constraints.

**PostgreSQL integration coverage:** `lib/db/__tests__/workspace-authority.integration.test.ts` exercises cross-workspace isolation, grant visibility, member grant denial, admin promotion denial, founder-only approval, self-approval denial, approval expiry, and grant/request revocation after membership suspension. These tests are configured for the disposable PostgreSQL 17 CI service. The CI workflow also exposes a manual `workflow_dispatch` trigger; the GitHub connector has not produced an Actions run for API-created commits, so a manual GitHub Actions run is still needed to obtain execution results.

**Not yet connected:** workspace creation and administration are not yet exposed through UI routes/server actions; no invitation or account-linking flow exists; the migration has not been applied to the existing Hyperfya Auth project or any production database. Do not treat this as deployed or production-ready.

**Validation status:** GitHub currently reports no Actions runs/checks for the latest feature-branch commits. The tests and CI environment are authored, but no test, type-check, lint, formatting, or build result has been observed. Run the full pipeline and resolve failures before wiring these operations into the UI.

### Authenticated workspace entry UI — development branch only

The Command Center now resolves the current account through Morphic's configured server-side auth provider and displays only workspaces returned by the RLS-scoped `listMyWorkspaces()` repository query.

Added:
- `app/workspace/actions.ts`: server action for workspace creation, with server-side input validation and generic user-facing failure handling.
- `components/workspace/create-workspace-form.tsx`: mobile-friendly form that submits to the server action and refreshes the server-rendered workspace list.
- `app/workspace/page.tsx`: authenticated workspace list and creation entry point. Anonymous sessions are not offered workspace creation; storage failures do not pretend that a workspace was created.

**Still intentionally deferred:** invitations, email delivery, account linking, workspace switching, team roster controls, and module-level route enforcement. These need an explicit invitation lifecycle and must not be simulated with manually entered user IDs or UI-only role checks. Existing module cards are navigation/availability indicators, not security grants; protected routes still need to call the server-side authorization repository before they expose data or actions.

**Validation:** this UI code is committed to the isolated branch but has not yet been type-checked, linted, built, or exercised against the disposable PostgreSQL CI service. The manual Actions trigger remains available.