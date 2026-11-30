import Link from 'next/link'

import { hyperfyaModules } from '@/lib/hyperfya/modules'

const statusLabel = {
  available: 'Available',
  planned: 'Integration planned',
  'approval-gated': 'Approval required'
} as const

export default function WorkspacePage() {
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
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2d58a]"
            >
              Open AI workspace
            </Link>
            <Link
              href="/workspace/governance"
              className="inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2d58a]"
            >
              Review governance
            </Link>
          </div>
        </section>

        <section aria-labelledby="modules-heading" className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 id="modules-heading" className="text-lg font-semibold text-foreground">
                Workspace modules
              </h2>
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
              <Link
                key={module.id}
                href={module.href}
                className="group flex min-h-44 flex-col justify-between rounded-xl border border-border bg-card p-5 transition-colors hover:border-[#d6ad55]/70 hover:bg-accent/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2d58a]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-semibold text-foreground group-hover:text-[#f2d58a]">
                      {module.label}
                    </h3>
                    <span
                      className="shrink-0 rounded-full border border-border px-2 py-1 text-[10px] font-medium text-muted-foreground"
                      aria-label={statusLabel[module.status]}
                    >
                      {statusLabel[module.status]}
                    </span>
                  </div>
                  <p className="text-sm leading-6 text-muted-foreground">
                    {module.description}
                  </p>
                </div>
                <p className="mt-5 text-xs text-muted-foreground">
                  System owner: <span className="text-foreground/80">{module.owner}</span>
                </p>
              </Link>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-[#d6ad55]/25 bg-[#d6ad55]/[0.05] p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d6ad55]">
            Operating principle
          </p>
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
