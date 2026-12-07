export function calendarTimezone(value: string) {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone
  } catch {
    return null
  }
}

export function calendarInstant(value: string, zone: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || !calendarTimezone(zone)) return null
  const wanted = Date.parse(value + ':00Z')
  if (!Number.isFinite(wanted) || new Date(wanted).toISOString().slice(0, 16) !== value) return null
  const display = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
  const local = (ms: number) => display.format(ms).replace(' ', 'T')
  // Sampling both sides of the date finds both offsets on daylight-saving transitions.
  const matches = new Set<number>()
  for (const probe of [wanted - 86400000, wanted, wanted + 86400000]) {
    const offset = Date.parse(local(probe) + ':00Z') - probe
    const instant = wanted - offset
    if (local(instant) === value) matches.add(instant)
  }
  return matches.size === 1 ? new Date([...matches][0]).toISOString() : null
}

export function calendarEventLink(value: unknown) {
  const url = typeof value === 'string' && URL.parse(value)
  return url && ['https://calendar.google.com','https://www.google.com'].includes(url.origin) && !url.username && !url.password &&
    /^\/calendar\/(?:u\/\d+\/)?event$/.test(url.pathname) && url.searchParams.has('eid') ? url.href : null
}

export const calendarEventId = (issue: string) => 'replova' + issue.replaceAll('-', '').toLowerCase()
