export const chatAnswerSchema = {
  type: 'object',
  properties: { points: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 4 } },
  required: ['points'],
  additionalProperties: false,
}
export const chatAnswerFormat =
  'Answer in one to four short bullet points, under 700 characters total. Lead with the direct answer. Give each point one finding, supporting detail, or requested action. Use plain language without Markdown or bullet prefixes.'

// Older model receipts contain a single answer string. Keep retries and history readable.
export type ChatAnswer = { points?: string[]; answer?: string }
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
  properties: { answer: { type: 'string' } },
  required: ['answer'],
  additionalProperties: false,
}
export const workspaceAnswerFormat =
  'Use at most 850 characters. For an analytical answer, start with a short standalone **bold finding** on its own line. Follow it with concise Markdown bullets. Indent supporting bullets by two spaces under the claim they support. Use a second standalone **bold heading** for the action when needed. For simple questions answer directly in one short paragraph. Ground all numbers and dates in the supplied records. Never invent links.'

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
