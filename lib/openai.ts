import 'server-only'

import { createHash, randomUUID } from 'node:crypto'
import { getSupabaseAdmin } from './supabase'
import { calculateCost, notifyBudget } from './apiBudget'
import OpenAI from 'openai'

export const OPENAI_MODEL = process.env.OPENAI_MODEL?.trim() || 'gpt-6-luna'

let client: OpenAI | null = null

export function modelCallsEnabled() {
  return process.env.REPLOVA_MODEL_CALLS_ENABLED !== 'false'
}

export class ModelGenerationDisabled extends Error {
  readonly status = 503

  constructor() {
    super('Model generation is disabled.')
  }
}

export function getOpenAI(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('OpenAI is not configured')
  if (!client) client = new OpenAI({ apiKey, maxRetries: 0, timeout: 45_000 })
  return client
}

type JsonSchema = Record<string, unknown>
export type ModelReceipt = {
  model: string
  requestId: string | null
  inputTokens: number | null
  outputTokens: number | null
  modelCallMs: number
}

// Input ceilings in UTF-8 bytes. No feature exposes tools or a model-driven loop.
const inputLimits: Record<string, number> = {
  operating_playbook_draft: 48000, dashboard_issue_plan: 24_000,
  workspace_feedback_answer: 28_000, auto_reply: 12_000, review_reply_variants: 12_000, review_analysis: 34_000,
  local_feedback: 16_000, demo_feedback_answer: 40_000, weekly_action_items: 40_000,
  competitor_selection: 80_000, feedback_operations_analysis: 90_000,
  playbook_improvement_proposals: 170_000, dashboard_playbook_draft: 18_000, youtube_comment_reply: 45_000,
  youtube_comment_classification_and_draft: 45_000,
  dashboard_team_profile: 10_000,
  dashboard_team_hierarchy: 80_000,
}

type JobOptions = {
  scope: string
  turnId?: string
  operation?: string
  rate?: { limit: number; seconds: number }
  name: string
  instructions: string
  input: string
  schema: JsonSchema
  maxOutputTokens: number
  signal?: AbortSignal
  onTextDelta?: (text: string) => void
  onModelResponse?: (receipt: ModelReceipt) => void
  founderAsk?: {
    ownerId: string | null
    workspaceId: string
    origin: string | null
    question: string
    fresh: boolean
  }
}

function founderAskJob(options: JobOptions) {
  const ask = options.founderAsk
  const setting = process.env.REPLOVA_FOUNDER_ASK_ONCE
  if (!setting || !ask?.fresh || !ask.ownerId || ask.origin !== 'https://www.replova.app' ||
    process.env.NEXT_PUBLIC_SUPABASE_URL !== 'https://rxapxrlkfjpauounengo.supabase.co' ||
    options.name !== 'workspace_feedback_answer' || options.operation !== 'workspace_feedback_chat') return null
  const grant = (() => {
    try { return JSON.parse(setting) } catch { return null }
  })()
  const expires = Date.parse(grant?.expiresAt)
  const questionHash = createHash('sha256').update(ask.question).digest('hex')
  if (!Number.isFinite(expires) || expires <= Date.now() || grant.ownerId !== ask.ownerId ||
    grant.workspaceId !== ask.workspaceId || grant.questionHash !== questionHash) return null
  // Keep the same key across tabs, conversations, redeploys and expiry changes.
  return modelTurnJobKey(JSON.stringify([ask.ownerId, ask.workspaceId]), 'founder_ask_once', questionHash)
}

export function modelTurnJobKey(scope: string, name: string, turnId: string) {
  return createHash('sha256').update(JSON.stringify([scope, name, turnId])).digest('hex')
}

export async function createStructuredResponse<T>(options: JobOptions) {
  const workspaceAnswersEnabled = process.env.REPLOVA_WORKSPACE_ANSWERS_ENABLED === 'true'
    && options.name === 'workspace_feedback_answer' && options.operation === 'workspace_feedback_chat'
  const enabled = modelCallsEnabled() || workspaceAnswersEnabled
  const oneUseJob = enabled ? null : founderAskJob(options)
  if (!enabled && !oneUseJob) throw new ModelGenerationDisabled()
  const { name, scope, instructions, input, schema, maxOutputTokens, signal } = options
  const client = getOpenAI()
  const payload = {
    model: OPENAI_MODEL, instructions, input, max_output_tokens: maxOutputTokens,
    reasoning: { effort: 'low' as const }, store: false,
    text: { format: { type: 'json_schema' as const, name, strict: true, schema } },
  }
  const encoded = JSON.stringify(payload)
  if (!scope || !inputLimits[name] || Buffer.byteLength(input) > inputLimits[name] ||
    Buffer.byteLength(encoded) > 180_000 || maxOutputTokens > 3000)
    throw new Error('Invalid model request size or scope')
  const job = oneUseJob ?? modelTurnJobKey(scope, name, options.turnId ?? encoded)
  const admin = getSupabaseAdmin()
  signal?.throwIfAborted()
  const lease = randomUUID()
  let prepared
  if (oneUseJob) {
    // A plain insert spends this grant atomically. No retry path can replace this row.
    const { error } = await admin.from('model_jobs').insert({
      job_key: job, feature: name, lease, lease_until: new Date(Date.now() + 20_000).toISOString(),
    })
    if (error?.code === '23505')
      throw Object.assign(new Error('The one-time model authorization is already spent.'), { status: 409 })
    if (error) throw new Error('Model job unavailable')
    prepared = 'prepared_here'
  } else {
    const { data, error } = await admin.rpc('model_prepare', { p_job: job, p_feature: name, p_lease: lease })
    if (error) throw new Error('Model job unavailable')
    prepared = data
  }
  const { data: claim, error } = prepared === 'prepared_here' ? await admin.rpc('model_claim', {
    p_job: job, p_lease: lease, p_model: OPENAI_MODEL, p_operation: options.operation ?? name,
    p_reserve: calculateCost(OPENAI_MODEL, Buffer.byteLength(encoded) + 128, maxOutputTokens),
    p_limit: options.rate?.limit ?? null, p_window_seconds: options.rate?.seconds ?? null,
  }) : { data: prepared, error: null }
  if (error) throw new Error('Model reservation unavailable')
  const decode = (text: string, receipt: ModelReceipt) => {
    options.onModelResponse?.(receipt)
    let data: T
    try { data = JSON.parse(text) as T }
    catch { throw new Error('Model returned invalid JSON') }
    return { ...receipt, data, jobKey: job }
  }
  if (claim !== 'dispatch') {
    if (claim === 'limit' || claim === 'budget') throw Object.assign(new Error('Model limit reached'), { status: 429 })
    if (oneUseJob) throw new Error('The one-time model authorization could not be dispatched.')
    // Join a concurrent caller using DB reads only. A lost outbound response stays unresolved.
    const until = Date.now() + 40_000
    for (;;) {
      const { data, error } = await admin.from('model_jobs')
        .select('result,created_at,output_text,api_usage_log(model,request_id,input_tokens,output_tokens,duration_ms)')
        .eq('job_key', job).single()
      if (error || !data) throw new Error('Model receipt unavailable')
      if (data.result === 'complete') {
        const row = Array.isArray(data.api_usage_log) ? data.api_usage_log[0] : data.api_usage_log
        return decode(data.output_text, { model: row.model, requestId: row.request_id,
          inputTokens: row.input_tokens, outputTokens: row.output_tokens, modelCallMs: row.duration_ms })
      }
      if (!['unknown', 'prepared'].includes(data.result) || Date.now() - Date.parse(data.created_at) > 50_000)
        throw new Error('Model job requires review before another attempt')
      if (Date.now() >= until) throw Object.assign(new Error('Generation is still in progress'), { status: 409 })
      signal?.throwIfAborted()
      await new Promise(resolve => setTimeout(resolve, 600))
    }
  }
  const start = performance.now()
  let requestId: string | null = null
  let model = OPENAI_MODEL
  let inputTokens: number | null = null
  let outputTokens: number | null = null
  let output: string | null = null
  let result = 'uncertain'
  let failure: Error | undefined
  try {
    const response = options.onTextDelta
      ? await (async () => {
          const { data: events, request_id } = await client.responses
            .create({ ...payload, stream: true }, { signal, maxRetries: 0 }).withResponse()
          requestId = request_id
          for await (const event of events) {
            if (event.type === 'response.output_text.delta') options.onTextDelta?.(event.delta)
            if (event.type === 'response.completed' || event.type === 'response.incomplete' || event.type === 'response.failed')
              return event.response
          }
          throw new Error('Model response stream ended early')
        })()
      : await client.responses.create(payload, { signal, maxRetries: 0 })
    if ('_request_id' in response && typeof response._request_id === 'string') requestId = response._request_id
    model = response.model ?? OPENAI_MODEL
    inputTokens = response.usage?.input_tokens ?? null
    outputTokens = response.usage?.output_tokens ?? null
    output = response.output_text || response.output.flatMap(item =>
      item.type === 'message' ? item.content.flatMap(part => part.type === 'output_text' ? [part.text] : []) : [],
    ).join('')
    result = response.status === 'completed' && output ? 'complete' : 'incomplete'
  } catch (err) {
    const status = err instanceof OpenAI.APIError ? err.status : undefined
    requestId = err instanceof OpenAI.APIError ? err.requestID ?? null : null
    if (status && [400,401,403,404,422,429].includes(status)) result = 'rejected'
    if (status === 429) result = 'rate_limited'
    failure = Object.assign(new Error('Model request failed'), { status, request_id: requestId })
  }
  const modelCallMs = Math.round(performance.now()-start)
  const finish = () => admin.rpc('model_finish', {
    p_job: job, p_lease: lease, p_result: result, p_text: output, p_request: requestId, p_model: model,
    p_input: inputTokens, p_output: outputTokens, p_ms: modelCallMs,
    p_cost: inputTokens === null || outputTokens === null ? null : calculateCost(model,inputTokens,outputTokens),
  })
  // Retry only the idempotent receipt write. Never call the model to recover a save failure.
  let saved = await finish()
  if (saved.error) saved = await finish()
  if (saved.error) throw new Error('Model receipt pending reconciliation')
  if (!oneUseJob) await notifyBudget(saved.data).catch(() => console.error('Model budget notification failed'))
  if (failure) throw failure
  if (result !== 'complete' || !output) throw new Error('Model returned an incomplete response')
  return decode(output, { model, requestId, inputTokens, outputTokens, modelCallMs })
}
