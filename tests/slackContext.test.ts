import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { slackBlock, slackMessages, slackReceipt } from '../lib/slackMessages'
import { createDatabase } from './helpers/pilotDatabase'

test('selected Slack history filters bot content and finds only a matching delivery receipt', () => {
  const ts = '1796651234.000100'
  const id = randomUUID()
  const human = { ts, text: 'Synthetic handoff code Pomegranate 4102' }
  const bot = { ts, text: 'Approved task', bot_id: 'B01', blocks: [slackBlock(id, 'Approved task')] }
  assert.deepEqual(slackMessages([human, bot, { ts: 'invalid', text: 'ignore' }]).map(m => m.body), [human.text])
  assert.equal(slackReceipt({ ok: true, messages: [human, bot] }, id), ts)
  assert.equal(slackReceipt({ ok: true, messages: [human, bot] }, randomUUID()), null)
  assert.equal(slackReceipt({ ok: false, messages: [bot] }, id), null)
})

test('Slack citations, versioned channel approval, and delivery claims are workspace scoped', async () => {
  const db = await createDatabase(78)
  try {
    const seed = (await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8'))
      .replace('provision_replova_account_workspace(', 'provision_replova_account_workspace_internal(')
    await db.exec(seed)
    await db.exec(seed.replaceAll('7170de00', '8270de00').replaceAll('flow-review@', 'other-flow@'))
    const site = '7170de00-69ce-4280-854c-ba19c7325401'
    const owner = site.replace('5401', '5001')
    const foreign = owner.replace('7170de00', '8270de00')
    const workspaceAt = async (id: string) => (await db.query<{ workspace_id: string }>(
      'select workspace_id from restaurants where id=$1', [id])).rows[0].workspace_id
    const w = await workspaceAt(site)
    const other = await workspaceAt(site.replace('7170de00', '8270de00'))
    const grant = randomUUID()
    await db.query("insert into dashboard_slack_sources(workspace_id,location_id,version,channel_id,channel_name,team_name,team_id,token) values ($1,$2,$3,'C123','#replova-test','Test','T123','opaque')", [w, site, grant])
    await db.query('update restaurants set active=true where id=$1', [site])
    const messages = slackMessages([{ ts: '1796651234.000100', text: 'Synthetic handoff code Pomegranate 4102' }])
    const sync = async (actor: string, input = messages) => (await db.query<{ ok: boolean }>(
      'select context_slack_sync($1,$2,$3,$4,$5) ok', [w, actor, site, grant, JSON.stringify(input)])).rows[0].ok
    assert.equal(await sync(foreign), false)
    assert.equal(await sync(owner), true)
    const retrieve = (workspace: string, actor: string) => db.query<{ id: string; digest: string }>(
      "select id,digest from context_search($1,$2,array['pomegranate'])", [workspace, actor])
    assert.equal((await retrieve(w, foreign)).rows.length, 0)
    assert.equal((await retrieve(other, foreign)).rows.length, 0)
    const [source] = (await retrieve(w, owner)).rows
    assert.ok(source)
    await sync(owner)
    assert.deepEqual((await retrieve(w, owner)).rows, [source])
    const ref = { ...source, workspace: w, type: 'connector' }
    const items = (await db.query<{ id: string }>(
      'select id from tap_feedback where location_id=$1 and not is_test limit 2', [site])).rows
    assert.equal(items.length, 2)
    const approve = async (feedback: string, prepared = false) => {
      const issue = randomUUID()
      await db.query("insert into dashboard_cases(id,location_id,feedback_id,title,instruction,stage,context_dependencies) values ($1,$2,$3,'Test','Approved test task','plan',$4)",
        [issue, site, feedback, JSON.stringify([ref])])
      if (prepared) {
        const plan = {kind:'slack', grant, channel:'#replova-test', followUp:'Verify the counter was checked.'}
        const drafted = await db.query<{ id: string }>('select dashboard_save_prepared_plan($1,$2,$3,$4,0,$5,$6,$7,$8) id',
          [w, owner, site, issue, 'Approved test task', 'Next handoff', JSON.stringify(plan), JSON.stringify([ref])])
        assert.equal(drafted.rows[0].id, issue)
        assert.equal((await db.query('select * from dashboard_internal_tasks where issue_id=$1', [issue])).rows.length, 0)
        await assert.rejects(db.query("select dashboard_case_action($1,$2,$3,$4,'approve',1,'','')", [w, owner, site, issue]), /Prepared destination changed/)
      }
      const saved = await db.query<{ id: string }>("select dashboard_case_action($1,$2,$3,$4,'approve-send',$6,$5,'') id",
        [w, owner, site, issue, grant, prepared ? 1 : 0])
      assert.equal(saved.rows[0].id, issue)
      return issue
    }
    const claim = (actor: string, issue: string) => db.query('select * from context_slack_claim($1,$2,$3,$4)', [w, actor, site, issue])
    const first = await approve(items[0].id, true)
    assert.deepEqual((await db.query('select instruction from dashboard_internal_tasks where issue_id=$1', [first])).rows,
      [{instruction:'After Slack delivery to #replova-test: Verify the counter was checked.'}])
    assert.equal((await claim(foreign, first)).rows.length, 0)
    assert.deepEqual((await claim(owner, first)).rows, [{ token:'opaque', channel:'C123', instruction:'Approved test task' }])
    assert.equal((await claim(owner, first)).rows.length, 0)
    await db.query("update dashboard_deliveries set status='uncertain' where issue_id=$1", [first])
    assert.equal((await claim(owner, first)).rows.length, 0)
    const second = await approve(items[1].id)
    await db.query('delete from dashboard_slack_sources where workspace_id=$1 and version=$2', [w, grant])
    assert.equal((await retrieve(w, owner)).rows.length, 0)
    assert.equal((await claim(owner, second)).rows.length, 0)
    await assert.rejects(db.query('select context_lock_refs($1,$2)', [w, JSON.stringify([ref])]), /Connector source changed/)
  } finally {
    await db.close()
  }
})
