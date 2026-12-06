import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright-core'
import { checkApprovedDashboard } from '../local/approvedDashboard.mjs'

const origin=process.env.REPLOVA_STAGING_ORIGIN
assert.match(origin,/^https:\/\/replova-staging-[a-z0-9]+-davidhsongg-7397s-projects\.vercel\.app$/)
const env=parseEnv(await readFile(process.env.REPLOVA_STAGING_FILE||'.env.staging.local','utf8'))
assert.equal(env.STAGING_INTEGRATION_TESTS,'1')
assert.equal(env.STAGING_EXPECTED_SUPABASE_PROJECT_NAME,'replova-staging')
assert.equal(env.STAGING_EXPECTED_SUPABASE_PROJECT_REF,'yhoblsunpmheyoqtdlvu')
assert.equal(env.NEXT_PUBLIC_SUPABASE_URL,'https://yhoblsunpmheyoqtdlvu.supabase.co')
assert.match(env.SUPABASE_SERVICE_ROLE_KEY,/^sb_secret_/)
for(const [key,value] of Object.entries({...process.env,...env})){
  if(/^(OPENAI_API_KEY|PILOT_PROVIDER_|STRIPE_|SLACK_CLIENT_SECRET|RESEND_API_KEY|GOOGLE_CLIENT_SECRET|CRON_SECRET)/.test(key))assert.ok(!value,key+' must be disabled')
}
// Only the deployment-protection cookie from the team's Vercel CLI session.
const jar=await readFile(process.env.REPLOVA_STAGING_COOKIE_JAR,'utf8')
const visitorCookies=jar.split(/\r?\n/).map(line=>line.replace(/^#HttpOnly_/,'').split('\t'))
  .filter(c=>c.length===7&&c[0]===new URL(origin).hostname&&c[5]==='_vercel_jwt')
  .map(c=>({url:origin,name:c[5],value:c[6],secure:true,httpOnly:true}))
const opts={auth:{autoRefreshToken:false,persistSession:false}}
const admin=createClient(env.NEXT_PUBLIC_SUPABASE_URL,env.SUPABASE_SERVICE_ROLE_KEY,opts)
const browser=await chromium.launch({headless:true})
const identities=[]
async function actor(){
  const email='approved-staging-'+randomUUID()+'@example.invalid',password=randomUUID()+randomUUID()
  const {data:created,error}=await admin.auth.admin.createUser({email,password,email_confirm:true})
  assert.equal(error,null,'staging Auth user creation')
  identities.push(created.user.id)
  const auth=createClient(env.NEXT_PUBLIC_SUPABASE_URL,env.NEXT_PUBLIC_SUPABASE_ANON_KEY,opts)
  const {data:signed}=await auth.auth.signInWithPassword({email,password})
  const ctx=await browser.newContext({baseURL:origin})
  await ctx.addCookies(visitorCookies)
  const post=(path,data)=>ctx.request.post(path,{headers:{Origin:origin},data,maxRedirects:0})
  const res=await post('/api/auth/session',{accessToken:signed.session.access_token,refreshToken:signed.session.refresh_token})
  assert.equal(res.status(),200,'hosted session exchange')
  const workspace=await post('/api/onboarding/workspace',{name:'Staging operations'})
  assert.equal(workspace.status(),200,'hosted workspace provisioning')
  const {accountId}=await workspace.json()
  await admin.from('accounts').update({terms_accepted_at:new Date().toISOString()}).eq('id',accountId).eq('auth_user_id',created.user.id).select('id').single().throwOnError()
  const cookies=await ctx.cookies()
  await ctx.close()
  return cookies
}
try{
  const preflight=await browser.newContext()
  await preflight.addCookies(visitorCookies)
  const anonymous=await preflight.request.get(origin+'/api/auth/session',{maxRedirects:0})
  assert.equal(anonymous.status(),200,'deployment access')
  assert.equal((await anonymous.json()).authenticated,false)
  await preflight.close()
  await checkApprovedDashboard({origin,admin,ownerCookies:await actor(),otherCookies:await actor(),visitorCookies})
}finally{
  await browser.close()
  for(const id of identities){
    const {data:accounts}=await admin.from('accounts').select('id').eq('auth_user_id',id).throwOnError()
    for(const account of accounts){
      const {data:workspaces}=await admin.from('business_workspaces').select('id').eq('account_id',account.id).throwOnError()
      for(const workspace of workspaces){
        await admin.from('restaurants').delete().eq('workspace_id',workspace.id).throwOnError()
        await admin.from('business_workspaces').delete().eq('id',workspace.id).throwOnError()
      }
      await admin.from('accounts').delete().eq('id',account.id).eq('auth_user_id',id).throwOnError()
    }
    const {error}=await admin.auth.admin.deleteUser(id)
    assert.equal(error,null,'synthetic user cleanup')
  }
  console.log('Removed '+identities.length+' synthetic staging identities.')
}
