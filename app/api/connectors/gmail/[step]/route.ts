import { gmailAddon } from '@/lib/contextGmail'

export async function POST(request: Request, { params }: RouteContext<'/api/connectors/gmail/[step]'>) {
  const { step } = await params
  try {
    const raw = await request.text()
    if (raw.length > 64_000) return new Response(null, { status: 413 })
    return await gmailAddon(step, JSON.parse(raw), request.headers.get('authorization'))
  } catch {
    return new Response(null, { status: 400 })
  }
}
