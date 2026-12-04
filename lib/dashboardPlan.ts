import type { Book } from '@/lib/pilot/workflow'

export type DashboardPlan = {
  version?: number
  title?: string
  owner?: string
  ownerId?: string
  due?: string
  target?: number
  total?: number
  concerns?: number
  followUpStart?: string
  followUpDays?: number
  recommendation?: string
  knowledgeCapturedAt?: string
  knowledge?: import('./assistantTypes').Source[]
  measure?: { label: string; baseline: string; followUp: string }
  steps?: Record<string, { owner: string; ownerId?: string; done: boolean; note?: string }>
}

export function planSteps(book: Book & {dashboard_plan?:DashboardPlan}) {
  const state = book.state as Book['state'] & { nextAction?: string }
  return [
    { key:'evidence', title:'Review the supporting responses', instruction:'Read the original feedback with the team and identify when the issue occurs.' },
    { key:'action', title:'Choose and assign an action', instruction:book.dashboard_plan?.recommendation || state.nextAction || 'Choose one practical change and assign it to a team member.' },
    { key:'check', title:'Check how the change is working', instruction:'Observe the affected process and record examples from the next comparable period.' },
    { key:'measure', title:'Review the outcome', instruction:'Compare concern share in equal-length periods at this location before closing the plan.' },
  ]
}

export type WorkspaceBook = Book & { dashboard_plan: DashboardPlan; state: Book['state'] & { stage?: string; nextAction?: string } }
