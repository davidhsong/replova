import type { Source } from '@/lib/assistantTypes'
import { pilotContext } from '@/lib/pilot/access'
import { authorizeSources } from '@/lib/evidenceInspection'
import { CitationButton } from './CitationButton'

export async function SavedSources({ sources }: { sources: Source[] }) {
  const rows = await authorizeSources(await pilotContext(), sources)
  return (
    <>
      {rows.map((s, i) =>
        s.unavailable ? (
          <p key={i}>Source unavailable</p>
        ) : (
          <details key={i}>
            <summary>
              {s.kind} · {s.label}
            </summary>
            {s.passage && <blockquote>{s.passage}</blockquote>}
            {s.conflict && <p>Conflicting guidance at retrieval. Review the applicable policies.</p>}
            <CitationButton citation={s.citation}>Inspect source</CitationButton>{' '}
            <a href={s.href}>Open original record ↗</a>
          </details>
        ),
      )}
    </>
  )
}
