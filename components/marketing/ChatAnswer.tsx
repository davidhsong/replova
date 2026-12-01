import { memo } from 'react'
import styles from './DemoChat.module.css'

function inline(text: string) {
  const tokens = /\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\(([^\s)]+)\)/g
  const result: React.ReactNode[] = []
  let end = 0
  for (const match of text.matchAll(tokens)) {
    const index = match.index
    result.push(text.slice(end, index))
    const href = match[3]
    if (match[1]) result.push(<strong key={index}>{match[1]}</strong>)
    else if (href && /^(?:https?:\/\/[^\s\\]+|\/(?![\/\\])[^\s\\]*)$/i.test(href))
      result.push(<a key={index} href={href}>{match[2]}</a>)
    else result.push(match[2])
    end = index + match[0].length
  }
  result.push(text.slice(end))
  return result
}

type Item = { text: string; children: Item[] }
type Block = { type: 'text' | 'heading'; text: string } | { type: 'list'; items: Item[] }

function renderList(items: Item[]) {
  return <ul>{items.map((item, index) => <li key={index}>{inline(item.text)}
    {item.children.length > 0 && renderList(item.children)}
  </li>)}</ul>
}

export const ChatAnswer = memo(function ChatAnswer({ answer, streaming, legacy }: {
  answer: string; streaming?: boolean; legacy?: boolean
}) {
  const blocks: Block[] = []
  let levels: { indent: number; items: Item[] }[] = []
  for (const raw of answer.split(/\r?\n/)) {
    const text = raw.trim()
    const bullet = /^(\s*)[-*+]\s+(\S.*)$/.exec(raw)
    if (streaming && /^(?:[-+*]|\*\*[^*]*(?:\*)?)$/.test(text)) continue
    if (bullet || (legacy && text)) {
      const indent = bullet?.[1].replace(/\t/g, '  ').length ?? 0
      if (!levels.length) {
        const items: Item[] = []
        blocks.push({ type: 'list', items })
        levels = [{ indent, items }]
      } else {
        while (levels.length > 1 && levels.at(-1)!.indent > indent) levels.pop()
        const previous = levels.at(-1)!
        const parent = previous.items.at(-1)
        if (indent > previous.indent && parent) levels.push({ indent, items: parent.children })
      }
      levels.at(-1)!.items.push({ text: bullet?.[2] ?? text, children: [] })
    } else {
      levels = []
      if (text) blocks.push({ type: /^\*\*[^*]+\*\*$/.test(text) ? 'heading' : 'text', text })
    }
  }
  if (!blocks.length) return null
  return <div className={styles.answer}>{blocks.map((block, index) => block.type === 'list'
    ? <div key={index}>{renderList(block.items)}</div>
    : block.type === 'heading' ? <h4 key={index}>{inline(block.text)}</h4>
    : <p key={index}>{inline(block.text)}</p>)}</div>
})
