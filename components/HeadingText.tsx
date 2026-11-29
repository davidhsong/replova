type Props = {
  children: string | null | undefined
  /** The closing phrase of an editorially split title. */
  accent?: string
}

export function HeadingText({ children, accent }: Props) {
  if (!children) return null
  let lead = children.trim()
  if (accent === undefined) {
    // Dynamic names and titles keep their original words and internal punctuation.
    const words = lead.replace(/\.+$/, '').split(/\s+/)
    if (words.length === 1) return <span className="heading-word">{words[0]}</span>

    const separator = words.indexOf('·')
    let split = separator > 0 ? separator : Math.ceil(words.length / 2)
    // Keep connectors and determiners with their phrase (e.g. "Terms / of Service").
    while (split > 1 && /^(a|an|the|and|or|of|for|to|at|in|from|with|by|your|their|our)$/i.test(words[split - 1])) {
      split--
    }
    lead = words.slice(0, split).join(' ')
    accent = words.slice(split).join(' ')
  }
  return <span className="heading-text">{lead}{' '}<span className="heading-accent">{accent.replace(/\.+$/, '')}</span></span>
}
