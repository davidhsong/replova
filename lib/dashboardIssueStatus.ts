export type DashboardIssueGroup = 'attention' | 'progress' | 'resolved'

export function issueStage(stage: string, activity: { action?: string }[]) {
  return stage === 'inspect' && activity.at(-1)?.action === 'reject' ? 'rejected' : stage
}

export function playbookIssueStage(category: unknown, verification: unknown, state: { resolved?: unknown; appointment?: unknown }) {
  return (category ? verification : state.resolved) ? 'verified' : state.appointment && !category ? 'booking' : 'inspect'
}

export function dashboardIssueGroup(stage: string): DashboardIssueGroup {
  if (stage === 'verified') return 'resolved'
  return ['plan', 'discover', 'draft', 'quotes', 'failed', 'blocked', 'rejected'].includes(stage) ? 'attention' : 'progress'
}

export function issueCountQuestion(question: string) {
  const query = question.toLowerCase().trim().replace(/[?.!]+$/, '').replace(/\s+/g, ' ')
  const match = /^(?:(?:please )?(?:tell me )?)how many (?:(active|open|pending|unresolved|resolved|completed|closed) )?(?:issues(?: investigations)?|issue investigations|investigations)(?: (?:are|do (?:we|i) have|we have|there are))?(?: (?:currently )?(in progress|being worked on|ongoing|in process|resolved|closed|completed|open|unresolved|awaiting approval|pending approval|need(?:ing)? (?:my |owner )?(?:approval|attention)))?(?: (?:right now|currently|today))?(?: (?:across|at|for|in) all locations)?$/.exec(query)
    ?? /^what(?: is|'s) (?:the )?(in progress|open|resolved|completed|closed) (?:issue|investigation|issue investigation) count$/.exec(query)
    ?? /^which issues (need (?:my |owner )?(?:approval|attention)|are awaiting approval)(?: (?:across|at|for|in) all locations)?$/.exec(query)
  if (!match) return null
  const status = match[2] ?? match[1]
  const group = !status ? 'all' : /progress|worked on|ongoing|process/.test(status) ? 'progress'
    : /unresolved|active|open/.test(status) ? 'open'
    : /resolved|closed|completed/.test(status) ? 'resolved' : /approval/.test(status) ? 'approval' : 'attention'
  return { group, allLocations: /all locations$/.test(query) } as const
}

export function isIssueSelection(question: string) {
  return /^(?:choose|select|open|show(?: me)?) (?:an|the) issue[?.!]?$/i.test(question.trim())
}
