import { isSameOriginRequest } from '@/lib/accountOnboarding'
import { isDemoProduct } from '@/lib/homeDemo'
import { publicDemoReply } from '@/lib/publicDemoChat'

function failure(error: string, status: number) {
  return Response.json({ error }, { status })
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return failure('Invalid request origin.', 403)
  if (!request.headers.get('content-type')?.startsWith('application/json')) return failure('Expected JSON.', 415)
  if (Number(request.headers.get('content-length')) > 16000) return failure('Message is too large.', 413)
  const body = await request.json().catch(() => null)
  if (!isDemoProduct(body?.product) || typeof body.question !== 'string' ||
      !body.question.trim() || body.question.length > 500)
    return failure('Enter a question of up to 500 characters.', 400)
  return Response.json({ answer:publicDemoReply, followUps:[] }, { headers:{ 'Cache-Control':'no-store' } })
}
