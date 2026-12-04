import { SavedSources } from '@/components/dashboard/evidence/SavedSources'
import { CitationButton } from '@/components/dashboard/evidence/CitationButton'
import { EditorialTitle } from '@/components/brand/EditorialTitle'
import type { ReactNode } from 'react'
import { DashboardFilterLink, DashboardPanelLink } from '@/components/dashboard/shell/DashboardNavigation'
import { createDashboardPlan, updateDashboardPlan } from '@/app/dashboard/workspace-actions'
import { checked } from '@/lib/pilot/access'
import type { Query } from '@/lib/pilot/feedback'
import { localDay } from '@/lib/pilot/workflow'
import { planSteps, type WorkspaceBook } from '@/lib/dashboardPlan'
import { dashboardUrl, dateLabel, feedbackPage, feedbackScope, percent, share, shiftDay, workspaceSummary, type WorkspaceScope } from '@/lib/workspaceFeedback'
import { Card, Empty, EvidenceLink, ScopeBar, Select, ViewFilters, styles } from './ViewParts'
import { FormButton } from './FormButton'
import { PlaybookAssignee } from './PlaybookAssignee'
import { PlaybookStepNotes } from './PlaybookStepNotes'
import { teamDirectory } from '@/lib/workspaceTeam'
import { isUuid } from '@/lib/playbook'

const path = '/dashboard/playbooks'
const notePlaceholders: Record<string, string> = {
  evidence: 'Which time, place, or handoff comes up repeatedly?',
  action: 'What will change, and when will it start?',
  check: 'What did you see when the team tried the change?',
  measure: 'Keep, adjust, or stop the change. Add a short reason.',
}

function GuidanceGroup({ heading, children, link }: { heading: string; children: ReactNode; link?: ReactNode }) {
  return <div className={styles.stepGuidanceGroup}>
    <h3>{heading}</h3>
    <ul className={styles.stepTasks}>{children}</ul>
    {link}
  </div>
}

export async function WorkspacePlaybooks({ query }: { query: Query }) {
  const scope = await feedbackScope(query)
  const [summary, recent, requested] = await Promise.all([
    workspaceSummary(scope),
    scope.ids.length ? scope.admin.from('issue_playbooks').select('*').in('location_id',scope.ids)
      .eq('is_test',false).is('archived_at',null).order('created_at',{ascending:false}).limit(100).returns<WorkspaceBook[]>().then(checked) : [],
    scope.ids.length && isUuid(query.plan) ? scope.admin.from('issue_playbooks').select('*').eq('id',query.plan)
      .in('location_id',scope.ids).eq('is_test',false).is('archived_at',null).maybeSingle<WorkspaceBook>().then(checked):null,
  ])
  const books=requested&&!recent?.some(b=>b.id===requested.id)?[requested,...(recent??[])]:recent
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
  const demoPlans = (books ?? []).some(book => book.focus?.startsWith('historical-yelp/'))
  const visible = entries.filter(e => query.status ? query.status === e.status : !demoPlans || e.status !== 'Suggested')
  const selected = visible.find(e => e.id === query.plan) ?? visible.find(e => e.theme === query.theme) ?? visible[0]
  const details = selected?.book
  const allowCreate = scope.locations.length > 0 && filtered.length > 0
  return <div className={styles.view} data-view="playbooks">
    <DashboardPanelLink className={styles.textLink} href="/dashboard/playbooks">← Playbook library</DashboardPanelLink>
    <EditorialTitle level={1} lead="Business" accent="playbooks" />
    <ViewFilters path={path} scope={scope}><ScopeBar scope={scope} comparison="Evidence period for suggested playbooks">
      <input type="hidden" name="view" value="plans" />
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
      </Card>
      <Card loading="playbook-plan" title={selected?.title ?? 'Plan your next action'} description={details ? details.state.nextAction : undefined}
        controls={selected && <span className={styles.badge}>{selected.status}</span>}>
        {details ? <PlanDetails book={details} scope={scope} /> : selected && allowCreate ? <div className={styles.playbookStart}>
          <Empty>Start a plan for this theme using the selected evidence period.</Empty>
          <EvidenceLink scope={scope} query={{ theme:selected.theme ?? undefined, polarity:'concern' }}>Read supporting feedback</EvidenceLink>
          <CreatePlan scope={scope} theme={selected.theme ?? filtered[0]?.key} />
        </div> : <Empty>Playbooks become available when customer feedback identifies a concern.</Empty>}
      </Card>
    </div>
  </div>
}

function CreatePlan({ scope, theme }: { scope: WorkspaceScope; theme?: string }) {
  return <form className={styles.settingsForm} action={createDashboardPlan.bind(null,scope.query)}>
    <input name="theme" type="hidden" value={theme ?? ''} />
    <FormButton primary overlay="Creating playbook…">Create playbook</FormButton>
  </form>
}

async function PlanDetails({ book, scope }: { book: WorkspaceBook; scope: WorkspaceScope }) {
  const baselineStart = book.snapshot.start
  const baselineEnd = shiftDay(book.snapshot.endExclusive,-1)
  const days = Math.round((Date.parse(book.snapshot.endExclusive)-Date.parse(baselineStart))/86400000)
  const saved = book.dashboard_plan
  const followStart = saved.followUpStart ?? book.snapshot.endExclusive
  const followEnd = shiftDay(followStart, Math.max(0, (saved.followUpDays ?? days) - 1))
  const theme = book.category_id ?? undefined
  const baselineTotal = saved.total ?? book.snapshot.total
  const baselineConcern = saved.concerns ?? book.snapshot.evidence.length
  const historicalBaseline = book.snapshot.evidence.some(item => item.source === 'yelp')
  const complete = days > 0 && followEnd < localDay(book.snapshot.timezone)
  const targetScope = { ...scope, ids:[book.location_id], start:followStart, end:followEnd, q:{} }
  const [people, follow, concerns, linkedIssues] = await Promise.all([
    teamDirectory(scope),
    complete && theme ? feedbackPage(targetScope,0,1) : null,
    complete && theme ? feedbackPage({ ...targetScope, q:{ theme, polarity:'concern' } },0,1) : null,
    scope.admin.from('recurring_issue_events').select('pattern,title,start_day,end_day')
      .eq('plan_id',book.id).eq('location_id',book.location_id).eq('stage','Action in progress').order('id',{ascending:false}).then(checked),
  ])
  const done = planSteps(book).filter(s=>saved.steps?.[s.key]?.done).length
  const query = { ...scope.q, plan:book.id }
  const baseline = { location:book.location_id, range:'custom', start:baselineStart, end:baselineEnd, theme,
    polarity:saved.concerns===undefined ? undefined : 'concern' }
  const followUp = { ...baseline, start:followStart, end:followEnd }
  const teamOptions:[string,string][]=[['','Unassigned'],...people.map(person=>[
    person.id, person.display_name=== 'Workspace owner' ? person.display_name : person.display_name + ' · ' + (person.is_workspace_owner ? 'Workspace owner' : person.job_title),
  ] as [string,string])]
  const planOwner=people.find(person=>person.id===saved.ownerId)?.display_name ?? saved.owner
  const suggestedAction=saved.recommendation || book.state.nextAction
  const followUpDates=`${dateLabel(followStart)}–${dateLabel(followEnd)}`
  return <>
    <p><DashboardPanelLink href={dashboardUrl('/dashboard/corrective-actions',{location:book.location_id,plan:book.id,new:'1'})}>Draft corrective action</DashboardPanelLink> · <DashboardPanelLink href={dashboardUrl('/dashboard/corrective-actions',{location:book.location_id,plan:book.id})}>View linked actions</DashboardPanelLink></p>
    <p>{[planOwner,scope.locations.find(l=>l.id===book.location_id)?.name,saved.due ? 'Due ' + dateLabel(saved.due) : ''].filter(Boolean).join(' · ')}</p>
    {!!linkedIssues?.length&&<div className={styles.section}><h3>Linked recurring issues</h3>
      {[...new Map(linkedIssues.map(i=>[i.pattern,i])).values()].map(i=><p key={i.pattern}><DashboardPanelLink href={dashboardUrl('/dashboard/themes',{location:book.location_id,pattern:i.pattern,start:i.start_day,end:i.end_day})}>{i.title} →</DashboardPanelLink></p>)}</div>}
    <details id="playbook-plan-settings" className={styles.planEdit}><summary>Edit</summary>
      <form action={updateDashboardPlan.bind(null,book.id,query)} className={styles.settingsForm}>
        <input type="hidden" name="version" value={saved.version ?? 0} />
        <label>Title<input name="title" defaultValue={saved.title || book.theme} maxLength={100} /></label>
        <label>Owner<input name="owner" defaultValue={planOwner} maxLength={120} /></label>
        <label>Due date<input name="due" type="date" defaultValue={saved.due} /></label>
        <label>Target concern share (%)<input name="target" type="number" min="0" max="100" step=".1" defaultValue={saved.target} /></label>
        <label>Business measure<input name="measure" defaultValue={saved.measure?.label} maxLength={120} /></label>
        <label>Starting measure<input name="measureBaseline" defaultValue={saved.measure?.baseline} maxLength={80} /></label>
        <label>Follow-up measure<input name="measureFollowUp" defaultValue={saved.measure?.followUp} maxLength={80} /></label>
        <FormButton>Save plan</FormButton>
      </form>
    </details>
    {!!saved.knowledge?.length && <details className={styles.planEdit}><summary>Operating guidance used for this plan</summary>
      <SavedSources sources={saved.knowledge} />
    </details>}
    <div className={styles.inset}>
      <h3>{book.theme} concerns</h3>
      <div className={styles.metrics}><div><strong>{percent(share(baselineConcern,baselineTotal))}</strong><p>Starting share</p></div>
        <div><strong>{saved.target === undefined ? '—' : percent(saved.target)}</strong><p>Target share or lower</p></div></div>
      <EvidenceLink scope={scope} query={baseline}>
        {baselineConcern} of {baselineTotal} responses {saved.concerns === undefined ? 'mentioned this theme' : 'raised this concern'}
      </EvidenceLink>
    </div>
    <section className={styles.section}><div className={styles.cardHeader}><div><h2>Action checklist</h2><p>Open a step for instructions and an owner.</p></div><small>{done} of 4 complete</small></div>
      <ul className={styles.checklist}>{planSteps(book).map((step,index) => {
        const state = saved.steps?.[step.key]
        const ownerId=state ? state.ownerId : saved.ownerId
        const storedName=state ? state.owner : planOwner
        const byName=people.filter(person=>person.display_name===storedName || (storedName==='Workspace owner' && person.is_workspace_owner))
        const assigned=ownerId ? people.find(person=>person.id===ownerId) : byName.length===1 ? byName[0] : undefined
        const owner=assigned?.display_name ?? storedName
        return <li key={step.key} className={styles.stepCard}><details className={styles.step}><summary>
          <span className={styles.stepStatus} data-complete={Boolean(state?.done)} aria-hidden="true">
            {state?.done ? <svg viewBox="0 0 16 16" fill="none" stroke="currentColor"><path d="m3 8 3 3 7-7" /></svg> : index+1}
          </span>
          <span className={styles.stepTitle}><strong>{step.title}</strong>
            <small>{state?.done ? 'Complete' : 'Open'}{owner ? ' · ' + owner : ''}</small>
          </span>
          <svg className={styles.stepChevron} viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
        </summary>
          <div className={styles.stepBody}>
            <div className={styles.stepGuidance}>
              {step.key==='evidence' && <>
                <GuidanceGroup heading="Start with the linked feedback"
                  link={<EvidenceLink scope={scope} query={baseline}>Open starting feedback</EvidenceLink>}>
                  <li>{book.snapshot.evidence.length ? 'Read the examples below or open the original responses for this location.' : 'Open the original responses for this location.'}</li>
                </GuidanceGroup>
                {(book.snapshot.evidence ?? []).length>0 && <ul className={styles.stepEvidence} aria-label="Supporting feedback examples">
                  {book.snapshot.evidence.slice(0,3).map(item=>
                    <li key={item.id}><EvidenceLink scope={scope} query={{...baseline,theme:undefined,polarity:undefined,entry:item.id}}>
                      {item.source === 'yelp' ? 'Open demo response from ' : 'Open response from '}{item.originalReviewDate ?? dateLabel(item.at,book.snapshot.timezone)}
                    </EvidenceLink><CitationButton citation={{type:"feedback",id:item.id}}>Inspect source</CitationButton></li>)}
                </ul>}
                <GuidanceGroup heading="Find what repeats">
                  <li>Look for a shared time, place, or part of the customer experience. A one-line note about the pattern is enough.</li>
                </GuidanceGroup>
              </>}
              {step.key==='action' && <>
                <div className={styles.stepRecommendation}><h3>Suggested action</h3><p>{step.instruction}</p></div>
                <GuidanceGroup heading="Choose one change to try">
                  <li>{suggestedAction ? 'Use the suggestion as a starting point. Add it to your notes in one click and narrow it to one change the team can try.' : 'Choose one change the team can try and add it to your notes.'}</li>
                  <li>Add a start date if the team needs one.</li>
                </GuidanceGroup>
                <GuidanceGroup heading="Give it an owner"
                  link={<DashboardPanelLink className={styles.textLink} href="/dashboard/team">Open Team directory →</DashboardPanelLink>}>
                  <li>Use <strong>Assigned to</strong> below to confirm who will try the change and report back.{saved.due && <> The plan is due <strong>{dateLabel(saved.due)}</strong>.</>}</li>
                </GuidanceGroup>
                <GuidanceGroup heading="Use the starting numbers">
                  <li>{baselineTotal>0 ? <>Replova has already saved the baseline of <strong>{baselineConcern} of {baselineTotal} responses</strong>{saved.concerns === undefined ? ' mentioning this theme' : ' raising this concern'}.</> : 'Use the follow-up feedback to start tracking this concern as responses come in.'}</li>
                  {saved.measure && <li>Also track <strong>{saved.measure.label}</strong>{saved.measure.baseline && <>, starting at <strong>{saved.measure.baseline}</strong></>}.</li>}
                </GuidanceGroup>
              </>}
              {step.key==='check' && <>
                <GuidanceGroup heading="Check that the change is in use">
                  <li>Ask the assignee what they tried. Record one observation from a similar day or shift.</li>
                </GuidanceGroup>
                <GuidanceGroup heading="Look for the same concern"
                  link={<EvidenceLink scope={scope} query={followUp}>Open follow-up feedback</EvidenceLink>}>
                  <li>Review feedback from <strong>{followUpDates}</strong>. Note whether the same concern is showing up.</li>
                  <li>If there are only a few responses, keep collecting feedback before drawing a conclusion.</li>
                </GuidanceGroup>
              </>}
              {step.key==='measure' && <>
                <GuidanceGroup heading="Compare the results"
                  link={<a className={styles.textLink} href="#playbook-outcome">Go to the outcome comparison →</a>}>
                  <li>Use Replova’s side-by-side comparison to see how often customers raised the concern.{saved.target !== undefined && <> The target is <strong>{percent(saved.target)} or lower</strong>.</>}</li>
                  {saved.measure && <li>Add the follow-up value for <strong>{saved.measure.label}</strong> in <a className={styles.textLink} href="#playbook-plan-settings">plan settings</a>.</li>}
                </GuidanceGroup>
                <GuidanceGroup heading="Decide what happens next">
                  <li>Keep, adjust, or stop the change. A short reason in the notes gives the team a record for next time.</li>
                  <li>Mark this step complete once the team agrees on what to do.</li>
                </GuidanceGroup>
              </>}
            </div>
          <form action={updateDashboardPlan.bind(null,book.id,query)} className={styles.stepForm}>
            <input type="hidden" name="step" value={step.key} />
            <input type="hidden" name="version" value={saved.version ?? 0} />
            <PlaybookStepNotes key={state?.note ?? ''} note={state?.note} placeholder={notePlaceholders[step.key]}
              suggestion={step.key==='action' ? suggestedAction : undefined} />
            <PlaybookAssignee key={saved.version ?? 0} value={assigned?.id ?? (owner ? 'legacy' : '')}
              options={owner && !assigned ? [['legacy',owner+' (previous assignment)'],...teamOptions] : teamOptions} />
            <div className={styles.stepActions}>
              <label><input type="checkbox" name="done" value="1" defaultChecked={state?.done} /> Mark complete</label>
              <FormButton primary overlay="Saving step…">Save step</FormButton>
            </div>
          </form></div>
        </details></li>
      })}</ul>
    </section>
    <section id="playbook-outcome" className={styles.section}><h2>Measure the outcome</h2>
      <p>Compare {dateLabel(followStart)}–{dateLabel(followEnd)} with the starting period, {dateLabel(baselineStart)}–{dateLabel(baselineEnd)}.</p>
      {historicalBaseline && <p>The baseline is a historical demo sample. Treat changes in concern share as directional when the follow-up uses a different feedback source or has fewer responses.</p>}
      <dl className={styles.outcome}>
        <div><dt>Starting period</dt><dd>{baselineConcern} of {baselineTotal} responses{baselineTotal>0 && ` (${percent(share(baselineConcern,baselineTotal))})`}</dd></div>
        <div><dt>Follow-up period</dt><dd>{follow ? follow.total ? `${concerns?.total ?? 0} of ${follow.total} responses (${percent(share(concerns?.total ?? 0,follow.total))})` : 'No feedback received' : 'Pending until the period ends'}</dd></div>
        {saved.measure && <div><dt>{saved.measure.label}</dt><dd>{saved.measure.baseline || 'No starting value'} → {saved.measure.followUp || 'Pending'}</dd></div>}
      </dl>
    </section>
  </>
}
