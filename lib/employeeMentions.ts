type Person = { id: string; display_name: string }

const words = (text: string) => Array.from(text.matchAll(/[\p{L}\p{M}\p{N}]+/gu), match => ({
  key: match[0].normalize('NFC').toLowerCase(), start: match.index, end: match.index + match[0].length,
}))

export function employeeMentionFinder(people: Person[]) {
  const names = people.map(person => ({ id: person.id, parts: words(person.display_name).map(word => word.key) }))
    .filter(name => name.parts.length)
  const byFirstName = Map.groupBy(names, name => name.parts[0])

  return (comment: string) => {
    const tokens = words(comment)
    const mentions: { id: string; start: number; end: number }[] = []
    for (let index = 0; index < tokens.length; index++) {
      const token = tokens[index]
      const names = byFirstName.get(token.key)
      if (!names) continue
      const full = names.filter(name => name.parts.length > 1 && name.parts.join(' ') !== 'workspace owner' &&
        name.parts.every((part, offset) => part === tokens[index + offset]?.key))
        .sort((a, b) => b.parts.length - a.parts.length)
      if (full.length) {
        const last = index + full[0].parts.length - 1
        if (full[0].parts.length !== full[1]?.parts.length) {
          mentions.push({ id: full[0].id, start: token.start, end: tokens[last].end })
        }
        index = last
      } else if (names.length === 1 && token.key.length >= 3 && names[0].parts.join(' ') !== 'workspace owner') {
        mentions.push({ id: names[0].id, start: token.start, end: token.end })
      }
    }
    return mentions
  }
}
