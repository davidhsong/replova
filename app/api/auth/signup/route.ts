import { passwordRequest } from '@/lib/passwordAuth'

export function POST(request: Request) {
  return passwordRequest(request, 'signup')
}
