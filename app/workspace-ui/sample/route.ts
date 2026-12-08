import { dashboardDocument } from '@/lib/dashboardDocument'

export const dynamic = 'force-static'

const clock = Date.parse('2026-11-19T21:00:00Z')
const day = 86_400_000
const loc = 'Central location'
const locationId = 'sample-location'

const examples = [
  {
    id: 'sample-01', title: 'Commitments missed without notice', sev: 'Urgent', stage: 'plan',
    topic: 'Communication',
    comments: [
      'I rearranged my day around the time you confirmed. When I arrived, nothing was ready, and nobody had told me.',
      'I was promised an update by noon. I had to call twice and still could not get a clear answer.',
      'This is the second time the agreed time was missed. I will look elsewhere next time.',
    ],
    draft: 'Assign one person to check upcoming commitments and notify affected customers before a deadline slips. Record each update in the handoff log.',
  },
  {
    id: 'sample-02', title: 'No one owns unresolved requests', sev: 'High', stage: 'inspect',
    topic: 'Follow-through',
    comments: [
      'I was sent to three people and had to explain the same problem each time. I still do not know who is handling it.',
      'I followed up twice in a week. Each person told me someone else was looking at it, but nobody got back to me.',
    ],
    draft: '',
  },
  {
    id: 'sample-03', title: 'Unexpected charges at the end', sev: 'High', stage: 'monitor',
    topic: 'Price clarity',
    comments: [
      'The final amount was higher than what we agreed to, and nobody explained the difference before asking me to pay.',
    ],
    draft: '',
  },
]

const feedback = examples.flatMap((example, index) => example.comments.map((body, entry) => ({
  id: `${example.id}-${entry + 1}`, loc, locationId, device: 'sample-device',
  rating: entry % 2 + 1, body, at: clock - (index + entry + 1) * day,
  originalIssues: [example.id], issues: [example.id], tags: [example.topic], flag: false,
})))

const issues = examples.map((example, index) => ({
  id: example.id, loc, locationId, title: example.title, sev: example.sev, stage: example.stage,
  cat: example.topic, summary: example.comments[0], cause: 'No contributing factor confirmed.',
  draft: example.draft, due: 'Awaiting owner review', owner: 'Location lead', kind: 'staff',
  icon: 'layers-3', tone: 'blue', created: clock - (index + 4) * day, updated: clock - index * day,
  log: [{ at: clock - index * day, who: 'Replova', msg: 'Linked anonymous reports for owner review.' }],
  followups: [], trail: [],
  sources: index === 0 ? [{
    key: 'sample-handoff', app: 'Slack', title: 'Handoff reminder', origin: 'Operations handoff',
    at: clock - day, body: 'Several commitments rolled over without a named owner for customer updates.',
    available: true, fresh: 'Sample excerpt',
  }] : [],
}))

export async function GET() {
  const html = await dashboardDocument({
    preview: true, route: 'Overview', openChat: false, theme: 'dark',
    location: 'All locations', locations: [{ id: locationId, name: loc }],
    checkout: false, portal: false, plans: [], workspaces: [], unassigned: [],
    state: {
      name: 'Sample workspace', locs: [loc], clock, issues,
      profile: { name: 'Workspace owner', logos: [] },
      team: [['Workspace owner', 'Owner'], ['Location lead', 'Team member']],
      settings: {
        timezone: 'America/Los_Angeles', level: 'Review only', limit: 0,
        rules: { message: true, task: true, reminder: true, quote: true, booking: true, schedule: true, policy: true },
      },
      devices: [{ id: 'sample-device', loc, locationId, name: 'Customer feedback', type: 'Placard', area: 'Exit', state: 'Active', created: clock - 25 * day }],
      feedback, notices: [], chat: [], chatViews: [], memberIds: [], costRecords: {},
      cons: {
        Slack: { status: 'Connected', sources: [loc + ' · Operations handoff'], sync: clock - day },
      },
      commerce: { status: 'active', orders: [], basket: {}, available: {} },
    },
  })
  return new Response(html
    .replace('<html ', '<html data-sample-stage="waiting" ')
    .replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; form-action 'none'">`)
    .replace('</head>', '<link rel="stylesheet" href="/v5/dashboard-sample.css"></head>')
    .replace('</body>', '<script src="/v5/dashboard-sample.js"></script></body>'), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
