import { createHash } from 'node:crypto'

type SlackMessage = { ts?: unknown; text?: unknown; subtype?: unknown; bot_id?: unknown; blocks?: { block_id?: string }[] }
export const slackTimestamp = (value: unknown): value is string => typeof value === 'string' && /^\d{10}\.\d{6}$/.test(value)
const blockId = (id: string) => 'replova-task-' + id

export function slackMessages(messages: SlackMessage[]) {
  return messages.slice(0, 15).flatMap(message => {
    if (!slackTimestamp(message?.ts) || typeof message.text !== 'string' || message.bot_id ||
        (message.subtype && message.subtype !== 'thread_broadcast')) return []
    const body = message.text.trim().slice(0, 1600)
    return body ? [{ ts: message.ts, body, digest: createHash('sha256').update(body).digest('hex') }] : []
  })
}

export function slackBlock(id: string, instruction: string) {
  // Slack echoes this documented Block Kit field in message history.
  return { type: 'section', block_id: blockId(id), text: { type: 'plain_text', text: instruction } }
}

export function slackReceipt(history: { ok?: boolean; messages?: SlackMessage[] } | null, id: string) {
  if (!history?.ok || !Array.isArray(history.messages)) return null
  const message = history.messages.find(message => message?.bot_id && slackTimestamp(message.ts) &&
    Array.isArray(message.blocks) && message.blocks.some(block => block?.block_id === blockId(id)))
  return slackTimestamp(message?.ts) ? message.ts : null
}
