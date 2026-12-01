export const chatAnswerSchema = {
  type: 'object',
  properties: { points: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 4 } },
  required: ['points'],
  additionalProperties: false,
}
export const chatAnswerFormat =
  'Answer in one to four short bullet points, under 700 characters total. Lead with the direct answer. Give each point one finding, supporting detail, or requested action. Use plain language without Markdown or bullet prefixes.'

// Older model receipts contain a single answer string. Keep retries and history readable.
export type ChatAnswer = { points?: string[]; answer?: string; followUps?: string[] }
export function chatAnswerText(data: ChatAnswer): string {
  return (
    data.points
      ?.map((point) => point.trim())
      .filter(Boolean)
      .join('\n') ||
    data.answer ||
    ''
  )
}

export const workspaceAnswerSchema = {
  type: 'object',
  properties: {
    answer: { type: 'string' },
    followUps: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 3 },
  },
  required: ['answer', 'followUps'],
  additionalProperties: false,
}
export const workspaceAnswerFormat = [
  'Put the answer first in the answer field. Lead with the direct finding and use at most 1,000 characters.',
  'For analysis or advice, use short standalone **bold headings**, followed by bullets. Put each finding on its own bullet. Add a supporting detail or example only when it helps, indented by two spaces under its parent bullet. Separate the findings and the next steps when both are relevant. Avoid long paragraphs. For a simple fact or clarification, answer in one or two sentences.',
  'Ground claims, numbers and dates in the data. Use only the supplied links.',
  'Separately provide two or three short follow-up questions in followUps. Write them in the user?s voice. Each should be a specific, distinct next question that builds on the current request and answer, such as checking supporting feedback, comparing a meaningful segment, deciding what to do next, or measuring the outcome. Make the questions self-contained and answerable with workspace feedback or practical advice. Do not repeat the original question or promise unavailable data.',
].join(' ')

export function chatFollowUps(value: unknown, question = ''): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set([question.trim().toLowerCase().replace(/[?.!]+$/, '')])
  const suggestions: string[] = []
  for (const entry of value) {
    if (typeof entry !== 'string') continue
    const text = entry.trim().replace(/\s+/g, ' ')
    const key = text.toLowerCase().replace(/[?.!]+$/, '')
    if (!key || text.length > 120 || seen.has(key)) continue
    seen.add(key)
    suggestions.push(text)
    if (suggestions.length === 3) break
  }
  return suggestions
}

// Read the first JSON string as it grows. Hold incomplete escape sequences until
// the next event so the browser receives actual Markdown and complete newlines.
export function partialWorkspaceAnswer(json: string) {
  const match = /^\s*\{\s*"answer"\s*:\s*"((?:[^"\\]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*)/.exec(json)
  if (!match?.[1]) return ''
  try {
    return (JSON.parse('"' + match[1] + '"') as string).replace(/[\uD800-\uDBFF]$/, '')
  } catch {
    return ''
  }
}
