type Props = {
  children: string | null | undefined
  display?: boolean
  /** The closing phrase of an editorially split title. */
  accent?: string
}

const productNames = /\b(?:Replova (?:AI|Dot|Tap)|Google Business Profile)\b/g

function keepNamesTogether(text: string) {
  const parts = []
  let start = 0
  for (const match of text.matchAll(productNames)) {
    parts.push(text.slice(start, match.index), <span className="heading-name" key={match.index}>{match[0]}</span>)
    start = match.index + match[0].length
  }
  return start ? [...parts, text.slice(start)] : text
}

export function HeadingText({ children, accent, display = false }: Props) {
  if (!children) return null
  if (!display) return <span className="heading-plain">{[children, accent].filter(Boolean).join(' ').trim().replace(/\.+$/, '')}</span>
  let lead = children.trim()
  if (accent === undefined) {
    lead = lead.replace(/\.+$/, '')
    const words: string[] = lead.match(/\bReplova (?:AI|Dot|Tap)\b|\bGoogle Business Profile\b|\S+/g) ?? []
    if (words.length <= 1) {
      if (!lead.includes(' ')) return <span className="heading-plain">{lead}</span>
      const boundary = lead.lastIndexOf(' ')
      return <span className="heading-text heading-name">{lead.slice(0, boundary)}{' '}<span className="heading-accent">{lead.slice(boundary + 1)}</span></span>
    }

    const separator = words.indexOf('·')
    let split = separator > 0 ? separator : Math.ceil(words.length / 2)
    while (split > 1 && /^(a|an|the|and|or|of|for|to|at|in|from|with|by|your|their|our)$/i.test(words[split - 1])) {
      split--
    }
    lead = words.slice(0, split).join(' ')
    accent = words.slice(split).join(' ')
  }
  const ending = accent.trim().replace(/\.+$/, '')
  const words = `${lead} ${ending}`.split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word))
  return <span className={words.length >= 6 ? 'heading-text heading-long' : 'heading-text'}>
    {keepNamesTogether(lead)}{' '}<span className="heading-accent">{keepNamesTogether(ending)}</span>
  </span>
}
