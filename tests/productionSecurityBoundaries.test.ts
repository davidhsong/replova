import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { isTrustedBrowserMutation } from '../lib/browserMutation'
import { applyMigration, createDatabase } from './helpers/pilotDatabase'

test('browser mutations require their own origin and destructive requests require an origin', () => {
  const request = (headers: HeadersInit, url='https://www.replova.app/api/settings') =>
    new Request(url, { method:'POST', headers })
  assert.equal(isTrustedBrowserMutation(request({origin:'https://www.replova.app','sec-fetch-site':'same-origin'})),true)
  assert.equal(isTrustedBrowserMutation(request({origin:'https://replova.app','sec-fetch-site':'same-site'})),false)
  assert.equal(isTrustedBrowserMutation(request({'sec-fetch-site':'cross-site'})),false)
  assert.equal(isTrustedBrowserMutation(request({origin:'null'})),false)
  assert.equal(isTrustedBrowserMutation(request({origin:'https://www.replova.app/'})),false)
  assert.equal(isTrustedBrowserMutation(request({})),true)
  assert.equal(isTrustedBrowserMutation(request({}),true),false)
  assert.equal(isTrustedBrowserMutation(request({origin:'https://www.replova.app',host:'www.replova.app'},'https://internal.invalid/api/settings')),true)
  assert.equal(isTrustedBrowserMutation(request({origin:'https://external.invalid',host:'external.invalid'},'https://internal.invalid/api/settings')),false)
})

test('private database helpers preserve owner reads and keep legacy writes server-only', async () => {
  const db = await createDatabase(53)
  try {
    await db.exec(await readFile('tests/sql/feedbackFlowDemo.sql','utf8'))
    await db.exec(`create function public.rls_auto_enable() returns void language plpgsql security definer as $$ begin return; end $$;
      grant execute on function public.rls_auto_enable() to public;
      grant select,insert,update,delete on public.review_requests to anon,authenticated;`)
    await applyMigration(db,'054_private_rls_helpers.sql')
    const privilege = (query:string) => db.query<{result:boolean}>('select '+query+' as result').then(({rows})=>rows[0].result)
    assert.equal(await privilege("has_function_privilege('anon','public.rls_auto_enable()','EXECUTE')"),false)
    assert.equal(await privilege("has_function_privilege('authenticated','public.rls_auto_enable()','EXECUTE')"),false)
    assert.equal(await privilege("to_regprocedure('public.current_user_owns_replova_workspace(uuid)') is null"),true)
    assert.equal(await privilege("has_table_privilege('anon','public.review_requests','SELECT')"),false)
    assert.equal(await privilege("has_table_privilege('authenticated','public.review_requests','INSERT,UPDATE,DELETE')"),false)
    assert.equal(await privilege("has_table_privilege('service_role','public.review_requests','UPDATE')"),true)
    await db.exec(`insert into auth.users(id,email,email_confirmed_at)
      values ('7170de00-69ce-4280-854c-ba19c7325002','other-tenant@example.invalid',now());
      select public.provision_replova_account_workspace('7170de00-69ce-4280-854c-ba19c7325002','other-tenant@example.invalid','Other tenant','growth');`)
    await db.exec(`set role authenticated;
      set request.jwt.claim.sub='7170de00-69ce-4280-854c-ba19c7325001';
      set request.jwt.claim.email='flow-review@example.invalid';`)
    const spaces=await db.query<{name:string}>('select name from public.business_workspaces')
    assert.deepEqual(spaces.rows,[{name:'Flow review'}])
    const people=await db.query('select id from public.playbook_people')
    assert.equal(people.rows.length,1)
  } finally {
    await db.close()
  }
})
