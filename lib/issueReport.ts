import type { ChatAnswer } from './chatAnswer'
import { workspaceAnswerSchema } from './chatAnswer'
import type { Evidence } from './assistantTypes'

const list = { type: 'array', maxItems: 3, items: { type: 'string' } }
const properties = {
  scope: workspaceAnswerSchema.properties.scope,
  factors: {
    type: 'array',
    maxItems: 3,
    items: {
      type: 'object',
      additionalProperties: false,
      required: ['text', 'feedback', 'context'],
      properties: { text: { type: 'string' }, feedback: { type: 'integer' }, context: { type: 'integer' } },
    },
  },
  hypotheses: list,
  missing: list,
  nextSteps: list,
  followUps: list,
  interestTopic: workspaceAnswerSchema.properties.interestTopic,
}
export const issueReportSchema = {
  type: 'object',
  additionalProperties: false,
  properties,
  required: Object.keys(properties),
}
export type IssueReport = ChatAnswer & {
  factors?: { text: string; feedback: number; context: number }[]
  hypotheses?: string[]
  missing?: string[]
  nextSteps?: string[]
}

export function renderIssueReport(data: IssueReport, evidence: Evidence): ChatAnswer {
  if (data.scope !== 'business' || !data.factors) return data
  const sources = evidence.sources ?? []
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
  const factors = data.factors.flatMap((f) => {
    const feedback = sources[f.feedback - 1],
      context = sources[f.context - 1]
    if (
      feedback?.kind !== 'Feedback' ||
      !context ||
      context.conflict ||
      context.detail.startsWith('Historical category plan') ||
      !['Procedure', 'Knowledge', 'Workflow', 'Connector'].includes(context.kind) ||
      !f.text.trim()
    )
      return []
    return [clean(f.text.replace(/\[S\d+\]/g,'')) + ' (' + feedback.label + ' · ' + context.label + ') [S' + f.feedback + '] [S' + f.context + ']']
  })
  const [matches, total] = evidence.metrics ?? []
  const groups: [string, string[]][] = [
    [
      'Confirmed observations',
      [
        `${matches?.current ?? 0} of ${total?.current ?? 0} first-party submissions in the selected period reported this experience.` + (sources.some(s=>s.kind==='Metric') ? ' [S'+(sources.findIndex(s=>s.kind==='Metric')+1)+']' : ''),
      ],
    ],
    [
      'Supported contributing factors',
      factors.length ? factors : ['The available records do not establish a contributing factor.'],
    ],
    [
      'Unverified hypotheses',
      data.hypotheses?.length ? data.hypotheses : ['No additional hypothesis was identified.'],
    ],
    [
      'Missing information',
      data.missing?.length ? data.missing : ['No further information was identified in this assessment.'],
    ],
    [
      'Recommended next steps',
      data.nextSteps?.length
        ? data.nextSteps
        : ['Review the original submissions before approving a change.'],
    ],
  ]
  return {
    ...data,
    answer: groups
      .map(([title, items]) => '**' + title + '**\n' + items.map((s) => '- ' + clean(s)).join('\n'))
      .join('\n\n'),
  }
}
