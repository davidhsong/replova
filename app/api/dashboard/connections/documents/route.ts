import { approvedScope } from '@/lib/approvedDashboard'
import { isTrustedBrowserMutation } from '@/lib/browserMutation'
import { hashContext } from '@/lib/contextDrive'
import { isUuid } from '@/lib/playbook'
import { readWorkspaceDocument, workspaceDocumentMaxBytes, WorkspaceDocumentError } from '@/lib/workspaceDocument'

export const runtime = 'nodejs'
export const maxDuration = 45
const headers={ 'Cache-Control':'private, no-store' }
const json=(body:unknown,status=200)=>Response.json(body,{status,headers})

export async function POST(request:Request) {
  if(!isTrustedBrowserMutation(request,true)) return json({error:'Invalid request origin.'},403)
  const {admin,workspace,user}=await approvedScope()
  if(new URL(request.url).searchParams.get('workspace')!==workspace.id) return json({error:'Workspace changed.'},409)
  if(!request.headers.get('content-type')?.startsWith('multipart/form-data;')) return json({error:'Choose a file.'},400)
  if(Number(request.headers.get('content-length'))>workspaceDocumentMaxBytes+8192) return json({error:'Choose a file smaller than 3.5 MB.'},413)
  const data=await request.formData().catch(()=>null)
  const files=data?.getAll('document')
  if(files?.length!==1||!(files[0] instanceof File)) return json({error:'Choose one PDF or text file.'},400)
  try {
    const {title,body}=await readWorkspaceDocument(files[0])
    const {data:id,error}=await admin.rpc('context_save_upload',{
      w:workspace.id,actor:user.id,file_title:title,file_text:body,file_digest:hashContext(body),
    })
    if(error?.message==='Workspace document limit reached') return json({error:'This workspace can hold 40 uploaded documents. Remove a document to add another.'},409)
    if(error||!id) return json({error:'The document could not be saved. Try again.'},503)
    return json({id})
  } catch(error) {
    if(error instanceof WorkspaceDocumentError) return json({error:error.message},422)
    return json({error:'The document could not be read. Try again.'},503)
  }
}

export async function DELETE(request:Request) {
  if(!isTrustedBrowserMutation(request,true)) return json({error:'Invalid request origin.'},403)
  const {admin,workspace}=await approvedScope()
  const params=new URL(request.url).searchParams
  if(params.get('workspace')!==workspace.id) return json({error:'Workspace changed.'},409)
  const id=params.get('source')
  if(!isUuid(id)) return json({error:'Document unavailable.'},404)
  const {error}=await admin.from('context_sources').delete().eq('workspace_id',workspace.id).eq('provider','upload').eq('id',id)
  return error?json({error:'The document could not be removed.'},503):json({saved:true})
}
