import { DEMO_DURATION_MINUTES, DEMO_TIME_ZONE, formatDemoSlot } from './demoBooking'

function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

type DemoBookingEmail = {
  name: string
  company: string
  start: Date
  timeZone?: string
  state: 'confirmed' | 'rescheduled' | 'cancelled'
  origin: string
  manageLink: string
  meeting?: string
}

export function buildDemoBookingEmail({ name, company, start, timeZone = DEMO_TIME_ZONE, state, origin, manageLink, meeting }: DemoBookingEmail) {
  const copy = {
    confirmed: {
      heading: 'Looking forward to',
      accent: 'meeting you.',
      introduction: 'Thanks for making time to meet with us. We’re looking forward to hearing how the team at ' + company + ' handles customer feedback today. We’ll walk through Replova together and leave time for your questions.',
    },
    rescheduled: {
      heading: 'Your new time',
      accent: 'is confirmed.',
      introduction: 'Thanks for finding another time to meet with us. We’re looking forward to hearing how things work at ' + company + ' and showing you how Replova can help with customer feedback. Your updated details are below.',
    },
    cancelled: {
      heading: 'Your demo',
      accent: 'is cancelled.',
      introduction: 'Thanks for letting us know. We’ve cancelled the demo below. If another time works better for the team at ' + company + ', we’d be happy to meet then.',
    },
  }[state]
  const cancelled = state === 'cancelled'
  const end = new Date(start.getTime() + DEMO_DURATION_MINUTES * 60_000)
  const date = new Intl.DateTimeFormat('en-US', { timeZone, month: 'long', day: 'numeric', year: 'numeric' })
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long' })
  const time = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' })
  const zone = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' })
    .formatToParts(start).find(part => part.type === 'timeZoneName')?.value
  const greeting = 'Hi ' + (name.trim().split(/\s+/)[0] || 'there') + ','
  const detailHeading = cancelled ? 'Cancelled demo details' : 'Your demo details'
  const dateDetails = [['Day', weekday.format(start)], ['Calendar date', date.format(start)]]
  const timeDetails = [
    ['Start and end', time.format(start) + ' – ' + time.format(end)],
    ['Time zone', timeZone === DEMO_TIME_ZONE ? 'Pacific Time' + (zone ? ' (' + zone + ')' : '') : timeZone.replaceAll('_',' ') + (zone ? ' (' + zone + ')' : '')],
    ['Duration', DEMO_DURATION_MINUTES + ' minutes'],
  ]
  const manageLabel = cancelled ? 'View cancellation' : 'Reschedule or cancel'
  const meetingLink = cancelled ? undefined : meeting
  const help = 'If you have a question before we meet, just reply to this email.'
  const font = 'Inter, Arial, Helvetica, sans-serif'
  const logo = escapeHtml(new URL('/brand/icon-192.png', origin).href)
  const fontUrl = escapeHtml(new URL('/fonts/inter-variable.woff2', origin).href)
  const headingFontUrl = escapeHtml(new URL('/fonts/newsreader-latin.woff2', origin).href)
  const detailList = (label: string, items: string[][]) => `
    <li style="margin:0 0 10px"><strong>${label}</strong>
      <ul style="margin:3px 0 0;padding-left:20px;color:#505050">
        ${items.map(([key, value]) => `<li>${key}: ${escapeHtml(value)}</li>`).join('')}
      </ul>
    </li>`
  const textDetails = (label: string, items: string[][]) =>
    ['- ' + label, ...items.map(([key, value]) => '  - ' + key + ': ' + value)].join('\n')

  return {
    subject: 'Replova demo ' + state + ' · ' + formatDemoSlot(start,timeZone),
    text: [
      copy.heading + ' ' + copy.accent, greeting, copy.introduction,
      [detailHeading, textDetails('Date', dateDetails), textDetails('Time', timeDetails),
        meetingLink && '- Location: Google Meet'].filter(Boolean).join('\n'),
      meetingLink && 'Join on Google Meet: ' + meetingLink,
      manageLabel + ': ' + manageLink,
      !cancelled && help,
      'The Replova team',
    ].filter(Boolean).join('\n\n'),
    html: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <style>@font-face{font-family:Inter;src:url('${fontUrl}') format('woff2');font-style:normal;font-weight:100 900}@font-face{font-family:Newsreader;src:url('${headingFontUrl}') format('woff2');font-style:normal;font-weight:200 800}</style>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f4">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f4f4">
    <tr><td align="center" style="padding:24px 12px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:584px;background-color:#ffffff;border:1px solid #dedede;border-radius:12px">
        <tr><td style="padding:24px 28px;border-bottom:1px solid #eeeeee;color:#192332;font-family:${font};font-size:19px;font-weight:700">
          <img src="${logo}" alt="" width="32" height="32" style="vertical-align:middle;margin-right:8px;border:0;border-radius:6px">Replova
        </td></tr>
        <tr><td style="padding:28px;color:#141414;font-family:${font};font-size:15px;line-height:1.65">
          <h1 style="margin:0 0 20px;font-family:Newsreader,Georgia,serif;font-size:32px;font-weight:500;line-height:1.1;letter-spacing:-.025em">${copy.heading} <span style="color:#57534e">${copy.accent}</span></h1>
          <p style="margin:0 0 12px">${escapeHtml(greeting)}</p>
          <p style="margin:0 0 22px">${escapeHtml(copy.introduction)}</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f4f4;border-radius:8px">
            <tr><td style="padding:16px 20px;color:#141414;font-family:${font};font-size:14px;line-height:1.6">
              <h2 style="margin:0 0 8px;font-size:16px">${detailHeading}</h2>
              <ul style="margin:0;padding-left:20px">
                ${detailList('Date', dateDetails)}
                ${detailList('Time', timeDetails)}
                ${meetingLink ? '<li><strong>Location</strong> · Google Meet</li>' : ''}
              </ul>
            </td></tr>
          </table>
          ${meetingLink ? `<p style="margin:22px 0 0"><a href="${escapeHtml(meetingLink)}" style="display:inline-block;background-color:#191919;color:#ffffff;border:1px solid #191919;border-radius:999px;padding:10px 16px;font-weight:700;text-decoration:none">Join on Google Meet</a></p>` : ''}
          <p style="margin:12px 0 20px"><a href="${escapeHtml(manageLink)}" style="color:#192332;font-weight:600;text-decoration:underline">${manageLabel}</a></p>
          ${cancelled ? '' : `<p style="margin:0 0 12px">${help}</p>`}
          <p style="margin:0">The Replova team</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
  }
}
