import Link from 'next/link'
import { workspaceScope, dashboardUrl } from '@/lib/workspaceFeedback'
import { employeeFeedbackUrl, employeeReviews, teamDirectory, teamHierarchySettings, teamOptions, teamStats } from '@/lib/workspaceTeam'
import { membersByAuthority, orderTitleOptions } from '@/lib/teamHierarchy'
import { Card, Empty, Select, ViewFilters, styles as workspace } from '@/components/dashboard/workspace/ViewParts'
import type { Query } from '@/lib/pilot/feedback'
import { TeamEditor } from './TeamEditor'
import { TeamOptions } from './TeamOptions'
import styles from './Team.module.css'

export default async function TeamPage({searchParams}: {searchParams:Promise<Query>}) {
  const query=await searchParams
  const scope=await workspaceScope({...query,location:'all'})
  const [people,counts,catalog,hierarchy]=await Promise.all([teamDirectory(scope,true),teamStats(scope),teamOptions(scope),teamHierarchySettings(scope)])
  const titles=orderTitleOptions(catalog.filter(option=>option.kind==='title'),hierarchy.manual)
  const options=[...catalog.filter(option=>option.kind==='department'),...titles]
  const members=membersByAuthority(people,titles)
  const usage=new Map<string,number>()
  for (const member of members) for (const [kind,name] of [['department',member.department],['title',member.job_title]]) {
    const key=kind+':'+name.trim().toLowerCase()
    usage.set(key,(usage.get(key) ?? 0)+1)
  }
  const stats=new Map(counts.map(row=>[row.id,row]))
  const entries=members.map(member=>({...member,privateCount:Number(stats.get(member.id)?.private_count ?? 0),
    publicCount:Number(stats.get(member.id)?.public_count ?? 0)}))
  const ranking=entries.filter(row=>row.privateCount+row.publicCount>0)
    .sort((a,b)=>b.privateCount+b.publicCount-a.privateCount-a.publicCount)
  const department=query.department
  const search=query.search?.trim().toLowerCase().slice(0,150)
  const filtered=entries.filter(row=>(!department || row.department.trim().toLowerCase()===department.trim().toLowerCase()) &&
    (!search || [row.display_name,row.job_title,row.department].some(value=>value.toLowerCase().includes(search))) &&
    (query.mentions==='yes' ? row.privateCount+row.publicCount>0 : query.mentions==='no' ? row.privateCount+row.publicCount===0 : true))
  const active=members.find(member=>member.id===query.member)
  const roleKey = (name: string) => name.trim().toLowerCase()
  const ownerRole = 'business owner'
  const groups = new Map<string, { title: string; members: typeof filtered }>([
    [ownerRole, { title: 'Business owner', members: [] }],
  ])
  for (const { name } of titles) {
    if (!groups.has(roleKey(name))) groups.set(roleKey(name), { title: name, members: [] })
  }
  for (const member of entries) {
    const key = member.is_workspace_owner ? ownerRole : roleKey(member.job_title)
    if (!groups.has(key)) groups.set(key, { title: member.job_title || 'Unassigned role', members: [] })
  }
  for (const member of filtered) groups.get(member.is_workspace_owner ? ownerRole : roleKey(member.job_title))?.members.push(member)
  const publicReviews=active?await employeeReviews(scope,active.id):[]
  const maximum=ranking[0] ? ranking[0].privateCount+ranking[0].publicCount : 1
  return <div className={workspace.view}>
    <header className={styles.header}><h1>Team</h1><p>Manage your employee directory and see who customers mention.</p></header>
    <div className={styles.columns}>
      <Card title="Employee directory" loading="team-directory" description={members.length ? filtered.length+' of '+members.length+' team members' : 'Add someone to start tracking customer mentions.'}
        controls={<TeamEditor options={options} />}>
        <div className={styles.directoryActions}><TeamOptions options={options} hierarchy={hierarchy}
          usage={Object.fromEntries(options.map(option=>[option.id,usage.get(option.kind+':'+option.name.toLowerCase()) ?? 0]))} /></div>
        <ViewFilters path="/dashboard/team" scope={scope} card="team-directory">
          {active && <input type="hidden" name="member" value={active.id} />}
          <div className={styles.filters}>
            <input type="search" name="search" aria-label="Search employees" placeholder="Search employees" defaultValue={query.search} />
            <Select name="department" label="Department" value={department} options={[
              ['', 'All departments'], ...options.filter(option=>option.kind==='department').map(option=>[option.name,option.name] as [string,string]),
            ]} />
            <Select name="mentions" label="Customer mentions" value={query.mentions}
              options={[[ '', 'All employees'],['yes','With mentions'],['no','No mentions']]} />
          </div>
        </ViewFilters>
        <div className={styles.roleGroups}>{[...groups].map(([key, group]) => <section key={key} className={styles.roleGroup} aria-label={group.title}>
          <header><h3>{group.title}</h3><span>{group.members.length} {group.members.length === 1 ? 'member' : 'members'}</span></header>
          {group.members.length ? <ul className={styles.directory}>{group.members.map(member=><li key={member.id}>
          <article className={styles.memberCard} data-selected={member.id === active?.id}>
            <header>
              <span className={styles.initial} aria-hidden="true">{Array.from(member.display_name.trim())[0]?.toUpperCase()}</span>
              <div>
                <h3><Link className={styles.name} href={dashboardUrl('/dashboard/team',query,{member:member.id})}>{member.display_name}</Link></h3>
                <p>{member.job_title} · {member.department}</p>
              </div>
              <TeamEditor member={member} options={options} />
            </header>
            {member.is_workspace_owner && member.display_name !== 'Workspace owner' && <span className={styles.ownerBadge}>Workspace owner</span>}
            {member.id === active?.id && member.responsibilities && <p className={styles.notes}>{member.responsibilities}</p>}
            <footer><Link href={employeeFeedbackUrl(member.id)}>View private feedback ({member.privateCount})</Link></footer>
          </article>
          </li>)}</ul> : <p className={styles.roleEmpty}>No {search || department || query.mentions ? 'matching ' : ''}members in this role.</p>}
        </section>)}</div>
      </Card>
      <div className={styles.sidebar}><Card title="Customer mentions" description="All time across active workspace locations">
        {ranking.length ? <><div className={styles.legend}><span>Private feedback</span><span>Public reviews</span></div>
        <ol className={styles.chart}>{ranking.slice(0,12).map(row=><li key={row.id}>
          <div><Link href={dashboardUrl('/dashboard/team',query,{member:row.id,search:row.display_name})}>{row.display_name}</Link>
            <strong>{row.privateCount+row.publicCount}</strong></div>
          <div className={styles.track} role="img" aria-label={row.privateCount+' private feedback and '+row.publicCount+' public review mentions'}>
            <span style={{width:(row.privateCount/maximum*100)+'%'}} /><span style={{width:(row.publicCount/maximum*100)+'%'}} />
          </div>
        </li>)}</ol></> : <Empty>No employees have been mentioned in available feedback or reviews.</Empty>}
        <p className={styles.note}>Counts match names in feedback and imported Google reviews. Each response counts once per employee. Shared first names require a full name.</p>
      </Card>
      {active && <div id="employee-profile" className={styles.profileAnchor}><Card title={active.display_name} description={active.job_title+' · '+active.department}>
        {(active.contact_email || active.contact_phone || active.contact_notes) && <dl className={styles.contactDetails}>
          {active.contact_email && <div><dt>Email</dt><dd><a href={'mailto:'+encodeURIComponent(active.contact_email).replace('%40','@')}>{active.contact_email}</a></dd></div>}
          {active.contact_phone && <div><dt>Phone</dt><dd>{active.contact_phone}</dd></div>}
          {active.contact_notes && <div><dt>Contact notes</dt><dd>{active.contact_notes}</dd></div>}
        </dl>}
        <Link href={employeeFeedbackUrl(active.id)}>View all matching private feedback</Link>
        <h3 className={styles.note}>Recent matching Google reviews</h3>
        {publicReviews.length?<ul className={styles.reviews}>{publicReviews.map((review,index)=><li key={index}><strong>{review.rating} / 5</strong>
          <p>{review.comment || 'Rating only'}</p></li>)}</ul>:<Empty>No imported Google reviews mention this employee.</Empty>}
      </Card></div>}</div>
    </div>
  </div>
}
