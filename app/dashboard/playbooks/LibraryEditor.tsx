import { FormButton } from '@/components/dashboard/workspace/FormButton'
import { PLAYBOOK_CATEGORIES } from '@/lib/playbook'
import { playbookMethods, type LibrarySnapshot } from '@/lib/playbookOperating'
import { activeSites } from '@/lib/businessKnowledge'
import { checked, type pilotContext } from '@/lib/pilot/access'
import { teamDirectory } from '@/lib/workspaceTeam'
import { saveLibraryEntry } from './library-actions'
import css from '../corrective-actions/Actions.module.css'

export async function LibraryEditor({
  ctx,
  snapshot: s,
  id = null,
  lock = 0,
  proposal = false,
}: {
  ctx: Awaited<ReturnType<typeof pilotContext>>
  snapshot?: LibrarySnapshot
  id?: string | null
  lock?: number
  proposal?: boolean
}) {
  const [people, roles] = await Promise.all([
    teamDirectory(ctx),
    ctx.admin
      .from('playbook_roles')
      .select('id,name')
      .eq('workspace_id', ctx.workspace.id)
      .eq('active', true)
      .order('name')
      .then(checked),
  ])
  const sites = activeSites(ctx)
  const r = s?.operating
  return (
    <form action={saveLibraryEntry.bind(null, id, lock, proposal)} className={css.form}>
      <label>
        Playbook title
        <input name="title" required minLength={3} maxLength={180} defaultValue={s?.title} />
      </label>
      <div className={css.pair}>
        <label>
          Category
          <select name="category" defaultValue={s?.category || 'General Operations'}>
            {PLAYBOOK_CATEGORIES.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Applicable location
          <select name="site" defaultValue={r?.site}>
            <option value="">All workspace locations</option>
            {r?.site && !sites.some((l) => l.id === r.site) && (
              <option value={r.site}>Previous location (inactive)</option>
            )}
            {sites.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Overview
        <textarea name="description" maxLength={4000} defaultValue={s?.description} />
      </label>
      <label>
        Objective
        <textarea name="objective" maxLength={2000} defaultValue={s?.objective} />
      </label>
      <label>
        Procedure steps (one per line)
        <textarea name="steps" rows={4} required defaultValue={s?.steps.join('\n')} />
      </label>
      <div className={css.pair}>
        <label>
          Responsible role
          <select name="role" defaultValue={s?.responsible_role_id || ''}>
            <option value="">Unassigned</option>
            {roles?.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Owner
          <select name="person" defaultValue={s?.assigned_person_id || ''}>
            <option value="">Workspace owner</option>
            {people.map((v) => (
              <option key={v.id} value={v.id}>
                {v.display_name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Trigger conditions
        <input name="trigger" maxLength={600} defaultValue={r?.trigger} />
      </label>
      <label>
        Operational requirements
        <textarea name="requirements" maxLength={600} defaultValue={r?.requirements} />
      </label>
      <label>
        Permitted corrective action
        <select name="method" defaultValue={r?.method}>
          {playbookMethods.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Restrictions
        <textarea name="restrictions" maxLength={600} defaultValue={r?.restrictions} />
      </label>
      <label>
        Unresolved policy conflict
        <input name="conflict" maxLength={600} defaultValue={r?.conflict} />
      </label>
      {id && !proposal && (
        <>
          <label>
            Operational status
            <select name="status" defaultValue={s?.status}>
              <option value="draft">Draft</option>
              <option value="active">Active · owner approved</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label>
            Reason for this version
            <input name="summary" required minLength={3} maxLength={1000} />
          </label>
        </>
      )}
      <p>
        {proposal
          ? 'Edits keep the proposal pending.'
          : id
            ? 'Saving an active version records your approval.'
            : 'New playbooks start as drafts.'}{' '}
        Corrective work and provider dispatch retain their separate approval requirements.
      </p>
      <FormButton primary>
        {proposal ? 'Save draft changes' : id ? 'Save version' : 'Create draft playbook'}
      </FormButton>
    </form>
  )
}
