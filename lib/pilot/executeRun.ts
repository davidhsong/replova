import { randomUUID } from 'node:crypto'
import {
  type ProviderAdapter,
  IntegrationNeeded,
  IncompleteResearch,
  outbound,
  validateReceipt,
  type Receipt,
} from './providers'
import {
  localDay,
  nextOperation,
  rankedQuotes,
  type Action,
  type Book,
  type RunState,
} from './workflow'

function applyReceipt(b: Book, a: Action, r: Receipt): RunState {
  const s = { ...b.state, pending: undefined }
  if (r.changed)
    return {
      ...s,
      issue: 'Provider terms changed. Review new written quotes and authorize again.',
      authorized: false,
      quotesComplete: false,
      quotes: [],
      change: undefined,
    }
  // A committed booking or cancellation must survive later settings edits or a pause.
  if (r.appointment) {
    const q = r.appointment.quote,
      expected = a.quote!
    const mismatch =
      q.totalCents !== expected.totalCents ||
      q.scope !== expected.scope ||
      q.terms !== expected.terms ||
      !q.allIn ||
      q.provider !== a.provider ||
      (a.op === 'book' && r.appointment.date !== expected.date) ||
      r.appointment.date < s.limits!.from ||
      r.appointment.date > s.limits!.until
    return {
      ...s,
      appointment: r.appointment,
      change: undefined,
      issue: mismatch
        ? 'Provider confirmation differs from authorized terms. Review the appointment.'
        : undefined,
    }
  }
  if (a.op === 'cancel')
    return {
      ...s,
      appointment: undefined,
      change: undefined,
      authorized: false,
      issue: 'Cancellation confirmed. Review limits before restarting.',
    }
  if (a.version !== s.version) {
    const was = a.constraints,
      current = s.limits
    if (!was || !current || was.scope !== current.scope || was.area !== current.area) return s
    if (a.op !== 'discover' && (was.from !== current.from || was.until !== current.until)) return s
  }
  if (r.providers)
    return {
      ...s,
      providers: r.providers,
      issue: r.providers.length
        ? undefined
        : 'No providers found. Adjust the scope or service area.',
    }
  if (a.op === 'outreach')
    return { ...s, contacted: [...new Set([...(s.contacted ?? []), a.provider!])] }
  if (r.quotes) {
    const next = { ...s, quotes: r.quotes, quotesComplete: r.complete }
    const best = rankedQuotes(next, localDay(b.snapshot.timezone))[0]
    if (r.complete && !best)
      next.issue = 'No eligible written quote. Review the budget, scope and service window.'
    if (best)
      next.comparison =
        s.limits?.preference === 'price'
          ? 'Lowest eligible all-in price within the service window.'
          : 'Earliest eligible visit within the all-in budget.'
    return next
  }
  return s
}
const minute = 60_000
const dispatchLimit = 3
const lookupLimit = 5
const operationWindow = 60 * minute
const backoff = (count: number) => minute * 2 ** Math.min(count - 1, 4)

export async function executeRun(
  initial: Book,
  adapter: ProviderAdapter,
  read: (id: string) => Promise<Book | null>,
  transition: (
    book: Book,
    state: RunState,
    detail: Record<string, unknown>,
    delay?: number | null,
  ) => Promise<boolean>,
  now = Date.now,
) {
  let b = initial
  const pending = b.state.pending
  if (b.state.issue) return
  const next = pending ?? nextOperation(b.state, localDay(b.snapshot.timezone))
  if (!next) {
    await transition(b, b.state, { status: 'Waiting for owner' })
    return
  }
  const retry = b.state.retry
  const previous = pending ?? (retry?.version === b.state.version && retry?.op === next.op &&
    retry?.provider === next.provider && retry?.quote?.id === next.quote?.id ? retry : undefined)
  const a: Action & { dispatches: number; lookups: number; deadline: number } = {
    ...next,
    version: b.state.version!,
    constraints: b.state.limits,
    key: randomUUID(),
    ...previous,
    dispatches: previous?.dispatches ?? (pending ? 1 : 0),
    lookups: previous?.lookups ?? 0,
    deadline: previous?.deadline ?? now() + operationWindow,
  }
  const stop = async (uncertain: boolean, issue: string) => {
    await transition(b, {
      ...b.state, pending: uncertain ? a : undefined, retry: uncertain ? undefined : a, issue,
    }, { status: issue, operation: a.op, key: a.key })
  }
  const unresolved = 'Provider outcome unresolved. Check the provider reference, then resume to check the same action.'
  const failed = 'Provider work stopped. Check the integration and authorized limits, then resume.'
  if (now() < (a.nextAttempt ?? 0)) return
  if (now() >= a.deadline || (pending ? a.lookups >= lookupLimit : a.dispatches >= dispatchLimit)) {
    await stop(Boolean(pending), pending ? unresolved : failed)
    return
  }

  // Reserve the call before contacting even the capabilities or status endpoint.
  if (pending) a.lookups++
  else a.dispatches++
  const delay = backoff(pending ? a.lookups : a.dispatches)
  a.nextAttempt = now() + Math.max(minute, delay)
  if (!await transition(b, { ...b.state, pending: a, retry: undefined },
    pending ? { status: 'Checking existing action', key: a.key, attempt: a.lookups }
      : { status: 'Prepared provider action', request: outbound(b, a), attempt: a.dispatches },
    a.nextAttempt - now())) return
  const claimed = await read(b.id)
  if (!claimed || claimed.revision !== initial.revision + 1 || claimed.state.pending?.key !== a.key) return
  b = claimed
  let submitted = Boolean(pending)
  const schedule = async (uncertain: boolean, status: string, wait: number) => {
    if (now() >= a.deadline || (uncertain ? a.lookups >= lookupLimit : a.dispatches >= dispatchLimit)) {
      await stop(uncertain, uncertain ? unresolved : failed)
      return
    }
    a.nextAttempt = Math.min(a.deadline, now() + wait)
    await transition(b, { ...b.state, pending: uncertain ? a : undefined, retry: uncertain ? undefined : a },
      { status, operation: a.op, key: a.key }, b.state.paused && !uncertain ? null : a.nextAttempt - now())
  }
  try {
    let receipt: Receipt
    if (pending) {
      const result = await adapter.lookup(b, a)
      if (result === 'pending') return await schedule(true, 'Awaiting provider reconciliation', delay)
      if (result === 'absent') {
        if (a.op !== 'discover' && a.op !== 'quotes')
          return await stop(false, 'Provider confirmed no external action. Review the provider record and resume to retry.')
        return await schedule(false, 'Confirmed no external action', delay)
      }
      receipt = result
    } else {
      await adapter.check(a.op, b)
      const current = await read(b.id)
      if (!current || current.state.pending?.key !== a.key) return
      if (current.state.pending.dispatches !== a.dispatches || current.state.pending.lookups !== a.lookups) return
      b = current
      if (b.state.paused || !b.state.authorized || b.state.version !== a.version ||
        (a.op === 'book' && rankedQuotes(b.state, localDay(b.snapshot.timezone))[0]?.id !== a.quote?.id)) {
        await transition(b, { ...b.state, pending: undefined }, { status: 'Authorization changed before dispatch' }, b.state.paused ? null : 0)
        return
      }
      submitted = true
      receipt = await adapter.execute(b, a)
    }
    validateReceipt(a, receipt)
    const current = await read(b.id)
    if (!current || current.state.pending?.key !== a.key) return
    b = current
    const state = applyReceipt(b, a, receipt)
    let due: number | null = state.paused || state.issue || state.appointment || !state.authorized ? null : 0
    if (a.op === 'quotes' && !receipt.complete) {
      // A fresh poll needs a fresh gateway key, but shares the original polling budget.
      state.retry = { ...a, key: randomUUID(), nextAttempt: now() + 5 * minute }
      if (due !== null) due = 5 * minute
    }
    await transition(b, state, { status: 'Provider result recorded', operation: a.op, key: a.key, receipt }, due)
  } catch (error) {
    if (!pending && (error instanceof IncompleteResearch || error instanceof IntegrationNeeded))
      return await stop(false, error.message)
    const uncertain = submitted && (pending || (a.op !== 'discover' && a.op !== 'quotes'))
    if (!uncertain && error instanceof Error && 'status' in error && typeof error.status === 'number' &&
      error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status))
      return await stop(false, failed)
    await schedule(Boolean(uncertain), uncertain ? 'Outcome uncertain. Checking existing action before retry.' : 'Provider read failed. Retry scheduled.', delay)
  }
}
