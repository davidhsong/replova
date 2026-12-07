import 'server-only'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { getSupabaseAdmin } from './supabase'
import { formatDemoSlot, validateDemoMeetingUrl } from './demoBooking'
import { demoCalendarConfigured, syncDemoCalendar } from './demoCalendar'
import { acceptedByMailer, replovaMailer } from './replovaMailer'
import { isUuid } from './playbook'

export const demoManageCookie = 'replova-demo-manage'
export const demoReceiptCookie = 'replova-demo-receipt'

export type ManagedBooking = {
  id: string
  name: string
  email: string
  company: string
  starts_at: string
  status: 'pending' | 'confirmed' | 'cancelled'
  revision: number
  action: 'create' | 'reschedule' | 'cancel' | null
  target_start: string | null
  notice: 'pending' | 'sending' | 'accepted' | 'failed' | 'unconfirmed'
}

export function managementToken(id: string) {
  const secret = process.env.DEMO_BOOKING_TOKEN_SECRET
  if (!secret || secret.length < 32) return null
  return id + '.' + createHmac('sha256', secret).update('replova-demo-booking:' + id).digest('base64url')
}

export function bookingFromCapability(token: unknown) {
  if (typeof token !== 'string' || !/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/i.test(token)) return null
  const [id] = token.split('.')
  if (!isUuid(id)) return null
  const expected = managementToken(id)
  return expected && timingSafeEqual(Buffer.from(expected), Buffer.from(token)) ? id : null
}

export function managedDemoConfigured() {
  return !!managementToken('configuration') && demoCalendarConfigured() && !!replovaMailer()
}

export async function managedBooking(id: string) {
  const { data, error } = await getSupabaseAdmin().from('demo_managed_bookings').select('*')
    .eq('id', id).maybeSingle<ManagedBooking>()
  if (error) throw error
  return data
}

export function publicBooking(booking: ManagedBooking) {
  return {
    start: Date.parse(booking.starts_at), status: booking.status, revision: booking.revision,
    pending: booking.action, delivery: booking.notice,
  }
}

type BookingResult = { booking: ManagedBooking | null; outcome: 'ready' | 'busy' | 'conflict' | 'calendar-error' }

export async function processManagedBooking(id: string, origin: string): Promise<BookingResult> {
  const before = await managedBooking(id)
  if (!before) return { booking: null, outcome: 'conflict' }
  if (!before.action && (before.notice === 'accepted' || before.notice === 'unconfirmed'))
    return { booking: before, outcome: 'ready' }
  const admin = getSupabaseAdmin()
  const bookings = admin.from('demo_managed_bookings')
  const lease = randomUUID()
  const claim = await admin.rpc('demo_claim_booking', { p_id: id, p_lease: lease, p_revision: before.revision })
    .maybeSingle<ManagedBooking>()
  if (claim.error) throw claim.error
  if (!claim.data) return { booking: await managedBooking(id), outcome: 'busy' }
  let booking = claim.data
  if (booking.action) {
    let outcome: 'complete' | 'conflict'
    try {
      outcome = await syncDemoCalendar({ ...booking, action: booking.action })
    } catch {
      const released = await bookings.update({ lease_id: null, lease_until: null }).eq('id', id).eq('lease_id', lease)
      if (released.error) throw released.error
      return { booking: await managedBooking(id), outcome: 'calendar-error' }
    }
    const finished = await admin.rpc('demo_finish_calendar', { p_id: id, p_lease: lease, p_slot_taken: outcome === 'conflict' })
    if (finished.error) throw finished.error
    if (finished.data !== 'ready')
      return { booking: await managedBooking(id), outcome: finished.data === 'conflict' ? 'conflict' : 'busy' }
    const updated = await managedBooking(id)
    if (!updated) throw new Error('Booking disappeared after calendar confirmation')
    booking = updated
  }

  const token = managementToken(id)
  const mailer = replovaMailer()
  let notice: 'accepted' | 'failed' | 'unconfirmed' = 'unconfirmed'
  // A process interrupted during SMTP could already have sent the message. A
  // repeat action may reconcile the calendar, but it cannot send a duplicate.
  if (booking.notice !== 'sending' && mailer && token) {
    const marked = await bookings.update({ notice: 'sending' }).eq('id', id).eq('lease_id', lease).select('id').maybeSingle()
    if (marked.error) throw marked.error
    if (!marked.data) return { booking: await managedBooking(id), outcome: 'busy' }
    notice = await sendBookingNotice(booking, origin, token, mailer)
  } else if (booking.notice !== 'sending') {
    notice = 'failed'
  }
  const persisted = await bookings.update({ notice, lease_id: null, lease_until: null })
    .eq('id', id).eq('lease_id', lease).select('*').maybeSingle<ManagedBooking>()
  if (persisted.error) throw persisted.error
  if (!persisted.data) return { booking: await managedBooking(id), outcome: 'busy' }
  return { booking: persisted.data, outcome: 'ready' }
}

async function sendBookingNotice(
  booking: ManagedBooking,
  origin: string,
  token: string,
  mailer: NonNullable<ReturnType<typeof replovaMailer>>,
): Promise<'accepted' | 'failed' | 'unconfirmed'> {
  const cancelled = booking.status === 'cancelled'
  const heading = cancelled ? 'Demo cancelled' : booking.revision === 1 ? 'Demo confirmed' : 'Demo rescheduled'
  const slot = formatDemoSlot(new Date(booking.starts_at))
  const meeting = validateDemoMeetingUrl(process.env.DEMO_MEETING_URL?.trim())
  const manageLink = origin + '/demo/manage#booking=' + token
  try {
    const delivery = await mailer.transport.sendMail({
      from: { name: 'Replova', address: mailer.from },
      to: { name: booking.name, address: booking.email },
      replyTo: mailer.from,
      messageId: '<demo-' + booking.id + '-' + booking.revision + '@replova.app>',
      subject: 'Replova ' + heading.toLowerCase() + ' · ' + slot,
      text: [
        heading,
        cancelled ? 'Your Replova demo at ' + slot + ' was cancelled.' : 'Your 45-minute Replova demo is scheduled for ' + slot + '.',
        !cancelled && meeting ? 'Join the call: ' + meeting : '',
        cancelled ? 'View the cancellation: ' + manageLink : 'Reschedule or cancel: ' + manageLink,
      ].filter(Boolean).join('\n\n'),
    })
    return acceptedByMailer(delivery.accepted, booking.email) ? 'accepted' : 'failed'
  } catch (error) {
    const failure = error as { code?: string; command?: string }
    return ['CONN', 'EHLO', 'HELO', 'STARTTLS', 'AUTH', 'MAIL FROM', 'RCPT TO'].includes(failure.command ?? '') ||
      failure.code === 'EAUTH' ? 'failed' : 'unconfirmed'
  }
}
