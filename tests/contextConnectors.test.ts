import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabase } from './helpers/pilotDatabase'
import { gmailText, matchingPassage, searchTerms } from '../lib/contextConnectorText'
import { validCitation } from '../lib/citations'

test('selected Gmail extraction keeps one message body and ignores attachments and quoted HTML replies', () => {
  const data = (value: string) => ({ data: Buffer.from(value).toString('base64url') })
  const html = { mimeType: 'text/html', body: data('<p>Arrival code <b>amber</b>.</p><blockquote>old code</blockquote><a href="https://private.invalid/file">read here</a>') }
  const plain = { mimeType: 'text/plain', body: data('Arrival code AMBER.') }
  assert.equal(gmailText({
    mimeType: 'multipart/mixed', parts: [
      { mimeType: 'multipart/alternative', parts: [html, plain] },
      { mimeType: 'text/plain', filename: 'attachment.txt', body: data('attachment secret') },
      { mimeType: 'text/plain', body: { attachmentId: 'inline' } },
      { mimeType: 'message/rfc822', parts: [plain] },
    ],
  }), 'Arrival code AMBER.')
  assert.match(gmailText(html), /Arrival code amber/)
  assert.doesNotMatch(gmailText(html), /private\.invalid|old code/)
  assert.match(matchingPassage('Notes '.repeat(1000) + 'Arrival code AMBER.', searchTerms('What is the arrival code?')), /AMBER/)
})

test('connector consent, scoped retrieval, revisions, removal and pending action execution', async () => {
  const db = await createDatabase(75)
  try {
    const seed = (await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8'))
      .replace('provision_replova_account_workspace(', 'provision_replova_account_workspace_internal(')
    await db.exec(seed)
    await db.exec(seed.replaceAll('7170de00', '8270de00').replaceAll('flow-review@', 'other-flow@'))
    const location = '7170de00-69ce-4280-854c-ba19c7325401'
    const owner = location.replace('5401', '5001')
    const foreign = owner.replace('7170de00', '8270de00')
    const workspaceFor = async (site: string) =>
      (await db.query<{ workspace_id: string }>('select workspace_id from restaurants where id=$1', [site])).rows[0].workspace_id
    const workspace = await workspaceFor(location)
    const other = await workspaceFor(location.replace('7170de00', '8270de00'))
    const grant = (purpose: string, digest: string, payload: object, w: string | null = workspace) =>
      db.query('insert into context_consents(digest,workspace_id,actor,purpose,payload) values($1,$2,$3,$4,$5)', [digest, w, owner, purpose, JSON.stringify(payload)])
    const oauth = (w: string, actor: string, consent: string) =>
      db.query<{ saved: boolean }>("select context_update_drive($1,$2,$3,'google-demo','owner@gmail.com','fixture-ciphertext') saved", [w, actor, consent])
    const search = (w: string, actor: string, term: string) =>
      db.query<{ id: string; external_id: string; body: string; digest: string }>('select id,external_id,body,digest from context_search($1,$2,array[$3])', [w, actor, term])
    const count = async (table: 'context_sources' | 'playbook_tasks') =>
      (await db.query<{ n: number }>('select count(*)::int n from ' + table)).rows[0].n

    await grant('oauth', 'canceled', { connection: null, generation: null })
    await db.query("delete from context_consents where digest='canceled'")
    assert.equal((await oauth(workspace, owner, 'canceled')).rows[0].saved, false)
    await grant('oauth', 'initial', { connection: null, generation: null })
    assert.equal((await oauth(other, foreign, 'initial')).rows[0].saved, false)
    assert.equal((await oauth(workspace, foreign, 'initial')).rows[0].saved, false)
    assert.equal((await oauth(workspace, owner, 'initial')).rows[0].saved, true)
    assert.equal((await oauth(workspace, owner, 'initial')).rows[0].saved, false)
    assert.equal(await count('context_sources'), 0)
    const connection = (await db.query<{ id: string; generation: string }>('select id,generation from context_drive_connections')).rows[0]
    await grant('picker', 'selection', {
      connection: connection.id, generation: connection.generation, files: [{ id: 'selected_doc', title: 'Opening handbook' }],
    })
    assert.equal((await db.query<{ added: number }>("select context_select_drive($1,$2,'selection') added", [workspace, foreign])).rows[0].added, 0)
    assert.equal((await db.query<{ added: number }>("select context_select_drive($1,$2,'selection') added", [workspace, owner])).rows[0].added, 1)
    assert.equal((await db.query<{ added: number }>("select context_select_drive($1,$2,'selection') added", [workspace, owner])).rows[0].added, 0)
    const claimed = (await db.query<{ id: string; external_id: string; lease: string }>('select * from context_claim($1)', [workspace])).rows
    assert.deepEqual(claimed.map(row => row.external_id), ['selected_doc'])
    assert.equal((await db.query('select * from context_claim($1)', [workspace])).rows.length, 0)
    const id = claimed[0].id
    const original = 'a'.repeat(64), edited = 'b'.repeat(64)
    const ready = (revision: string, body: string, digest: string) => db.query(
      "update context_sources set status='ready',body=$2,revision=$3,digest=$4,synced_at=now() where id=$1",
      [id, body, revision, digest],
    )
    await ready('1', 'The arrival code is Persimmon.', original)
    assert.deepEqual((await search(workspace, owner, 'arrival')).rows.map(row => row.body), ['The arrival code is Persimmon.'])
    assert.equal((await search(workspace, owner, 'unselectedquartz')).rows.length, 0)
    assert.equal((await search(other, foreign, 'arrival')).rows.length, 0)
    assert.equal((await search(workspace, foreign, 'arrival')).rows.length, 0)
    assert.equal((await search(other, owner, 'arrival')).rows.length, 0)
    await db.exec('set role authenticated')
    await assert.rejects(search(workspace, owner, 'arrival'), /permission denied/)
    await assert.rejects(db.query('select credential from context_drive_connections'), /permission denied/)
    await assert.rejects(db.query('select body from context_sources'), /permission denied/)
    await db.exec('reset role')

    const action = randomUUID()
    const citation = { type: 'connector', id, workspace, digest: original }
    assert.ok(validCitation(citation))
    const proposal = { title: 'Check the opening handbook', problem: 'Arrival timing', steps: 'Compare opening instructions with the source.',
      success: 'Document the result', impact: 'Consistent opening steps', priority: 'Normal', days: 7, method: 'Create internal task' }
    const change = (op: string, rev: number) => db.query(
      "select corrective_change($1,$2,$3,$4,$5,$6,'{\"kind\":\"Manual\"}',$7)", [
        action, location, owner, rev, op, JSON.stringify(proposal), JSON.stringify([{ kind: 'Connector', citation }]),
      ],
    )
    await change('create', 0)
    await change('submit', 1)
    await change('approve', 2)
    const feedback = (await db.query<{ id: string }>('select id from tap_feedback where location_id=$1 limit 1', [location])).rows[0].id
    const dashboard = (await db.query<{ id: string }>(
      "select dashboard_case_action($1,$2,$3,$4,'investigate',0,'','') id", [workspace, owner, location, feedback],
    )).rows[0].id
    await grant('case-draft', 'case-consent', { issue: dashboard, version: 0, refs: [citation] })
    assert.equal((await db.query<{ id: string }>(
      "select context_apply_case_draft($1,$2,$3,$4,0,'case-consent','Check the opening code.','This week') id",
      [workspace,owner,location,dashboard],
    )).rows[0].id, dashboard)
    const before = await count('playbook_tasks')
    await ready('2', 'The arrival code is Juniper.', edited)
    assert.equal((await search(workspace, owner, 'persimmon')).rows.length, 0)
    assert.equal((await search(workspace, owner, 'juniper')).rows[0].digest, edited)
    await assert.rejects(change('start', 3), /Connector source changed/)
    await assert.rejects(db.query(
      "select dashboard_case_action($1,$2,$3,$4,'approve',1,'','')",
      [workspace, owner, location, dashboard],
    ), /Connector source changed/)
    assert.equal((await db.query('select * from dashboard_internal_tasks where issue_id=$1',[dashboard])).rows.length, 0)
    await db.query('delete from context_sources where id=$1', [id])
    await assert.rejects(change('start', 3), /Connector source changed/)
    assert.equal(await count('playbook_tasks'), before)
    assert.equal((await db.query<{ stage: string }>('select stage from corrective_actions where id=$1',[action])).rows[0].stage, 'Approved')
    assert.equal((await search(workspace, owner, 'juniper')).rows.length, 0)

    const snapshot = {
      eventId: 'picked', externalId: 'picked', title: 'Delivery window', sender: 'sender@example.invalid',
      origin: 'owner@gmail.com', date: '2026-12-05', revision: 'snapshot', digest: original, body: 'The delivery window code is Cobalt.',
    }
    const share = (consent: string, eventId: string, target = workspace) =>
      db.query<{ saved: boolean }>("select context_save_gmail($1,$2,$3,'google-demo',$4) saved", [
        target, owner, consent, JSON.stringify({ ...snapshot, eventId }),
      ])
    await grant('gmail', 'wrong-message', { subject: 'google-demo', message: 'picked' }, null)
    assert.equal((await share('wrong-message', 'different')).rows[0].saved, false)
    assert.equal((await share('wrong-message', 'picked', other)).rows[0].saved, false)
    for (const consent of ['gmail-first', 'gmail-repeat']) {
      await grant('gmail', consent, { subject: 'google-demo', message: 'picked' }, null)
      assert.equal((await share(consent, 'picked')).rows[0].saved, true)
      assert.equal((await share(consent, 'picked')).rows[0].saved, false)
    }
    assert.equal(await count('context_sources'), 1)
    assert.equal((await search(workspace, owner, 'cobalt')).rows[0].external_id, 'picked')
    assert.equal((await search(other, foreign, 'cobalt')).rows.length, 0)
    await db.query(
      "insert into context_sources(workspace_id,provider,account_subject,external_id,title,body,status,digest,synced_at) values($1,'gmail','other-google','foreign-message','Other workspace memo','An independent marigold fact.','ready',$2,now())",
      [other, original],
    )
    assert.equal((await search(other, foreign, 'marigold')).rows.length, 1)
    assert.equal((await search(workspace, owner, 'marigold')).rows.length, 0)
    assert.equal((await search(other, owner, 'marigold')).rows.length, 0)
    await db.query("delete from context_sources where provider='gmail'")
    assert.equal((await search(workspace, owner, 'cobalt')).rows.length, 0)

    await grant('picker', 'next-selection', { connection: connection.id, generation: connection.generation,
      files: [{ id: 'replacement_doc', title: 'Replacement' }] })
    await db.query("select context_select_drive($1,$2,'next-selection')", [workspace, owner])
    await db.query('select context_expire_drive($1,$2)', [workspace, randomUUID()])
    assert.equal((await db.query<{ expired: boolean }>('select expired from context_drive_connections')).rows[0].expired, false)
    await db.query('select context_expire_drive($1,$2)', [workspace, connection.generation])
    assert.equal((await db.query<{ status: string; body: string | null }>('select status,body from context_sources')).rows[0].status, 'unavailable')
    assert.equal((await db.query('select * from context_claim($1)', [workspace])).rows.length, 0)
    await db.query('select context_disconnect_drive($1,$2)', [workspace, owner])
    assert.equal(await count('context_sources'), 0)
  } finally {
    await db.close()
  }
})
