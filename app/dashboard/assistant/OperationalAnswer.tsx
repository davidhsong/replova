import { CitationButton } from '@/components/dashboard/evidence/CitationButton'
import type { Finding } from '@/lib/evidenceFindings'
import { citedIndices, sourceCitation } from '@/lib/citations'
import type { Source } from '@/lib/assistantTypes'
import { ChatAnswer, inline } from '@/components/marketing/ChatAnswer'
import styles from './Workspace.module.css'

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim())
const separator = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/

export function OperationalAnswer({
  answer,
  streaming,
  sources = [],
  findings = [],
}: {
  answer: string
  streaming: boolean
  sources?: Source[]
  findings?: Finding[]
}) {
  // Navigation is rendered from the server's source records.
  const lines = answer.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').split(/\r?\n/)
  const blocks: React.ReactNode[] = []
  let text: string[] = []
  function renderClaim(line: string, tableCell = false) {
    const text = line.replace(/\[S\d+\]/g, '').trim()
    const indices = citedIndices(line, sources)
    const receipt = findings.find(
      (f) =>
        answer
          .slice(f.start, f.end)
          .trim()
          .replace(/^(?:[-*+] |\d+[.)] )/, '') === line.trim(),
    )
    const kind = receipt?.kind
    return (
      <>
        {inline(text)}{' '}
        {indices.map((n) => (
          <CitationButton
            key={n}
            citation={sourceCitation(sources[n - 1])}
            finding={text}
            classification={kind}
            retrievedAt={sources[n - 1].retrievedAt}
          >
            Source {n}
          </CitationButton>
        ))}
        {!tableCell && !streaming && !indices.length && (
          <small className={styles.claimNote}>{kind || 'Unverified assessment'} · no direct citation</small>
        )}
      </>
    )
  }
  function flush() {
    if (text.length)
      blocks.push(
        <ChatAnswer
          key={blocks.length}
          answer={text.join('\n')}
          streaming={streaming}
          renderText={renderClaim}
        />,
      )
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
          <caption>AI comparison · uncited values require verification</caption>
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
                  <td key={j}>{renderClaim(r[j] || '', true)}</td>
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
