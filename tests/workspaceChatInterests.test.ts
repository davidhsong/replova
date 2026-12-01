import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { chatInterestProfile, defaultChatSuggestions, isChatInterest } from '../lib/chatInterests'
import { createDatabase } from './helpers/pilotDatabase'

test('recent business topics personalize starters while invalid and expired observations are ignored', () => {
  const now = Date.parse('2026-11-30T09:00:00Z')
  const observation = (topic: string, days: number) => ({ topic, at: new Date(now - days * 86400000).toISOString() })
  assert.deepEqual(chatInterestProfile([], now), { suggestions: defaultChatSuggestions, focus: [], personalized: false })
  assert.equal(isChatInterest('constructor'), false)
  const profile = chatInterestProfile([
    observation('team', 1), observation('measurement', 2), observation('measurement', 35),
    observation('themes', 89), observation('praise', 90), observation('none', 1), observation('reviews', -1),
  ], now)
  assert.deepEqual(profile.suggestions, [
    'How can I measure whether a recent change worked?', 'What patterns show up in feedback about the team?', defaultChatSuggestions[0],
  ])
  assert.deepEqual(profile.focus, ['Measuring outcomes and comparing results', 'Team responsibilities and mentions', 'Recurring feedback themes'])
  assert.equal(profile.personalized, true)
})

test('workspace observations enforce ownership, supported topics, one observation per turn and the storage cap', async () => {
  const db = await createDatabase(55)
  try {
    const user = randomUUID()
    const email = 'interest-test@example.invalid'
    await db.query('insert into auth.users(id,email,email_confirmed_at) values ($1,$2,now())', [user, email])
    await db.query("select * from provision_replova_account_workspace($1,$2,'Interest test','growth')", [user, email])
    const { rows: [workspace] } = await db.query<{ id: string; account_id: string }>(
      'select w.id,w.account_id from business_workspaces w join accounts a on a.id=w.account_id where a.auth_user_id=$1', [user],
    )
    const turn = randomUUID()
    async function record(topic: string, turnId = turn, account = workspace.account_id) {
      const { rows: [row] } = await db.query<{ value: { turn: string; topic: string; at: string }[] | null }>(
        'select record_workspace_chat_interest($1,$2,$3,$4) as value', [workspace.id, account, turnId, topic],
      )
      return row.value
    }
    assert.equal(await record('team', turn, randomUUID()), null)
    assert.equal(await record('none'), null)
    const original = await record('team')
    assert.deepEqual(original?.map(({ turn, topic }) => ({ turn, topic })), [{ turn, topic: 'team' }])
    assert.deepEqual(await record('reviews'), original)
    for (let index = 0; index < 65; index++) await record('praise', randomUUID())
    const { rows: [row] } = await db.query<{ size: number; readable: boolean; callable: boolean }>(`
      select jsonb_array_length(observations) as size,
        has_table_privilege('authenticated','workspace_chat_interests','select') as readable,
        has_function_privilege('authenticated','record_workspace_chat_interest(uuid,uuid,uuid,text)','execute') as callable
      from workspace_chat_interests
    `)
    assert.deepEqual(row, { size: 64, readable: false, callable: false })
  } finally {
    await db.close()
  }
})
