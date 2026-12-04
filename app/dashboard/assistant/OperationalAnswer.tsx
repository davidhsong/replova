import { ChatAnswer } from '@/components/marketing/ChatAnswer'
import styles from './Workspace.module.css'

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim())
const separator = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/

export function OperationalAnswer({ answer, streaming }: { answer: string; streaming: boolean }) {
  // Navigation is rendered from the server's source records.
  const lines = answer.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').split(/\r?\n/)
  const blocks: React.ReactNode[] = []
  let text: string[] = []
  function flush() {
    if (text.length)
      blocks.push(<ChatAnswer key={blocks.length} answer={text.join('\n')} streaming={streaming} />)
    text = []
  }
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes('|') || !separator.test(lines[i + 1] ?? '')) {
      text.push(lines[i])
      continue
    }
    flush()
    const heads = cells(lines[i])
    const rows: string[][] = []
    i++
    while (i + 1 < lines.length && lines[i + 1].includes('|')) rows.push(cells(lines[++i]))
    blocks.push(
      <div
        className={styles.answerTable}
        role="region"
        aria-label="Answer comparison"
        tabIndex={0}
        key={blocks.length}
      >
        <table>
          <thead>
            <tr>
              {heads.map((h, n) => (
                <th key={n} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, n) => (
              <tr key={n}>
                {heads.map((_, j) => (
                  <td key={j}>{r[j]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>,
    )
  }
  flush()
  return <>{blocks}</>
}
