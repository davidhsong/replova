import type { Source } from './assistantTypes'
import { citedIndices } from './citations'

export type Finding = {
  start: number
  end: number
  kind:
    | 'Reported observation'
    | 'Calculated metric'
    | 'Cited assessment'
    | 'Possible contributing factor'
    | 'Unverified hypothesis'
    | 'Missing information'
    | 'Recommendation'
    | 'Unverified assessment'
  sources: number[]
}

// Store positions in the existing answer. The receipt does not duplicate the claim or the source text.
export function findingsFor(answer: string, sources: Source[], issueReport = false): Finding[] {
  const findings: Finding[] = []
  let section = '',
    offset = 0
  for (const line of answer.split('\n')) {
    const start = offset
    offset += line.length + 1
    if (!line.trim() || /^[|\s:-]+$/.test(line)) continue
    if (/^\s*(?:\*\*[^*]+\*\*|#{1,6}\s+.+)\s*$/.test(line)) {
      section = line.toLowerCase()
      continue
    }
    const refs = citedIndices(line, sources)
    const text = line.replace(/\[S\d+\]/g, '').trim()
    const quote = refs.some((n) => {
      const s = sources[n - 1],
        passage = (s.passage || s.detail).trim()
      return s.kind === 'Feedback' && passage.length > 8 && text.includes(passage)
    })
    let kind: Finding['kind'] = 'Unverified assessment'
    if (/missing information/.test(section)) kind = 'Missing information'
    else if (/hypothes|possible causes/.test(section)) kind = 'Unverified hypothesis'
    else if (/recommend|next steps/.test(section)) kind = 'Recommendation'
    else if (
      issueReport &&
      /confirmed observations/.test(section) &&
      refs.some((n) => sources[n - 1].kind === 'Metric')
    )
      kind = 'Calculated metric'
    else if (refs.length && /contributing factors/.test(section)) kind = 'Possible contributing factor'
    else if (quote) kind = 'Reported observation'
    else if (refs.length) kind = 'Cited assessment'
    findings.push({ start, end: start + line.length, kind, sources: refs })
  }
  return findings
}
