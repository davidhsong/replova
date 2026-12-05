import type { AssistantTurn } from '@/lib/assistantTypes'

export function turnProgress({ status, evidence }: AssistantTurn) {
  if (status === 'sending') return ['Sending question']
  const steps = ['Question submitted']
  if (status === 'retrieving') return [...steps, 'Retrieving workspace evidence']
  if (evidence.sources) {
    const count = evidence.sources.length
    steps.push(count ? `Retrieved ${count} workspace ${count === 1 ? 'source' : 'sources'}` : 'Checked the workspace for relevant sources')
  }
  if (evidence.metrics?.length) steps.push('Loaded the metrics available for this question')
  if (evidence.findings?.length) steps.push('Checked source references and labeled findings')
  if (evidence.proposal) steps.push('Prepared a corrective action for review')
  switch (status) {
    case 'generating': return [...steps, 'Preparing answer']
    case 'complete': return [...steps, 'Answer saved']
    case 'stopped': return [...steps, 'Generation stopped']
    default: return [...steps, 'Request interrupted']
  }
}
