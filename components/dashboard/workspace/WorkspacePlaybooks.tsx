import { DashboardFilterLink } from '@/components/dashboard/shell/DashboardNavigation'
import { createDashboardPlan, updateDashboardPlan } from '@/app/dashboard/workspace-actions'
import { checked } from '@/lib/pilot/access'
import type { Query } from '@/lib/pilot/feedback'
import { localDay } from '@/lib/pilot/workflow'
import { planSteps, type WorkspaceBook } from '@/lib/dashboardPlan'
import { dashboardUrl, dateLabel, feedbackPage, percent, share, shiftDay, workspaceScope, workspaceSummary, type WorkspaceScope } from '@/lib/workspaceFeedback'
import { Card, Empty, EvidenceLink, ScopeBar, Select, ViewFilters, styles } from './ViewParts'
import { FormButton } from './FormButton'

const path = '/dashboard/playbooks'

export async function WorkspacePlaybooks({ query }: { query: Query }) {
  const scope = await workspaceScope(query)
  const [summary, books] = await Promise.all([
    workspaceSummary(scope),
    scope.ids.length ? scope.admin.from('issue_playbooks').select('*').in('location_id',scope.ids)
      .eq('is_test',false).order('created_at',{ascending:false}).limit(100).returns<WorkspaceBook[]>().then(checked) : [],
  ])
  const filtered = summary.topics.filter(t => t.concern).sort((a,b) => b.concern - a.concern)
  const existing = new Set((books ?? []).map(b => b.category_id))
  const plans = (books ?? []).map(b => ({
    id:b.id, book:b, theme:b.category_id,
    title:b.dashboard_plan.title || b.theme,
    status:planSteps(b).every(step => b.dashboard_plan.steps?.[step.key]?.done) || b.state.stage === 'completed' || Boolean(b.state.verified) ? 'Completed' : 'Active',
  }))
  const suggested = filtered.filter(t => !existing.has(t.key)).map(t => ({
    id:t.key, book:null, theme:t.key, title:'Address ' + t.name.toLowerCase(), status:'Suggested',
  }))
  const entries = [...plans.filter(p => p.status === 'Active'), ...suggested, ...plans.filter(p => p.status === 'Completed')]
  const visible = entries.filter(e => !query.status || query.status === e.status)
  const selected = visible.find(e => e.id === query.plan) ?? visible.find(e => e.theme === query.theme) ?? visible[0]
  const details = selected?.book
  const allowCreate = scope.locations.length > 0 && filtered.length > 0
  return <div className={styles.view} data-view="playbooks">
    <h1 className={styles.srOnly}>Playbooks</h1>
    <ViewFilters path={path} scope={scope}><ScopeBar scope={scope} comparison="Evidence period for suggested playbooks">
      {query.theme && <input type="hidden" name="theme" value={query.theme} />}
      {query.plan && <input type="hidden" name="plan" value={query.plan} />}
      {query.polarity && <input type="hidden" name="polarity" value={query.polarity} />}
      {query.status && <input type="hidden" name="status" value={query.status} />}
    </ScopeBar></ViewFilters>
    {query.notice && <p role="status">{query.notice}</p>}
    <div className={styles.split}>
      <Card title="Playbook library" description={['Active','Suggested','Completed'].map(s => entries.filter(e => e.status === s).length + ' ' + s.toLowerCase()).join(' · ')}
        controls={<ViewFilters path={path} scope={scope}>
          {Object.entries(query).filter(([key,value]) => key !== 'status' && key !== 'product' && value).map(([key,value]) => <input key={key} type="hidden" name={key} value={value} />)}
          <Select name="status" label="Playbook status" value={query.status} options={[[ '', 'All statuses'], ['Active','Active'], ['Suggested','Suggested'], ['Completed','Completed']]} />
        </ViewFilters>}>
        <div className={styles.planList}>{['Active','Suggested','Completed'].map(status => {
          const group = visible.filter(e => e.status === status)
          return group.length > 0 && <div key={status}><small>{status}</small>
            {group.map(entry => <DashboardFilterLink card="playbook-plan" key={entry.id} className={styles.item} aria-current={entry === selected ? 'true' : undefined}
              href={dashboardUrl(path,query,{ plan:entry.id, theme:entry.theme ?? undefined })}>
              <strong>{entry.title}</strong><small>{entry.book
                ? (scope.locations.find(l => l.id === entry.book?.location_id)?.name ?? 'Location') + ' · ' +
                  Object.values(entry.book.dashboard_plan.steps ?? {}).filter(s=>s.done).length + ' of 4 steps'
                : (filtered.find(topic => topic.key === entry.theme)?.concern ?? 0) + ' concerns'}</small>
            </DashboardFilterLink>)}</div>
        })}</div>
        {!visible.length && <Empty>No playbooks match this view.</Empty>}
        {allowCreate && <details className={styles.section}><summary>Create a playbook</summary>
          <CreatePlan scope={scope} topics={filtered} theme={selected?.theme ?? undefined} />
        </details>}
      </Card>
      <Card loading="playbook-plan" title={selected?.title ?? 'Plan your next action'} description={details ? details.state.nextAction : undefined}
        controls={selected && <span className={styles.badge}>{selected.status}</span>}>
        {details ? <PlanDetails book={details} scope={scope} /> : selected && allowCreate ? <div className={styles.playbookStart}>
          <Empty>Start a plan for this theme using the selected evidence period.</Empty>
          <EvidenceLink scope={scope} query={{ theme:selected.theme ?? undefined, polarity:'concern' }}>Read supporting feedback</EvidenceLink>
          <CreatePlan scope={scope} topics={filtered} theme={selected.theme ?? undefined} />
        </div> : <Empty>Playbooks become available when customer feedback identifies a concern.</Empty>}
      </Card>
    </div>
  </div>
}

function CreatePlan({ scope, topics, theme }: { scope: WorkspaceScope; topics: { key:string; name:string }[]; theme?: string }) {
  return <form className={styles.settingsForm} action={createDashboardPlan.bind(null,scope.query)}>
    <label>Theme <Select name="theme" label="Theme" value={theme} options={topics.map(t=>[t.key,t.name])} /></label>
    <label>Location <Select name="location" label="Location" value={scope.location?.id} options={scope.locations.map(l=>[l.id,l.name])} /></label>
    <label>Playbook name<input name="title" maxLength={100} /></label>
    <label>Owner<input name="owner" maxLength={80} /></label>
    <label>Due date<input name="due" type="date" /></label>
    <label>Target concern share (%)<input name="target" type="number" min="0" max="100" step=".1" /></label>
    <FormButton>Create playbook</FormButton>
  </form>
}

async function PlanDetails({ book, scope }: { book: WorkspaceBook; scope: WorkspaceScope }) {
  const baselineStart = book.snapshot.start
  const baselineEnd = shiftDay(book.snapshot.endExclusive,-1)
  const days = Math.round((Date.parse(book.snapshot.endExclusive)-Date.parse(baselineStart))/86400000)
  const followStart = book.snapshot.endExclusive, followEnd = shiftDay(followStart, Math.max(0,days-1))
  const saved = book.dashboard_plan
  const theme = book.category_id ?? undefined
  const baselineTotal = saved.total ?? book.snapshot.total
  const baselineConcern = saved.concerns ?? book.snapshot.evidence.length
  const complete = days > 0 && followEnd < localDay(book.snapshot.timezone)
  const targetScope = { ...scope, ids:[book.location_id], start:followStart, end:followEnd, q:{} }
  const [follow, concerns] = complete && theme ? await Promise.all([
    feedbackPage(targetScope,0,1), feedbackPage({ ...targetScope, q:{ theme, polarity:'concern' } },0,1),
  ]) : [null,null]
  const done = planSteps(book).filter(s=>saved.steps?.[s.key]?.done).length
  const query = { ...scope.q, plan:book.id }
  return <>
    <p>{[saved.owner,scope.locations.find(l=>l.id===book.location_id)?.name,saved.due ? 'Due ' + dateLabel(saved.due) : ''].filter(Boolean).join(' · ')}</p>
    <details className={styles.planEdit}><summary>Edit</summary>
      <form action={updateDashboardPlan.bind(null,book.id,query)} className={styles.settingsForm}>
        <input type="hidden" name="version" value={saved.version ?? 0} />
        <label>Title<input name="title" defaultValue={saved.title || book.theme} maxLength={100} /></label>
        <label>Owner<input name="owner" defaultValue={saved.owner} maxLength={80} /></label>
        <label>Due date<input name="due" type="date" defaultValue={saved.due} /></label>
        <label>Target concern share (%)<input name="target" type="number" min="0" max="100" step=".1" defaultValue={saved.target} /></label>
        <label>Business measure<input name="measure" defaultValue={saved.measure?.label} maxLength={120} /></label>
        <label>Starting measure<input name="measureBaseline" defaultValue={saved.measure?.baseline} maxLength={80} /></label>
        <label>Follow-up measure<input name="measureFollowUp" defaultValue={saved.measure?.followUp} maxLength={80} /></label>
        <FormButton>Save plan</FormButton>
      </form>
    </details>
    <div className={styles.inset}>
      <h3>{book.theme} concerns</h3>
      <div className={styles.metrics}><div><strong>{percent(share(baselineConcern,baselineTotal))}</strong><p>Starting share</p></div>
        <div><strong>{saved.target === undefined ? '—' : percent(saved.target)}</strong><p>Target share or lower</p></div></div>
      <EvidenceLink scope={scope} query={{ location:book.location_id, start:baselineStart,end:baselineEnd,theme,polarity:saved.concerns === undefined ? undefined : 'concern' }}>
        {baselineConcern} of {baselineTotal} responses {saved.concerns === undefined ? 'mentioned this theme' : 'raised this concern'}
      </EvidenceLink>
    </div>
    <section className={styles.section}><div className={styles.cardHeader}><div><h2>Action checklist</h2><p>Open a step for instructions and an owner.</p></div><small>{done} of 4 complete</small></div>
      <ul className={styles.checklist}>{planSteps(book).map(step => {
        const state = saved.steps?.[step.key]
        const owner = state?.owner || saved.owner
        return <li key={step.key} className={styles.stepCard}><details className={styles.step}><summary>
          <span className={styles.stepStatus} data-complete={Boolean(state?.done)} aria-hidden="true">
            {state?.done && <svg viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="m3 8 3 3 7-7" /></svg>}
          </span>
          <span className={styles.stepTitle}><strong>{step.title}</strong>
            <small>{state?.done ? 'Complete' : 'Open'}{owner ? ' · ' + owner : ''}</small>
          </span>
          <svg className={styles.stepChevron} viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
        </summary>
          <div className={styles.stepBody}><p>{step.instruction}</p>
          <form action={updateDashboardPlan.bind(null,book.id,query)} className={styles.stepForm}>
            <input type="hidden" name="step" value={step.key} />
            <input type="hidden" name="version" value={saved.version ?? 0} />
            <label className={styles.stepOwner}>Assigned to<input name="owner" placeholder="Team member’s name" maxLength={80} defaultValue={owner} /></label>
            <div className={styles.stepActions}>
              <label><input type="checkbox" name="done" value="1" defaultChecked={state?.done} /> Mark complete</label>
              <FormButton primary stepOverlay>Save step</FormButton>
            </div>
          </form></div>
        </details></li>
      })}</ul>
    </section>
    <section className={styles.section}><h2>Measure the outcome</h2>
      <p>Compare {dateLabel(followStart)}–{dateLabel(followEnd)} with the starting period, {dateLabel(baselineStart)}–{dateLabel(baselineEnd)}.</p>
      <details><summary className={styles.button + ' ' + styles.primary}>View measurement</summary>
        {follow ? <p>{follow.total ? percent(share(concerns?.total ?? 0,follow.total)) + ' concern share in ' + follow.total + ' follow-up responses.' : 'No feedback was recorded in the follow-up period.'}</p>
          : <p>Pending until the follow-up period is complete.</p>}
        {saved.measure && <p>{saved.measure.label} · {saved.measure.baseline || 'No starting value'} → {saved.measure.followUp || 'Pending'}</p>}
      </details>
    </section>
  </>
}
