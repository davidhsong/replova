import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { createDatabase, applyMigration } from './helpers/pilotDatabase'

test('business access provisions only approved invites and preserves existing owners', async () => {
  const db = await createDatabase(54)
  const owner = randomUUID()
  const applicant = randomUUID()
  const other = randomUUID()
  const ownerEmail = 'owner@example.invalid'
  const applicantEmail = 'applicant@example.invalid'
  try {
    await db.query('insert into auth.users(id,email,email_confirmed_at) values ($1,$2,now()),($3,$4,now()),($5,$6,now())',
      [owner, ownerEmail, applicant, applicantEmail, other, 'other@example.invalid'])
    const initial = await db.query<{ account_id: string }>(
      "select * from provision_replova_account_workspace($1,$2,'Existing business')", [owner, ownerEmail])
    const account = initial.rows[0].account_id
    await applyMigration(db, '073_business_access_approval.sql')

    const direct = () => db.query('select * from provision_replova_account_workspace($1,$2,$3)',
      [applicant, applicantEmail, 'Unapproved business'])
    const activate = async (who: string, invite = 'invite-proof') => (
      await db.query<{ workspace: string | null }>('select activate_business_access($1,$2,$3) as workspace', [who, invite, 'growth'])
    ).rows[0].workspace
    assert.equal((await direct()).rows.length, 0)
    assert.equal((await db.query<{ account_id: string }>(
      "select * from provision_replova_account_workspace($1,$2,'Other name')", [owner, ownerEmail])).rows[0].account_id, account)

    await db.query('insert into business_access_applications(applicant_id,email,business_name,business_url,connection,invite_hash,invite_expires_at) ' +
      "values ($1,$2,'Approved listing','https://example.invalid/business','Contact the business owner','invite-proof',now()+interval '1 day')",
    [applicant, applicantEmail])
    assert.equal(await activate(applicant), null)
    await db.exec("update business_access_applications set state='declined'")
    assert.equal(await activate(applicant), null)
    assert.equal((await direct()).rows.length, 0)
    await db.exec("update business_access_applications set state='approved', invite_expires_at=now()-interval '1 second'")
    assert.equal(await activate(applicant), null)
    await db.exec("update business_access_applications set invite_expires_at=now()+interval '1 day'")
    assert.equal((await direct()).rows.length, 0)
    assert.equal(await activate(other), null)
    assert.equal(await activate(applicant, 'wrong-proof'), null)

    await db.exec('set role authenticated')
    await assert.rejects(db.query('select * from business_access_applications'), /permission denied/)
    await assert.rejects(activate(applicant), /permission denied/)
    await assert.rejects(db.query("select provision_replova_account_workspace_internal($1,$2,'Unauthorized','growth')",
      [applicant, applicantEmail]), /permission denied/)
    await db.exec('reset role')
    const activated = await activate(applicant)
    assert.ok(activated)
    assert.equal(await activate(applicant), activated)
    const result = await db.query<{ name: string; state: string }>('select w.name, b.state ' +
      'from business_access_applications b join business_workspaces w on w.id=b.workspace_id where b.applicant_id=$1', [applicant])
    assert.deepEqual(result.rows, [{ name: 'Approved listing', state: 'active' }])
  } finally {
    await db.close()
  }
})

test('demo operations reserve both slots until calendar success and converge on repeat requests', async () => {
  const db = await createDatabase(41)
  try {
    await applyMigration(db, '074_managed_demo_bookings.sql')
    const id = randomUUID()
    const lease = randomUUID()
    const start = new Date(Date.now() + 2 * 86400000).toISOString()
    const target = new Date(Date.now() + 3 * 86400000).toISOString()
    const taken = new Date(Date.now() + 4 * 86400000).toISOString()
    const create = async (bookingId: string, date: string) =>
      (await db.query<{ outcome: string }>("select demo_create_booking($1,$2,'Person','person@example.invalid','Business') outcome", [bookingId, date])).rows[0].outcome
    const begin = async (revision: number, action: string, date: string | null) =>
      (await db.query<{ outcome: string }>('select demo_begin_change($1,$2,$3,$4) outcome', [id, revision, action, date])).rows[0].outcome
    const claim = (revision: number, leaseId = lease) => db.query('select * from demo_claim_booking($1,$2,$3)', [id, leaseId, revision])
    const finish = async (conflict = false) =>
      (await db.query<{ outcome: string }>('select demo_finish_calendar($1,$2,$3) outcome', [id, lease, conflict])).rows[0].outcome
    const accepted = () => db.query("update demo_managed_bookings set notice='accepted', lease_id=null, lease_until=null where id=$1", [id])
    const slots = async () => (await db.query<{ starts_at: Date }>('select starts_at from demo_reservations order by starts_at')).rows.map(row => row.starts_at.toISOString())

    assert.equal(await create(id, start), 'ready')
    assert.equal(await create(randomUUID(), new Date(Date.parse(start) + 15 * 60000).toISOString()), 'conflict')
    assert.equal(await create(id, start), 'ready')
    assert.equal((await claim(0)).rows.length, 1)
    assert.equal((await claim(0, randomUUID())).rows.length, 0)
    assert.equal(await finish(), 'ready')
    await accepted()
    assert.equal(await create(id, start), 'existing')
    assert.equal(await begin(1, 'reschedule', target), 'ready')
    assert.equal(await begin(1, 'reschedule', target), 'ready')
    assert.deepEqual(await slots(), [start, target])
    assert.equal((await claim(1)).rows.length, 1)
    assert.equal(await finish(true), 'conflict')
    assert.deepEqual(await slots(), [start])
    assert.equal(await create(randomUUID(), taken), 'ready')
    assert.equal(await begin(1, 'reschedule', taken), 'conflict')
    assert.equal(await begin(1, 'reschedule', target), 'ready')
    assert.equal((await claim(1)).rows.length, 1)
    assert.equal(await finish(), 'ready')
    await accepted()
    assert.deepEqual(await slots(), [target, taken])
    assert.equal(await begin(1, 'reschedule', target), 'existing')
    assert.equal(await begin(2, 'cancel', null), 'ready')
    assert.equal((await claim(2)).rows.length, 1)
    assert.equal(await finish(), 'ready')
    await accepted()
    assert.equal(await begin(2, 'cancel', null), 'existing')
    assert.deepEqual(await slots(), [taken])
  } finally {
    await db.close()
  }
})
