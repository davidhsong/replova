import 'server-only'
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { getSupabaseAdmin } from './supabase'
import { DEMO_TIME_ZONE, formatDemoSlot, formatDemoWindow, validateDemoMeetingUrl } from './demoBooking'
import { DemoCalendarError, demoCalendarConfigured, syncDemoCalendar } from './demoCalendar'
import { acceptedByMailer, replovaMailer, smtpFailure } from './replovaMailer'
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
  return !!managementToken('configuration') && demoCalendarConfigured() && !!replovaMailer() &&
    !!validateDemoMeetingUrl(process.env.DEMO_MEETING_URL)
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

export async function processManagedBooking(id: string, origin: string, timeZone = DEMO_TIME_ZONE): Promise<BookingResult> {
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
    } catch (error) {
      const provider = error instanceof DemoCalendarError
        ? { phase: error.phase, status: error.httpStatus, reason: error.reason }
        : {}
      console.warn('Demo calendar operation failed', { action: booking.action, ...provider })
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
    notice = await sendBookingNotice(booking, origin, token, timeZone, mailer)
    // The pending-to-sending transition is claimed under the booking lease.
    // A retry after a guest delivery failure must never send the owner alert again.
    if (booking.revision === 1 && booking.status === 'confirmed' && booking.notice === 'pending') {
      await sendOwnerBookingNotice(booking, timeZone, mailer)
    }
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
  timeZone: string,
  mailer: NonNullable<ReturnType<typeof replovaMailer>>,
): Promise<'accepted' | 'failed' | 'unconfirmed'> {
  const cancelled = booking.status === 'cancelled'
  const heading = cancelled ? 'Demo cancelled' : booking.revision === 1 ? 'Demo confirmed' : 'Demo rescheduled'
  const start = new Date(booking.starts_at)
  const slot = formatDemoSlot(start, timeZone)
  const window = formatDemoWindow(start, timeZone)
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
        cancelled ? 'Your Replova demo at ' + slot + ' was cancelled.' : 'Your Replova demo is scheduled for ' + window + '.',
        !cancelled && meeting ? 'Join the call: ' + meeting : '',
        cancelled ? 'View the cancellation: ' + manageLink : 'Reschedule or cancel: ' + manageLink,
      ].filter(Boolean).join('\n\n'),
    })
    if (acceptedByMailer(delivery.accepted, booking.email)) return 'accepted'
    console.warn('Demo guest email recipient rejected')
    return 'failed'
  } catch (error) {
    const failure = smtpFailure(error)
    console.warn('Demo guest email delivery failed', failure)
    return ['CONN', 'EHLO', 'HELO', 'STARTTLS', 'AUTH', 'MAIL FROM', 'RCPT TO'].includes(failure.command ?? '') ||
      failure.code === 'EAUTH' ? 'failed' : 'unconfirmed'
  }
}

async function sendOwnerBookingNotice(
  booking: ManagedBooking,
  timeZone: string,
  mailer: NonNullable<ReturnType<typeof replovaMailer>>,
) {
  const recipient = process.env.DEMO_OWNER_EMAIL?.trim()
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    console.warn('Demo owner email is not configured')
    return
  }
  const start = new Date(booking.starts_at)
  const meeting = validateDemoMeetingUrl(process.env.DEMO_MEETING_URL)
  try {
    const delivery = await mailer.transport.sendMail({
      from: { name: 'Replova', address: mailer.from },
      to: recipient,
      replyTo: booking.email,
      messageId: '<demo-owner-' + booking.id + '@replova.app>',
      subject: 'New Replova demo request',
      text: [
        'A Replova demo was booked.',
        'Guest: ' + booking.name + ' (' + booking.email + ')',
        'Business: ' + booking.company,
        'Time: ' + formatDemoWindow(start, timeZone),
        timeZone !== DEMO_TIME_ZONE ? 'Pacific time: ' + formatDemoWindow(start, DEMO_TIME_ZONE) : '',
        meeting ? 'Join the call: ' + meeting : '',
      ].filter(Boolean).join('\n\n'),
    })
    if (acceptedByMailer(delivery.accepted, recipient)) console.info('Demo owner email accepted')
    else console.warn('Demo owner email recipient rejected')
  } catch (error) {
    console.warn('Demo owner email delivery failed', smtpFailure(error))
  }
}
