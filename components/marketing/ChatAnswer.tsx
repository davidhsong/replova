import { memo } from 'react'
import styles from './DemoChat.module.css'

export function inline(text: string) {
  const tokens = /\\([\\*\[\]])|\*\*((?:\\.|[^*\n])+)\*\*|\[([^\]\n]+)\]\(([^\s)]+)\)/g
  const result: React.ReactNode[] = []
  let end = 0
  for (const match of text.matchAll(tokens)) {
    const index = match.index
    result.push(text.slice(end, index))
    const href = match[4]
    if (match[1]) result.push(match[1])
    else if (match[2]) result.push(<strong key={index}>{match[2].replace(/\\([\\*\[\]])/g,'$1')}</strong>)
    else if (href && /^(?:https?:\/\/[^\s\\]+|\/(?![\/\\])[^\s\\]*)$/i.test(href))
      result.push(<a key={index} href={href}>{match[3]}</a>)
    else result.push(match[3])
    end = index + match[0].length
  }
  result.push(text.slice(end))
  return result
}

type Item = { text: string; children?: List }
type List = { items: Item[]; ordered: boolean }
type Block = { type: 'text' | 'heading'; text: string } | ({ type: 'list' } & List)

type InlineRenderer = (text:string) => React.ReactNode
function renderList({ items, ordered }: List, renderText: InlineRenderer) {
  const ListTag = ordered ? 'ol' : 'ul'
  return <ListTag>{items.map((item, index) => <li key={index}>{renderText(item.text)}
    {item.children && renderList(item.children,renderText)}
  </li>)}</ListTag>
}

export const ChatAnswer = memo(function ChatAnswer({ answer, streaming, legacy, renderText=inline }: {
  answer: string; streaming?: boolean; legacy?: boolean; renderText?:InlineRenderer
}) {
  const blocks: Block[] = []
  let levels: (List & { indent: number })[] = []
  for (const raw of answer.split(/\r?\n/)) {
    const text = raw.trim()
    if (!text) continue
    const bullet = /^(\s*)([-*+]|\d+[.)])\s+(\S.*)$/.exec(raw)
    const heading = /^#{1,6}\s+(.+)$/.exec(text)
    if (streaming && /^(?:[-+*]|\d+[.)]|#{1,6}|\*\*[^*]*(?:\*)?)$/.test(text)) continue
    if (bullet || legacy) {
      const indent = bullet?.[1].replace(/\t/g, '  ').length ?? 0
      const ordered = /^\d/.test(bullet?.[2] ?? '')
      while (levels.length > 1 && levels.at(-1)!.indent > indent) levels.pop()
      const previous = levels.at(-1)
      const parent = previous?.items.at(-1)
      if (!previous || indent === previous.indent && ordered !== previous.ordered && levels.length === 1) {
        const list = { items: [], ordered } satisfies List
        blocks.push({ type: 'list', ...list })
        levels = [{ indent, ...list }]
      } else if (indent > previous.indent && parent) {
        parent.children = { items: [], ordered }
        levels.push({ indent, ...parent.children })
      }
      levels.at(-1)!.items.push({ text: bullet?.[3] ?? text })
    } else {
      levels = []
      blocks.push({ type: heading || /^\*\*(?:\\.|[^*])+\*\*$/.test(text) ? 'heading' : 'text', text: heading?.[1] ?? text })
    }
  }
  if (!blocks.length) return null
  return <div className={styles.answer}>{blocks.map((block, index) => block.type === 'list'
    ? <div key={index}>{renderList(block,renderText)}</div>
    : block.type === 'heading' ? <h4 key={index}>{inline(block.text)}</h4>
    : <p key={index}>{renderText(block.text)}</p>)}</div>
})
