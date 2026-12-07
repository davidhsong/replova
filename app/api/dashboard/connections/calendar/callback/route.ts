import { approvedScope } from '@/lib/approvedDashboard'
import { finishCalendar } from '@/lib/contextCalendar'
import { BASE_URL } from '@/lib/baseUrl'

export async function GET(request: Request) {
  const scope = await approvedScope()
  const outcome = await finishCalendar(scope,new URL(request.url).searchParams).catch(()=>'error')
  return Response.redirect(new URL('/dashboard/connections?calendar='+outcome,BASE_URL),303)
}
