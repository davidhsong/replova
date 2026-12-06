import {approvedScope} from '@/lib/approvedDashboard'
import {finishSlack} from '@/lib/dashboardSlack'
import {BASE_URL} from '@/lib/baseUrl'
export async function GET(req:Request){
  const scope=await approvedScope(),params=new URL(req.url).searchParams
  const ok=await finishSlack(scope,params.get('state')||'',params.get('code')||'').catch(()=>false)
  return Response.redirect(BASE_URL+'/dashboard/connections?connection='+(ok?'connected':'error'),303)
}
