export type HyperfyaModuleStatus = 'available' | 'planned' | 'approval-gated'

export interface HyperfyaModule {
  id: string
  label: string
  href: string
  description: string
  owner: string
  status: HyperfyaModuleStatus
  category: 'workspace' | 'integration' | 'governance'
}

/**
 * Describes the workspace surface, not authorization.
 * Protected pages and actions must independently enforce server-side access.
 */
export const hyperfyaModules: HyperfyaModule[] = [
  {
    id: 'command-center',
    label: 'Command Center',
    href: '/workspace',
    description: 'A single overview of work, systems, and decisions.',
    owner: 'Morphic workspace',
    status: 'available',
    category: 'workspace'
  },
  {
    id: 'ai-studio',
    label: 'AI Studio',
    href: '/workspace/ai-studio',
    description: 'Research, answer generation, and AI-assisted workflows.',
    owner: 'Morphic',
    status: 'available',
    category: 'workspace'
  },
  {
    id: 'developer-studio',
    label: 'Developer Studio',
    href: '/workspace/developer-studio',
    description: 'Repository activity, development workflows, and build visibility.',
    owner: 'GitSync',
    status: 'planned',
    category: 'integration'
  },
  {
    id: 'knowledge-center',
    label: 'Knowledge Center',
    href: '/workspace/knowledge-center',
    description: 'Documents, ingestion jobs, evidence, and source traceability.',
    owner: 'Ingestion Engine / Evidence Workbench',
    status: 'planned',
    category: 'integration'
  },
  {
    id: 'team-operations',
    label: 'Team Operations',
    href: '/workspace/team-operations',
    description: 'Projects, responsibilities, work queues, and operating procedures.',
    owner: 'Dynafuse Operations',
    status: 'planned',
    category: 'integration'
  },
  {
    id: 'virtual-worlds',
    label: 'Virtual Worlds',
    href: '/workspace/virtual-worlds',
    description: 'Entry points for Hyperfy worlds and virtual experiences.',
    owner: 'Hyperfy',
    status: 'planned',
    category: 'integration'
  },
  {
    id: 'governance',
    label: 'Governance & Approvals',
    href: '/workspace/governance',
    description: 'Decision records, risk reviews, and human approval workflows.',
    owner: 'Dynafuse Operations',
    status: 'approval-gated',
    category: 'governance'
  }
]

export function getHyperfyaModule(id: string): HyperfyaModule | undefined {
  return hyperfyaModules.find(module => module.id === id)
}
