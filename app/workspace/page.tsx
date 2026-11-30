import Link from 'next/link'

import { CreateWorkspaceForm } from '@/components/workspace/create-workspace-form'
import { getAuthProvider } from '@/lib/auth/provider'
import { hyperfyaModules } from '@/lib/hyperfya/modules'
import { listMyWorkspaces } from '@/lib/hyperfya/workspaces/repository'

const statusLabel = {
  available: 'Available',
  planned: 'Integration planned',
  'approval-gated': 'Approval required'
} as const

export default async function WorkspacePage() {
  const user = await getAuthProvider().getCurrentUser()
  let workspaces: Awaited<ReturnType<typeof listMyWorkspaces>> = []
  let workspaceReadFailed = false

  if (user) {
    try {
      workspaces = await listMyWorkspaces()
    } catch (error) {
      console.error('Unable to load Hyperfya workspaces:', error)
      workspaceReadFailed = true
    }
  }

  return (
    <div className="h-full w-full overflow-y-auto bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pb-12 pt-16 sm:px-6 md:pt-20">
        <section className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#d6ad55]">
            Dynafuse · Hyperfya workspace
          </p>
          <div className="max-w-3xl space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              One workspace. Connected capabilities.
            </h1>
            <p className="max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
              Your central place to work across AI, development, knowledge,
              team operations, and virtual worlds—with clear boundaries and
              human approval for consequential actions.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href="/" className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
              Open AI workspace
            </Link>
            <Link href="/workspace/governance" className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent">
              Review governance
            </Link>
          </div>
        </section>

        <section aria-labelledby="account-workspaces-heading" className="space-y-4 rounded-xl border border-[#d6ad55]/25 bg-card p-5 sm:p-6">
          <div className="space-y-1">
            <h2 id="account-workspaces-heading" className="text-lg font-semibold text-foreground">
              Your workspaces
            </h2>
            <p className="text-sm text-muted-foreground">
              Workspaces are private to their active members. Your identity is resolved by the configured sign-in provider.
            </p>
          </div>
          {!user ? (
            <p className="rounded-lg border border-border bg-background p-4 text-sm text-muted-foreground">
              Sign in with an authenticated account to create or view workspaces. Anonymous sessions cannot own a workspace.
            </p>
          ) : workspaceReadFailed ? (
            <p role="status" className="rounded-lg border border-border bg-background p-4 text-sm text-muted-foreground">
              Workspace storage is not available in this deployment yet. No workspace data has been changed.
            </p>
          ) : (
            <>
              {workspaces.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {workspaces.map(workspace => (
                    <article key={workspace.id} className="rounded-lg border border-border bg-background p-4">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-semibold text-foreground">{workspace.name}</h3>
                        <span className="rounded-full border border-[#d6ad55]/30 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#d6ad55]">
                          {workspace.role}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Membership: {workspace.memberStatus} · Workspace: {workspace.status}
                      </p>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg border border-border bg-background p-4 text-sm text-muted-foreground">
                  No workspace is associated with this account yet. Create the first workspace to establish its founder membership.
                </p>
              )}
              <div className="border-t border-border pt-4">
                <h3 className="mb-3 text-sm font-semibold text-foreground">Create a workspace</h3>
                <CreateWorkspaceForm />
              </div>
            </>
          )}
        </section>

        <section aria-labelledby="modules-heading" className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 id="modules-heading" className="text-lg font-semibold text-foreground">Workspace modules</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Each system keeps its own data and operational boundaries.
              </p>
            </div>
            <span className="hidden rounded-full border border-border px-3 py-1 text-xs text-muted-foreground sm:inline-flex">
              {hyperfyaModules.length} modules
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {hyperfyaModules.map(module => (
              <Link key={module.id} href={module.href} className="group flex min-h-44 flex-col justify-between rounded-xl border border-border bg-card p-5 transition-colors hover:border-[#d6ad55]/70 hover:bg-accent/40">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-semibold text-foreground group-hover:text-[#f2d58a]">{module.label}</h3>
                    <span className="shrink-0 rounded-full border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground">
                      {statusLabel[module.status]}
                    </span>
                  </div>
                  <p className="text-sm leading-6 text-muted-foreground">{module.description}</p>
                </div>
                <p className="mt-5 text-xs text-muted-foreground">
                  System owner: <span className="text-foreground/80">{module.owner}</span>
                </p>
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-[#d6ad55]/25 bg-[#d6ad55]/[0.05] p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d6ad55]">Operating principle</p>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-foreground/90">
            AI can research, prepare, and recommend. Access checks remain
            server-side, and consequential actions wait for an authorized
            human decision. A module appearing here does not grant permission
            to use it.
          </p>
        </section>
      </div>
    </div>
  )
}