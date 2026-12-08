import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createDemoCalendarInvite,
  demoDisplayTimeZone,
  demoSlotToUtc,
  formatDemoSlot,
  formatDemoWindow,
  validateDemoSlot,
  validateDemoMeetingUrl,
} from '../lib/demoBooking'

test('demo meeting URL accepts only HTTPS Google Meet links', () => {
  assert.equal(validateDemoMeetingUrl('https://meet.google.com/abc-defg-hij'), 'https://meet.google.com/abc-defg-hij')
  assert.equal(validateDemoMeetingUrl('http://meet.google.com/abc-defg-hij'), undefined)
  assert.equal(validateDemoMeetingUrl('https://evil.meet.google.com/abc-defg-hij'), undefined)
  assert.equal(validateDemoMeetingUrl(undefined), undefined)
})

test('demo slots preserve Los Angeles local time across standard and daylight time', () => {
  assert.equal(demoSlotToUtc('2027-01-15', '7:30am').toISOString(), '2027-01-15T15:30:00.000Z')
  assert.equal(demoSlotToUtc('2027-07-15', '7:30am').toISOString(), '2027-07-15T14:30:00.000Z')
  assert.match(formatDemoSlot(demoSlotToUtc('2027-07-15', '3:15pm')), /Thursday, July 15, 2027 at 3:15 PM PDT/)
})

test('demo slot validation rejects unsupported, past, and distant bookings', () => {
  const now = new Date('2027-01-10T12:00:00.000Z')
  assert.throws(() => validateDemoSlot('2027-01-09', '7:30am', now))
  assert.throws(() => validateDemoSlot('2027-03-10', '7:30am', now))
  assert.throws(() => validateDemoSlot('2027-01-15', '2:00am', now))
  assert.equal(validateDemoSlot('2027-01-15', '7:30am', now).end.toISOString(), '2027-01-15T16:15:00.000Z')
})

test('calendar invite is a confirmed request with one attendee and no owner address leak', () => {
  const start = demoSlotToUtc('2027-01-15', '7:30am')
  const invite = createDemoCalendarInvite({
    uid: 'booking-id@replova.app',
    attendeeName: 'Taylor Rivera',
    attendeeEmail: 'taylor@example.com',
    company: 'Rivera Dental',
    organizerEmail: 'hello@replova.app',
    start,
    end: new Date(start.getTime() + 45 * 60 * 1000),
    meetingUrl: 'https://meet.google.com/abc-defg-hij',
  })

  assert.match(invite, /METHOD:REQUEST\r\n/)
  assert.match(invite, /ORGANIZER;CN=Replova:mailto:hello@replova\.app/)
  assert.match(invite, /ATTENDEE;CN=Taylor Rivera;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:taylor@example\.com/)
  assert.match(invite, /DTSTART:20270115T153000Z/)
  assert.match(invite, /DTEND:20270115T161500Z/)
  assert.match(invite, /STATUS:CONFIRMED/)
  assert.match(invite, /LOCATION:https:\/\/meet\.google\.com\/abc-defg-hij/)
  assert.match(invite, /DESCRIPTION:.*Google Meet: https:\/\/meet\.google\.com\/abc-defg-hij/)
  assert.match(invite, /URL:https:\/\/meet\.google\.com\/abc-defg-hij/)
  assert.doesNotMatch(invite, /davidhsongg/)
})

test('late Pacific evening excludes past, closed, and reserved times in every availability view', async () => {
  const { demoAvailability } = await import('../lib/demoBooking')
  const now = new Date('2026-11-26T03:59:00Z')
  const [first] = demoAvailability(now, new Set())
  assert.equal(first.date, '2026-11-26')
  for (const date of ['2026-11-24', '2026-11-25']) {
    assert.throws(() => validateDemoSlot(date, '7:30am', now))
  }
  assert.ok(Array.from({ length:7 }, (_, day) => '2026-' + (day < 5 ? '11-' + (26 + day) : '12-0' + (day - 4)))
    .every(date => demoAvailability(now, new Set()).some(slot => slot.date === date)))
  assert.ok(validateDemoSlot('2026-11-27', '7:30am', now))
  assert.equal(validateDemoSlot(first.date, first.time, now).start.getTime(), first.start)
  assert.ok(demoAvailability(now, new Set([first.start])).every(slot => slot.start !== first.start))
  assert.ok(demoAvailability(now, new Set([first.start])).some(slot => slot.date !== first.date && slot.time === first.time))
})

test('demo email includes both times in the guest-selected zone, with Pacific as a fallback', () => {
  const start = demoSlotToUtc('2026-12-17', '9:45am')
  const eastern = demoDisplayTimeZone('America/New_York')
  assert.equal(eastern, 'America/New_York')
  assert.match(formatDemoSlot(start, eastern), /Thursday, December 17, 2026 at 12:45 PM EST/)
  const window = formatDemoWindow(start, eastern)
  assert.match(window, /Dec(?:ember)? 17, 2026/)
  assert.match(window, /12:45.*1:30.*EST \(America\/New_York\)/)
  assert.equal(demoDisplayTimeZone('invalid-zone'), 'America/Los_Angeles')
  const pacific = formatDemoWindow(start, demoDisplayTimeZone(undefined))
  assert.match(pacific, /9:45.*10:30.*PST \(America\/Los_Angeles\)/)
})
