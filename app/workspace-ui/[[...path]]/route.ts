import { dashboardDocument } from '@/lib/dashboardDocument'
import { approvedScope,approvedSnapshot } from '@/lib/approvedDashboard'

export const dynamic='force-dynamic'
const views:Record<string,string>={feedback:'Feedback',reviews:'Feedback',issues:'Issues',themes:'Issues',workflows:'Issues',playbooks:'Issues',playbook:'Issues',tap:'Devices',dot:'Devices',devices:'Devices',connections:'Connections',integrations:'Connections',savings:'Savings',settings:'Settings',team:'Settings/team',billing:'Settings/billing'}
export async function GET(request:Request,context:RouteContext<'/workspace-ui/[[...path]]'>){
  const {path=[]}=await context.params
  const model=await approvedSnapshot(await approvedScope())
  const query=new URL(request.url).searchParams
  const location=model.locations.find(l=>l.id===query.get('location'))
  const issue=model.state.issues.find(i=>i.id===path[1])
  const section=path[0]==='settings'&&['business','team','automation','preferences','privacy','billing','hardware'].includes(path[1])?'/'+path[1]:''
  const route=issue?'Issues/'+issue.id+'/Overview':(views[path[0]]||'Overview')+section
  const html=await dashboardDocument({...model,location:location?.name??model.location,route,openChat:path[0]==='assistant'})
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'}})
}
