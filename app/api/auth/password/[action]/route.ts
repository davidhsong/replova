import { passwordRequest } from '@/lib/passwordAuth'

export async function POST(request: Request, context: { params: Promise<{action: string}> }) {
  const { action } = await context.params
  if (action === 'login' || action === 'resend' || action === 'recover' || action === 'update')
    return passwordRequest(request, action)
  return new Response(null, { status: 404 })
}
