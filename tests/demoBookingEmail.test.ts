import assert from 'node:assert/strict'
import test from 'node:test'
import { buildDemoBookingEmail } from '../lib/demoBookingEmail'

const booking = {
  name: 'Taylor Rivera',
  company: 'Rivera & Co.',
  origin: 'https://www.replova.app',
  manageLink: 'https://www.replova.app/demo/manage#booking=sample',
  meeting: 'https://meet.google.com/abc-defg-hij',
}

test('confirmation has personalized HTML, nested Pacific time details, and a plain-text alternative', () => {
  const email = buildDemoBookingEmail({ ...booking, start: new Date('2026-12-10T16:15:00Z'), state: 'confirmed' })

  assert.match(email.subject, /Thursday, December 10, 2026 at 8:15 AM PST/)
  assert.match(email.html, /Hi Taylor,/)
  assert.match(email.html, /Rivera &amp; Co\./)
  assert.match(email.html, /<li><strong>Location<\/strong>/)
  assert.match(email.html, /href="[^"]+#booking=sample"[^>]+>Reschedule or cancel<\/a>/)
  assert.match(email.html, /href="https:\/\/meet\.google\.com\/abc-defg-hij"/)
  assert.match(email.text, /- Date\n  - Day: Thursday\n  - Calendar date: December 10, 2026/)
  assert.match(email.text, /- Time\n  - Start and end: 8:15 AM – 9:00 AM\n  - Time zone: Pacific Time \(PST\)\n  - Duration: 45 minutes/)
  assert.ok(email.text.includes(booking.manageLink))
})

test('updated notices preserve daylight time and cancellations omit the old meeting link', () => {
  const start = new Date('2027-07-15T18:45:00Z')
  const rescheduled = buildDemoBookingEmail({ ...booking, start, state: 'rescheduled' })
  assert.match(rescheduled.subject, /demo rescheduled.*PDT/)
  assert.match(rescheduled.text, /11:45 AM – 12:30 PM/)
  assert.match(rescheduled.html, /Pacific Time \(PDT\)/)

  const cancelled = buildDemoBookingEmail({ ...booking, start, state: 'cancelled', name: '<b>Taylor</b>' })
  assert.match(cancelled.html, /Hi &lt;b&gt;Taylor&lt;\/b&gt;,/)
  assert.match(cancelled.html, /View cancellation<\/a>/)
  assert.doesNotMatch(cancelled.html, /Join on Google Meet|meet\.google\.com/)
  assert.doesNotMatch(cancelled.text, /meet\.google\.com/)
})

test('a booking can be confirmed in the time zone chosen by the attendee', () => {
  const email=buildDemoBookingEmail({
    ...booking,start:new Date('2026-12-10T16:15:00Z'),state:'confirmed',timeZone:'America/New_York',
  })
  assert.match(email.subject,/11:15 AM EST/)
  assert.match(email.text,/11:15 AM – 12:00 PM/)
  assert.match(email.html,/America\/New York \(EST\)/)
})
