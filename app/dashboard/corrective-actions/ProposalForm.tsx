import { FormButton } from '@/components/dashboard/workspace/FormButton'
import { methods, type Proposal } from '@/lib/correctiveActions'
import type { TeamMember } from '@/lib/workspaceTeam'
import css from './Actions.module.css'

export function ProposalForm({
  proposal: p,
  people,
  action,
  label,
}: {
  proposal: Proposal
  people: TeamMember[]
  action: (form: FormData) => Promise<void>
  label: string
}) {
  return (
    <form action={action} className={css.form}>
      <label>
        Action title
        <input required name="title" minLength={3} maxLength={180} defaultValue={p.title} />
      </label>
      <label>
        Problem to address
        <textarea required name="problem" minLength={3} maxLength={1600} defaultValue={p.problem} />
      </label>
      <label>
        Proposed improvement and execution steps
        <textarea required name="steps" rows={4} minLength={5} maxLength={2000} defaultValue={p.steps} />
      </label>
      <div className={css.pair}>
        <label>
          Responsible person
          <select name="person" defaultValue={p.person}>
            <option value="">Workspace owner</option>
            {people.map((v) => (
              <option key={v.id} value={v.id}>
                {v.display_name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Execution method
          <select name="method" defaultValue={p.method}>
            {methods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Expected impact
        <textarea required name="impact" minLength={3} maxLength={800} defaultValue={p.impact} />
      </label>
      <label>
        Success criteria
        <textarea required name="success" minLength={3} maxLength={800} defaultValue={p.success} />
      </label>
      <div className={css.pair}>
        <label>
          Priority
          <select name="priority" defaultValue={p.priority}>
            {['Low', 'Normal', 'High'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Due date
          <input type="date" name="due" defaultValue={p.due} />
        </label>
        <label>
          Monitoring period in days
          <input required type="number" min={7} max={90} name="days" defaultValue={p.days} />
        </label>
      </div>
      <FormButton primary>{label}</FormButton>
    </form>
  )
}
