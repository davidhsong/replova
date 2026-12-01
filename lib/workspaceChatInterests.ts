import 'server-only'

import { chatInterestProfile, type ChatInterest } from './chatInterests'
import type { pilotContext } from './pilot/access'

type WorkspaceIdentity=Pick<Awaited<ReturnType<typeof pilotContext>>,'admin'|'workspace'|'account'>

export async function readWorkspaceChatInterests({admin,workspace}:WorkspaceIdentity) {
  try {
    const {data,error}=await admin.from('workspace_chat_interests').select('observations').eq('workspace_id',workspace.id)
      .abortSignal(AbortSignal.timeout(850)).maybeSingle()
    return error ? null : chatInterestProfile(data?.observations)
  } catch {
    return null
  }
}

export async function recordWorkspaceChatInterest({admin,workspace,account}:WorkspaceIdentity, turn:string, topic:ChatInterest) {
  try {
    const {data,error}=await admin.rpc('record_workspace_chat_interest',{
      p_workspace:workspace.id,p_account:account.id,p_turn:turn,p_topic:topic,
    }).abortSignal(AbortSignal.timeout(850))
    return error || !Array.isArray(data) ? undefined : chatInterestProfile(data)
  } catch {
    return undefined
  }
}
