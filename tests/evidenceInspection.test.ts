import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { createDatabase } from './helpers/pilotDatabase'
import { findingsFor } from '../lib/evidenceFindings'
import { validCitation, citationFromHref, citedIndices, sourceCitation, sourceReceipt, type Citation } from '../lib/citations'

test('citation selectors accept only recognized source identities, versions and real calendar dates', () => {
  const id = randomUUID()
  const source={kind:'Feedback' as const,label:'Submission',sourceId:id,detail:'Original content',passage:'Original content',href:'/dashboard/feedback?entry='+id,citation:{type:'feedback' as const,id}}
  assert.equal(sourceCitation({...source,sourceId:randomUUID()}),undefined)
  assert.equal(sourceCitation({...source,kind:'Procedure'}),undefined)
  assert.ok(!JSON.stringify(sourceReceipt(source)).includes('Original content'))
  assert.equal(citationFromHref('https://example.com/dashboard/feedback?entry=' + id), undefined)
  assert.equal(citationFromHref('/dashboard/knowledge/' + id + '?version=-1'), undefined)
  assert.equal(
    validCitation({ type: 'metric', id: 'ratings', start: '2026-02-30', end: '2026-03-01' }),
    false,
  )
  assert.equal(validCitation({ type: 'feedback', id: 'invented' }), false)
  assert.deepEqual(
    citedIndices('[S1] [S5] [S0] [S1]', [
      { kind: 'Feedback', label: 'Original', detail: '', href: '/dashboard/feedback?entry=' + id },
    ]),
    [1],
  )
})

test('finding receipts bind claim ranges to retrieved ordinals and label uncertainty', () => {
  const id = randomUUID(),
    sources = [
      {
        kind: 'Feedback' as const,
        label: 'Submission',
        detail: 'The restroom was dirty.',
        href: '/dashboard/feedback?entry=' + id,
      },
    ]
  const answer =
    'The restroom was dirty. [S1]\n\n**Unverified hypotheses**\n- Coverage may have changed. [S98]\n\n**Missing information**\n- No schedule is available.'
  const findings = findingsFor(answer, sources)
  assert.deepEqual(
    findings.map((f) => f.kind),
    ['Reported observation', 'Unverified hypothesis', 'Missing information'],
  )
  assert.deepEqual(
    findings.map((f) => f.sources),
    [[1], [], []],
  )
  assert.match(answer.slice(findings[1].start, findings[1].end), /Coverage/)
})

test('inspection resolves retrieved records and exact versions only inside the active owner and location scope', async () => {
  const db = await createDatabase(68)
  try {
    const seed = await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8')
    await db.exec(seed)
    await db.exec(seed.replaceAll('7170de00', '8270de00').replaceAll('flow-review@', 'other-flow@'))
    const location = '7170de00-69ce-4280-854c-ba19c7325401',
      actor = location.replace('5401', '5001'),
      other = location.replace('7170de00', '8270de00')
    const workspace = (
      await db.query<{ workspace_id: string }>('select workspace_id from restaurants where id=$1', [location])
    ).rows[0].workspace_id
    type Row = {
      slot: number
      title: string
      body: string
      metadata: Record<string, unknown>
      original: string
    }
    const inspect = async (refs: unknown[], user = actor) =>
      (
        await db.query<Row>('select * from inspect_evidence($1,$2,$3)', [
          workspace,
          user,
          JSON.stringify(refs),
        ])
      ).rows
    const feedback: Citation = { type: 'feedback', id: location.replace('5401', '5603'), location }
    const [original] = await inspect([feedback])
    assert.equal(original.metadata.Rating, '2/5')
    assert.match(original.body, /odor/)
    assert.equal((await inspect([feedback], actor.replace('7170de00', '8270de00'))).length, 0)
    assert.equal(
      (
        await inspect([
          { ...feedback, id: randomUUID() },
          { ...feedback, workspace: randomUUID() },
          { ...feedback, location: other },
          { ...feedback, id: feedback.id.replace('7170de00', '8270de00') },
        ])
      ).length,
      0,
    )
    const add = async (id: string | null, v: number, body: string, status = 'Approved') =>
      (
        await db.query<{ id: string }>(
          "select save_operating_knowledge($1,$2,$3,$4,$5,'Inspection policy','cleanliness','Policy',$6,'Manual entry',$7,current_date,null) id",
          [id, v, workspace, actor, location, body, status],
        )
      ).rows[0].id
    const policy = await add(null, 0, 'Use the daily inspection log.')
    await add(policy, 1, 'Use the hourly inspection log.')
    await add(null, 0, 'Use a separate inspection log.')
    const versions = await inspect([1, 2, 9].map((version) => ({ type: 'knowledge', id: policy, version })))
    assert.equal(versions.length, 2)
    assert.equal(versions[0].body, 'Use the daily inspection log.')
    assert.equal(versions[1].metadata['Conflicting current guidance'], true)
    const metric = { type: 'metric', id: 'ratings', location, start: '2026-11-12', end: '2026-11-13' }
    assert.match((await inspect([metric]))[0].body, /9 responses/)
    const proc = (
      await db.query<{ id: string }>('select playbook_create_procedure($1,$2,$3,$4) id', [
        workspace,
        actor,
        JSON.stringify({
          title: 'Inspection steps',
          category: 'Quality Control',
          objective: 'Inspect documented areas',
          description: '',
          steps: ['Check the record.'],
          status: 'active',
          basis:{sources:[{detail:'Historical excerpt'}]},
        }),
        'Owner review',
      ])
    ).rows[0].id
    assert.match((await inspect([{ type: 'procedure', id: proc, version: 1 }]))[0].body, /Check the record/)
    const review = randomUUID()
    await db.query(
      "insert into reviews(id,restaurant_id,rating,review_text,review_timestamp) values($1,$2,4,'Synthetic review',1794506400000)",
      [review, location],
    )
    assert.equal((await inspect([{ type: 'review', id: review }]))[0].body, 'Synthetic review')
    const conversation = randomUUID(),
      turn = randomUUID()
    await db.query(
      "insert into assistant_conversations(id,user_id,workspace_id,title,location_ids,location_id,start_day,end_day,focus) values($1,$2,$3,'Synthetic investigation',array[$4::uuid],$4,'2026-11-12','2026-11-13','auto')",
      [conversation, actor, workspace, location],
    )
    await db.query(
      "insert into assistant_turns(id,conversation_id,question,status,answer,evidence,lease) values($1,$2,'Inspect feedback','complete','Historical interpretation',$3,gen_random_uuid())",
      [turn, conversation, JSON.stringify({ metrics: [{ label: 'Responses', current: 9, previous: 0 }] })],
    )
    const run = { type: 'investigation', id: turn }
    assert.equal((await inspect([run]))[0].title, 'Synthetic investigation')
    assert.match((await inspect([{ type: 'turn-metrics', id: turn }]))[0].body, /selected 9/)
    assert.equal((await inspect([run], actor.replace('7170de00', '8270de00'))).length, 0)
    await db.query('update assistant_conversations set archived=true where id=$1', [conversation])
    assert.equal((await inspect([run])).length, 0)
    const workflow = randomUUID()
    await db.query(
      "insert into issue_playbooks(id,location_id,quarter_start,theme,snapshot) values($1,$2,'2026-10-01','Cleanliness','{}')",
      [workflow, location],
    )
    await db.query(
      'insert into issue_activity(run_id,revision,detail) values($1,1,\'{"status":"Owner reviewed"}\'),($1,2,\'{"status":"Completed"}\')',
      [workflow],
    )
    assert.equal((await inspect([{ type: 'workflow', id: workflow, version: 1 }]))[0].body, 'Owner reviewed')
    await db.query('update issue_playbooks set archived_at=now() where id=$1', [workflow])
    assert.equal((await inspect([{ type: 'workflow', id: workflow, version: 1 }])).length, 0)
    const action = randomUUID()
    await db.query(
      "insert into corrective_actions(id,location_id,origin,sources,proposal) values($1,$2,'{}','[]','{}')",
      [action, location],
    )
    await db.query(
      "insert into corrective_action_events(action_id,actor,revision,operation,stage,note,proposal) values($1,$2,1,'create','Draft','Review before starting',$3)",
      [action, actor, JSON.stringify({ title: 'Inspection action', steps: 'Inspect the reported area.' })],
    )
    assert.equal((await inspect([{ type: 'action', id: action, version: 1 }]))[0].metadata.Stage, 'Draft')
    assert.equal((await inspect([{ type: 'action', id: action, version: 2 }])).length, 0)
    await db.query('delete from tap_feedback where id=$1', [feedback.id])
    assert.equal((await inspect([feedback])).length, 0)
    await db.query('update restaurants set active=false where id=$1', [location])
    assert.equal((await inspect([{ type: 'knowledge', id: policy, version: 1 }, metric])).length, 0)
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[actor])
    await db.exec('set role authenticated')
    assert.equal((await db.query('select snapshot from playbook_versions where procedure_id=$1',[proc])).rows.length,0)
    await assert.rejects(inspect([feedback]), /permission denied/)
  } finally {
    await db.close()
  }
})
