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
