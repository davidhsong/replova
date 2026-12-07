import { type NextRequest, NextResponse } from 'next/server'
import { resolveBrowserAuthOrigin } from '@/lib/authRedirect'
import { validateDemoSlot } from '@/lib/demoBooking'
import { demoCalendarConfigured } from '@/lib/demoCalendar'
import {
  bookingFromCapability, demoManageCookie, managedBooking, processManagedBooking, publicBooking,
} from '@/lib/managedDemoBooking'
import { getSupabaseAdmin } from '@/lib/supabase'

const reply = (body: object, status = 200) => NextResponse.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
})
const invalid = () => reply({ error: 'Open the manage link from your booking email.' }, 401)

export async function GET(request: NextRequest) {
  const id = bookingFromCapability(request.cookies.get(demoManageCookie)?.value)
  if (!id) return invalid()
  try {
    const booking = await managedBooking(id)
    return booking ? reply({ booking: publicBooking(booking) }) : invalid()
  } catch {
    return reply({ error: 'The booking could not be loaded.' }, 503)
  }
}

export async function POST(request: NextRequest) {
  const origin = resolveBrowserAuthOrigin(request)
  if (!origin) return reply({ error: 'Invalid request origin.' }, 403)
  if (Number(request.headers.get('content-length')) > 4096 ||
      !request.headers.get('content-type')?.startsWith('application/json')) return reply({ error: 'Invalid request.' }, 400)
  const body = await request.json().catch(() => null)
  if (!body) return reply({ error: 'Invalid request.' }, 400)

  try {
    if (body.action === 'open') {
      const id = bookingFromCapability(body.token)
      if (!id || !await managedBooking(id)) return invalid()
      const response = reply({ opened: true })
      response.cookies.set(demoManageCookie, body.token, {
        httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'lax', maxAge: 86400, path: '/',
      })
      return response
    }
    const id = bookingFromCapability(request.cookies.get(demoManageCookie)?.value)
    if (!id) return invalid()
    if (body.action === 'reschedule' || body.action === 'cancel') {
      if (!demoCalendarConfigured()) return reply({ error: 'The booking calendar is temporarily unavailable.' }, 503)
      if (!Number.isSafeInteger(body.revision) || body.revision < 1 || body.revision > 1000000)
        return reply({ error: 'Refresh to review the latest booking.' }, 409)
      let start: string | null = null
      if (body.action === 'reschedule') {
        try {
          start = validateDemoSlot(String(body.date ?? ''), String(body.time ?? '')).start.toISOString()
        } catch {
          return reply({ error: 'That time is no longer available. Choose another time.' }, 409)
        }
      }
      const begun = await getSupabaseAdmin().rpc('demo_begin_change', {
        p_id: id, p_revision: body.revision, p_action: body.action, p_start: start,
      })
      if (begun.error) throw begun.error
      if (begun.data === 'missing') return invalid()
      if (begun.data === 'existing') {
        const existing = await managedBooking(id)
        return existing ? reply({ booking: publicBooking(existing) }) : invalid()
      }
      if (begun.data === 'busy') return reply({ error: 'An earlier booking change is still in progress.' }, 409)
      if (begun.data !== 'ready')
        return reply({ error: 'That slot was taken or the booking has changed. Review the current booking.' }, 409)
    } else if (body.action !== 'resume') {
      return reply({ error: 'Invalid booking action.' }, 400)
    }

    const result = await processManagedBooking(id, origin)
    const booking = result.booking && publicBooking(result.booking)
    if (result.outcome === 'conflict')
      return reply({ error: 'That slot was taken. The previous booking stayed in place.', booking }, 409)
    if (!booking) return invalid()
    if (result.outcome !== 'ready')
      return reply({ error: 'The calendar has not confirmed this change yet. Check the same booking again.', booking }, 503)
    return reply({ booking })
  } catch {
    return reply({ error: 'The booking could not be checked. Retry the same action.' }, 503)
  }
}
