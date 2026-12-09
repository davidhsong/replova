import { isUuid } from './playbook'

const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
}

type Source = { provider: string; digest: string | null }
type CitationAccess<T extends Source> = {
  workspace: string
  find: (source: string) => Promise<T | null>
  available: (source: T) => Promise<boolean>
  permalink: (source: T) => Promise<string | null>
  document?: (source:T) => string
}

export async function connectorCitationResponse<T extends Source>(
  request: Request,
  citation: { workspace: string | null; source: string; revision: string | null },
  access: CitationAccess<T>,
) {
  if (citation.workspace !== access.workspace)
    return Response.json({ error: 'Workspace changed.' }, { status: 409, headers: privateHeaders })

  const unavailable = () => Response.json({ error: 'Source unavailable.' }, { status: 404, headers: privateHeaders })
  if (!isUuid(citation.source) || !citation.revision || !/^[0-9a-f]{64}$/.test(citation.revision)) return unavailable()

  const source = await access.find(citation.source)
  if (!source || source.digest !== citation.revision || !await access.available(source)) return unavailable()
  if (source.provider==='upload'&&access.document) {
    return new Response(access.document(source),{headers:{...privateHeaders,'Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff'}})
  }

  if (source.provider === 'slack') {
    const path = '/api/dashboard/connections/context/' + [access.workspace, citation.source, citation.revision]
      .map(encodeURIComponent).join('/')
    const url = new URL(request.url)
    if (url.pathname !== path || url.search) {
      // Keep workspace lookup parameters on the same origin before redirecting.
      return new Response(
        '<!doctype html><html lang="en"><meta charset="utf-8"><title>Open Slack message</title>' +
        '<meta http-equiv="refresh" content="0;url=' + path + '">' +
        '<p><a href="' + path + '">Open Slack message</a></p></html>',
        { headers: { ...privateHeaders, 'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'" } },
      )
    }
  }

  const location = await access.permalink(source)
  if (!location) return unavailable()
  return new Response(null, { status: 303, headers: { ...privateHeaders, Location: location } })
}
