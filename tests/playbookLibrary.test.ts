import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { createDatabase } from './helpers/pilotDatabase'
import { procedureSource } from '../lib/playbookOperating'

test('versioned operating rules survive existing editors, constrain execution and keep historical receipts', async () => {
  const db = await createDatabase(67)
  try {
    const seed = await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8')
    await db.exec(seed)
    await db.exec(seed.replaceAll('7170de00', '8270de00').replaceAll('flow-review@', 'other-flow@'))
    const site = '7170de00-69ce-4280-854c-ba19c7325401',
      actor = site.replace('5401', '5001'),
      other = site.replace('7170de00', '8270de00')
    const w = (
      await db.query<{ workspace_id: string }>('select workspace_id from restaurants where id=$1', [site])
    ).rows[0].workspace_id
    const snap = {
      title: 'Restroom response',
      category: 'Quality Control',
      description: 'Cleanliness reports',
      objective: 'Check repeat reports.',
      status: 'active',
      steps: ['Inspect the reported area.'],
      assigned_person_id: null,
      responsible_role_id: null,
    }
    const operating = {
      site,
      trigger: 'restroom cleanliness',
      method: 'Human task',
      requirements: 'Record the inspected area.',
      restrictions: 'Owner reviews the result.',
      conflict: '',
    }
    const create = (data: unknown) =>
      db.query<{ id: string }>('select playbook_create_procedure($1,$2,$3::jsonb,$4) id', [
        w,
        actor,
        JSON.stringify(data),
        'Owner approved response',
      ])
    await assert.rejects(
      create({ ...snap, operating: { ...operating, site: other } }),
      /Invalid operating rules/,
    )
    const id = (await create({ ...snap, operating })).rows[0].id
    const update = (data: unknown, lock: number) =>
      db.query('select playbook_update_procedure($1,$2,$3,$4,$5::jsonb,$6)', [
        w,
        id,
        lock,
        actor,
        JSON.stringify(data),
        'Review procedure steps',
      ])
    const src = procedureSource({ ...snap, id, current_version: 1, operating }, ['area'])
    assert.match(src.detail, /Human task/)
    assert.equal(src.version, 1)
    let action = randomUUID()
    const draft = {
      title: 'Inspect restroom',
      problem: 'Repeated restroom complaints',
      steps: 'Inspect the reported area and log observations.',
      impact: 'Fewer recurring concerns.',
      success: 'Check the following sample.',
      priority: 'High',
      method: 'Create internal task',
      days: 7,
      person: '',
      due: '',
    }
    const change = (op: string, rev: number, p = draft) =>
      db.query('select corrective_change($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
        action,
        site,
        actor,
        rev,
        op,
        JSON.stringify(p),
        JSON.stringify({ kind: 'Procedure', label: snap.title, procedure: id }),
        JSON.stringify([src]),
        'Reviewed evidence',
      ])
    await change('create', 0)
    await change('submit', 1)
    await assert.rejects(change('approve', 2), /Playbook review required/)
    await change('edit', 2, { ...draft, method: 'Human task' })
    await change('submit', 3)
    await change('approve', 4)
    await change('start', 5)
    await change('complete', 6)
    await update({ ...snap, title: 'Revised restroom response' }, 1)
    const rules = (
      await db.query<{ operating: typeof operating }>('select operating from playbook_library where id=$1', [
        id,
      ])
    ).rows[0].operating
    assert.deepEqual(rules, operating)
    await assert.rejects(update(snap, 1), /playbook_procedure_conflict/)
    const completed = action
    action = randomUUID()
    await change('create', 0, { ...draft, method: 'Human task' })
    await change('submit', 1)
    await assert.rejects(change('approve', 2), /Playbook review required/)
    await update({ ...snap, operating: { ...operating, conflict: 'Resolve applicable policy.' } }, 2)
    src.version = 3
    action = randomUUID()
    await change('create', 0, { ...draft, method: 'Human task' })
    await change('submit', 1)
    await assert.rejects(change('approve', 2), /Playbook review required/)
    const captured = '2026-11-18T18:00:00.000Z'
    await db.query(
      "insert into issue_playbooks(location_id,quarter_start,theme,snapshot,dashboard_plan) values ($1,'2026-10-01','Restroom cleanliness','{}',$2)",
      [site, JSON.stringify({ knowledgeCapturedAt: captured, knowledge: [{ ...src, version: 1 }] })],
    )
    await update({ ...snap, status: 'archived' }, 3)
    const usage = async (user: string) =>
      (
        await db.query<{ version: number; detail: string; record_id: string; kind: string; used_at: Date }>('select * from playbook_usage($1,$2,$3)', [
          w,
          user,
          id,
        ])
      ).rows
    const records = await usage(actor)
    const receipt = records.find((r) => r.record_id === completed)!
    assert.equal(receipt.version, 1)
    assert.match(receipt.detail, /Completed/)
    const workflow = records.find((r) => r.kind === 'Workflow')!
    assert.equal(workflow.version, 1)
    assert.equal(new Date(workflow.used_at).toISOString(), captured)
    assert.equal((await usage(actor.replace('7170de00', '8270de00'))).length, 0)
    await db.exec('set role authenticated')
    await assert.rejects(db.query('select * from playbook_library'), /permission denied/)
    await assert.rejects(usage(actor), /permission denied/)
  } finally {
    await db.close()
  }
})
