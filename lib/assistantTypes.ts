export const assistantFocus = {
  auto: 'Business context',
  feedback: 'Customer feedback',
  knowledge: 'Business knowledge',
  actions: 'Corrective actions',
  team: 'Team directory',
}
export type Focus = keyof typeof assistantFocus
export const assistantRanges = {
  '7': 'Last 7 days',
  '30': 'Last 30 days',
  '90': 'Last 90 days',
  '365': 'Last 365 days',
  all: 'All time',
  custom: 'Custom dates',
} as const
export type AssistantRange = keyof typeof assistantRanges
export function isAssistantRange(value: unknown): value is AssistantRange {
  return typeof value === 'string' && Object.hasOwn(assistantRanges, value)
}

export const conversationStarters = [
  'What are customers complaining about most?',
  'Investigate recurring problems from this week.',
  'Why has customer satisfaction declined?',
  'Which issues should I address first?',
  'Create an action plan for our most common complaint.',
  'What has improved since our last corrective action?',
]
export type Conversation = {
  issue_pattern?: string | null
  feedback_id?: string | null
  id: string
  title: string
  location_ids: string[]
  location_id: string | null
  start_day: string
  end_day: string
  focus: Focus
  pinned: boolean
  updated_at: string
}
export type Source = {
  connectorProvider?: 'drive' | 'gmail' | 'slack' | 'calendar' | 'upload'
  citation?: import('./citations').Citation
  unavailable?: boolean
  retrievedAt?: string
  label: string
  detail: string
  href: string
  sourceId?: string
  version?: number
  passage?: string
  permittedMethod?: string
  conflict?: boolean
  kind: 'Knowledge' | 'Feedback' | 'Procedure' | 'Workflow' | 'Team' | 'Metric' | 'Investigation' | 'Connector'
}
export type Evidence = {
  dependencies?:import('./citations').Citation[]
  findings?:import('./evidenceFindings').Finding[]
  sources?: Source[]
  metrics?: { label: string; current: number | null; previous: number | null }[]
  proposal?: {
    theme: string
    key: string
    location: string
    locationName: string
    feedbackUrl?: string
    issueUrl?: string
    count: number
  }
  result?: { id: string; href: string }
}
export type AssistantTurn = {
  id: string
  question: string
  status: 'sending' | 'retrieving' | 'generating' | 'complete' | 'failed' | 'stopped'
  answer: string
  evidence: Evidence
  follow_ups: string[]
  message: string | null
  created_at: string
}
