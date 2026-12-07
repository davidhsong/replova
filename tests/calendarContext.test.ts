import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createDatabase } from './helpers/pilotDatabase'
import { calendarEventId, calendarEventLink, calendarInstant } from '../lib/calendarEvent'

test('Calendar parsing preserves the selected zone and rejects ambiguous or nonexistent wall times', () => {
  assert.equal(calendarInstant('2026-12-07T09:30','America/Los_Angeles'),'2026-12-07T17:30:00.000Z')
  assert.equal(calendarInstant('2026-12-07T09:30','Asia/Kathmandu'),'2026-12-07T03:45:00.000Z')
  assert.equal(calendarInstant('2026-11-01T01:30','America/Los_Angeles'),null)
  assert.equal(calendarInstant('2026-03-08T02:30','America/Los_Angeles'),null)
  assert.equal(calendarInstant('2026-02-30T12:00','UTC'),null)
  assert.match(calendarEventId(randomUUID()),/^[a-v0-9]{39}$/)
  assert.equal(calendarEventLink('https://calendar.google.com/calendar/u/1/event?eid=synthetic'),
    'https://calendar.google.com/calendar/u/1/event?eid=synthetic')
  assert.equal(calendarEventLink('https://www.google.com/calendar/event?eid=synthetic'),
    'https://www.google.com/calendar/event?eid=synthetic')
  assert.equal(calendarEventLink('https://calendar.google.com.example.invalid/calendar/event?eid=synthetic'),null)
})

test('Calendar context selection, approved writes and disconnect use one workspace and immutable destination', async () => {
  const db = await createDatabase(77)
  try {
    const seed = (await readFile('tests/sql/feedbackFlowDemo.sql', 'utf8'))
      .replace('provision_replova_account_workspace(', 'provision_replova_account_workspace_internal(')
    await db.exec(seed)
    await db.exec(seed.replaceAll('7170de00', '8270de00').replaceAll('flow-review@', 'other-flow@'))
    const site = '7170de00-69ce-4280-854c-ba19c7325401'
    const owner = site.replace('5401', '5001')
    const foreign = owner.replace('7170de00','8270de00')
    const w = (await db.query<{ workspace_id:string }>('select workspace_id from restaurants where id=$1',[site])).rows[0].workspace_id
    const conn = randomUUID()
    const profile = {id:conn,subject:'google-test',email:'calendar@example.invalid',credential:'opaque'}
    const start = async (state:string)=>db.query(
      "insert into context_consents(digest,workspace_id,actor,purpose,payload) values($1,$2,$3,'calendar-oauth',$4)",[state,w,owner,JSON.stringify({connection:null})])
    const finish = async (actor:string,state:string)=>(await db.query<{saved:boolean}>(
      "select context_calendar_connect($1,$2,$3,$4) saved",[w,actor,state,JSON.stringify(profile)])).rows[0].saved
    await start('oauth-calendar')
    assert.equal(await finish(foreign,'oauth-calendar'),false)
    assert.equal(await finish(owner,'oauth-calendar'),true)
    assert.equal(await finish(owner,'oauth-calendar'),false)
    const destination = {id:'test@group.calendar.google.com',title:'Synthetic operations',timezone:'America/Los_Angeles'}
    const select = async (actor:string,selection:typeof destination|null) => (await db.query<{ id:string|null }>(
      'select context_calendar_select($1,$2,$3,$4) id',[w,actor,conn,selection&&JSON.stringify(selection)])).rows[0].id
    assert.equal(await select(foreign,destination),null)
    const grant = await select(owner,destination)
    assert.ok(grant)
    assert.equal(await select(owner,destination),grant)
    await db.query('update restaurants set active=true where id=$1',[site])
    const event = {id:'event001',link:'https://calendar.google.com/calendar/event?eid=event001',title:'Weatherproofing',
      body:'Weatherproofing starts at 9am',digest:'calendar-digest'}
    await db.query('select context_calendar_sync($1,$2,$3,$4)',[w,owner,grant,JSON.stringify([event])])
    const search = async (actor:string)=>(await db.query<{id:string;digest:string}>(
      "select id,digest from context_search($1,$2,array['weatherproofing'])",[w,actor])).rows
    assert.equal((await search(foreign)).length,0)
    assert.equal((await search(owner)).length,1)
    const enabled = await db.query("select id from context_search($1,$2,array['weatherproofing'],array['drive','gmail','slack'])",[w,owner])
    assert.equal(enabled.rows.length,0)
    const ref = {...(await search(owner))[0],workspace:w,type:'connector'}
    const items = (await db.query<{ id: string }>(
      'select id from tap_feedback where location_id=$1 and not is_test limit 2',[site])).rows
    const issue = async (feedback:string) => {
      const id = randomUUID()
      await db.query("insert into dashboard_cases(id,location_id,feedback_id,title,instruction,stage,context_dependencies) values ($1,$2,$3,'Calendar test','Review weatherproofing','plan',$4)",
        [id,site,feedback,JSON.stringify([ref])])
      return id
    }
    const approve = async (actor:string,id:string,selection:string)=>(await db.query<{ok:boolean}>(
      "select context_calendar_approve($1,$2,$3,$4,0,$5,now()+interval '1 day',now()+interval '1 day 1 hour') ok",[w,actor,site,id,selection])).rows[0].ok
    const claim = async (actor:string,id:string)=>(await db.query<{ok:boolean}>(
      'select context_calendar_claim($1,$2,$3,$4) ok',[w,actor,site,id])).rows[0].ok
    const first = await issue(items[0].id)
    assert.equal(await approve(foreign,first,grant),false)
    assert.equal(await approve(owner,first,randomUUID()),false)
    assert.equal(await approve(owner,first,grant),true)
    assert.equal(await approve(owner,first,grant),false)
    assert.equal(await claim(foreign,first),false)
    assert.equal(await claim(owner,first),true)
    assert.equal(await claim(owner,first),false)
    await db.query("update context_calendar_deliveries set status='uncertain' where issue_id=$1",[first])
    assert.equal(await claim(owner,first),false)
    await assert.rejects(db.query("select dashboard_case_action($1,$2,$3,$4,'complete',1,'','')",[w,owner,site,first]),/awaiting confirmation/)
    const second = await issue(items[1].id)
    assert.equal(await approve(owner,second,grant),true)
    assert.equal(await select(owner,null),null)
    assert.equal((await search(owner)).length,0)
    assert.equal(await claim(owner,second),false)
    assert.notEqual(await select(owner,destination),grant)
    assert.equal(await claim(owner,second),false)
    await start('oauth-replay')
    await db.query('select context_calendar_disconnect($1,$2)',[w,owner])
    assert.equal(await finish(owner,'oauth-replay'),false)
  } finally {
    await db.close()
  }
})
