import Link from 'next/link'
import { notFound } from 'next/navigation'

import { getHyperfyaModule } from '@/lib/hyperfya/modules'

const statusLabel = {
  available: 'Available',
  planned: 'Integration planned',
  'approval-gated': 'Approval required'
} as const

export default async function WorkspaceModulePage({
  params
}: {
  params: Promise<{ moduleId: string }>
}) {
  const { moduleId } = await params
  const module = getHyperfyaModule(moduleId)

  if (!module || module.id === 'command-center') {
    notFound()
  }

  const isAiStudio = module.id === 'ai-studio'

  return (
    <div className="h-full w-full overflow-y-auto bg-background">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 pb-12 pt-16 sm:px-6 md:pt-20">
        <Link
          href="/workspace"
          className="w-fit text-sm text-muted-foreground transition-colors hover:text-[#f2d58a]"
        >
          ← Back to Command Center
        </Link>

        <section className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#d6ad55]">
            {module.owner}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {module.label}
          </h1>
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
            {module.description}
          </p>
          <span className="inline-flex rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground">
            {statusLabel[module.status]}
          </span>
        </section>

        {isAiStudio ? (
          <section className="rounded-xl border border-[#d6ad55]/30 bg-card p-5 sm:p-6">
            <h2 className="font-semibold text-foreground">Morphic AI is available</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              The existing Morphic AI experience remains available as the first
              working capability in this workspace.
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex min-h-11 items-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2d58a]"
            >
              Open AI workspace
            </Link>
          </section>
        ) : (
          <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
            <p className="text-sm font-semibold text-foreground">
              Integration is not connected yet
            </p>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              This page is an intentional workspace placeholder. The source
              system remains independent; no data is being copied, modified,
              or represented as connected. The adapter and access controls
              must be reviewed before this module becomes operational.
            </p>
          </section>
        )}

        <section className="rounded-xl border border-border bg-background p-5">
          <h2 className="text-sm font-semibold text-foreground">Integration boundary</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Owning system: {module.owner}. Workspace visibility is not an
            authorization grant. Any future protected action must be checked
            by the owning service and the Hyperfya server.
          </p>
        </section>
      </div>
    </div>
  )
}
