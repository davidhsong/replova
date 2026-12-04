import { feedbackPage, feedbackScope } from '@/lib/workspaceFeedback'

function csv(value: string | number | null) {
  let text = String(value ?? '')
  if (/^[\s]*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text
  return '"' + text.replaceAll('"', '""') + '"'
}

export async function GET(request: Request) {
  const scope = await feedbackScope(Object.fromEntries(new URL(request.url).searchParams))
  const encoder = new TextEncoder()
  let offset = 0
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode('Rating,Comment,Placement,Device,Location,Received,Review status\r\n'))
    },
    async pull(controller) {
      const { rows, total } = await feedbackPage(scope, offset, 500, true)
      const lines = rows.map(row => [row.rating, row.comment, row.placement, row.device_name, row.location,
        row.created_at, row.reviewed_at ? 'Reviewed' : 'To review'].map(csv).join(',') + '\r\n')
      if (lines.length) controller.enqueue(encoder.encode(lines.join('')))
      offset += rows.length
      if (offset >= total || !rows.length) controller.close()
    },
  })
  return new Response(body, { headers: {
    'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="replova-feedback.csv"',
    'Cache-Control': 'private, no-store',
  } })
}
