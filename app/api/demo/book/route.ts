import { getSupabaseAdmin } from '@/lib/supabase'
import { NextRequest, NextResponse } from 'next/server'
import { demoAvailability, demoDisplayTimeZone, DEMO_DURATION_MINUTES, validateDemoSlot } from '@/lib/demoBooking'
import { isUuid } from '@/lib/playbook'
import { resolveBrowserAuthOrigin } from '@/lib/authRedirect'
import {
  demoManageCookie, demoReceiptCookie, managedDemoConfigured, managementToken, processManagedBooking, publicBooking,
} from '@/lib/managedDemoBooking'

export const runtime = 'nodejs'

const attempts = new Map<string, number[]>()
const reply = (body: object, status = 200) => NextResponse.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
})
const text = (value: unknown, maximum: number) => typeof value === 'string' ? value.trim().slice(0, maximum) : ''

export async function GET() {
  const now = new Date()
  const { data, error } = await getSupabaseAdmin().from('demo_reservations').select('starts_at')
    .gte('starts_at', new Date(now.getTime() - DEMO_DURATION_MINUTES * 60000).toISOString())
    .lte('starts_at', new Date(now.getTime() + 46 * 86400000).toISOString())
  if (error) return reply({ error: 'Availability could not be loaded.' }, 503)
  const reserved = data.map(row => Date.parse(row.starts_at))
  return reply({
    slots: demoAvailability(now, new Set(reserved))
      .filter(slot => reserved.every(start => Math.abs(start - slot.start) >= DEMO_DURATION_MINUTES * 60000)),
  })
}

export async function POST(request: NextRequest) {
  const origin = resolveBrowserAuthOrigin(request)
  if (!origin) return reply({ error: 'Invalid request origin.' }, 403)
  if (Number(request.headers.get('content-length')) > 8192 ||
      !request.headers.get('content-type')?.startsWith('application/json'))
    return reply({ error: 'Invalid booking request.' }, 400)
  const body = await request.json().catch(() => null)
  if (!body || text(body.website, 200)) return reply({ error: 'Invalid booking request.' }, 400)

  const name = text(body.name, 100)
  const email = text(body.email, 254).toLowerCase()
  const company = text(body.company, 120)
  const requestId = text(body.requestId, 36)
  if (!name || !company || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !isUuid(requestId))
    return reply({ error: 'Enter your name, business, and a valid email address.' }, 400)

  let start: Date
  try {
    start = validateDemoSlot(text(body.date, 10), text(body.time, 10)).start
  } catch {
    return reply({ error: 'That time is no longer available. Choose another time.' }, 409)
  }
  if (!managedDemoConfigured()) return reply({ error: 'Calendar delivery is temporarily unavailable. Please try again later.' }, 503)

  const now = Date.now()
  const cutoff = now - 3600000
  for (const [key, timestamps] of attempts) {
    if (timestamps.at(-1)! <= cutoff) attempts.delete(key)
  }
  const limitKey = (request.headers.get('x-forwarded-for')?.split(',')[0] ?? '') + ':' + email
  const recent = (attempts.get(limitKey) ?? []).filter(time => time > cutoff)
  if (recent.length >= 6) return reply({ error: 'Too many booking attempts. Please try again later.' }, 429)
  attempts.set(limitKey, [...recent, now])

  try {
    const claim = await getSupabaseAdmin().rpc('demo_create_booking', {
      p_id: requestId, p_start: start.toISOString(), p_name: name, p_email: email, p_company: company,
    })
    if (claim.error) throw claim.error
    if (!['ready', 'existing'].includes(claim.data)) return reply({ error: 'That time was taken. Choose another time.' }, 409)
    const result = await processManagedBooking(requestId, origin, demoDisplayTimeZone(body.timeZone))
    if (result.outcome === 'conflict') return reply({ error: 'That time was taken. Choose another time.' }, 409)
    if (result.outcome === 'calendar-error')
      return reply({ error: 'The booking calendar is temporarily unavailable. Your booking is unconfirmed. Try the same selection later.' }, 503)
    if (!result.booking || result.booking.status !== 'confirmed' || result.booking.action)
      return reply({ error: 'The calendar is still confirming your booking. Retry the same selection to check it.' }, 503)
    const response = reply({ success: true, booking: publicBooking(result.booking) })
    const options = { httpOnly: true, sameSite: 'lax' as const, secure: origin.startsWith('https:'), maxAge: 86400, path: '/' }
    response.cookies.set(demoReceiptCookie, requestId, options)
    const capability = managementToken(requestId)
    if (capability) response.cookies.set(demoManageCookie, capability, options)
    return response
  } catch {
    return reply({ error: 'Booking status is unconfirmed. Please retry the same selection.' }, 503)
  }
}
