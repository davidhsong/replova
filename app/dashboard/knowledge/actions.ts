'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { checked, pilotContext } from '@/lib/pilot/access'
import { activeSites, categories } from '@/lib/businessKnowledge'
export async function saveKnowledge(_: string, form: FormData) {
  const owner = await pilotContext(),
    field = (key: string) => String(form.get(key) ?? '').trim()
  if (field('workspace') !== owner.workspace.id)
    return 'The active workspace changed. Reopen Business knowledge.'
  const location = field('location') || null,
    source = field('source') || null
  if (location && !activeSites(owner).some((s) => s.id === location)) return 'Location unavailable.'
  let body = field('body'),
    origin = 'Manual entry'
  const file = form.get('file')
  if (file instanceof File && file.name) {
    if (!/\.txt$/i.test(file.name) || file.size > 32768 || !file.size)
      return 'Choose a UTF-8 .txt file up to 32 KiB.'
    try {
      body = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()).trim()
    } catch {
      return 'The file must contain UTF-8 text.'
    }
    if (
      body.startsWith('%PDF-') ||
      (file.type && !['text/plain', 'application/octet-stream'].includes(file.type))
    )
      return 'Only plain-text documents are supported.'
    origin = 'Text upload'
  }
  if (
    !body ||
    Buffer.byteLength(body) > 32768 ||
    Array.from(body).some(
      (c) => c.charCodeAt(0) === 127 || (c.charCodeAt(0) < 32 && !['\n', '\r', '\t'].includes(c)),
    )
  )
    return 'Enter readable text up to 32 KiB.'
  if (!categories.includes(field('category'))) return 'Choose a supported category.'
  const result = await owner.admin.rpc('save_operating_knowledge', {
    p_source: source,
    p_expected: Number(field('version')),
    p_workspace: owner.workspace.id,
    p_user: owner.account.auth_user_id,
    p_location: location,
    p_title: field('title'),
    p_topic: field('topic'),
    p_category: field('category'),
    p_body: body,
    p_origin: origin,
    p_status: field('status'),
    p_effective: field('effective'),
    p_expires: field('expires') || null,
  })
  if (result.error) return 'Could not save. Check the dates and fields, and reload if another edit was saved.'
  revalidatePath('/dashboard/knowledge')
  const path = '/dashboard/knowledge/' + checked(result)
  revalidatePath(path)
  redirect(path + '?version=' + (Number(field('version')) + 1))
}
