import assert from 'node:assert/strict'
import test from 'node:test'
import { connectorCitationResponse } from '../lib/connectorCitationResponse'

const origin = 'https://replova-netlify-staging.netlify.app'
const endpoint = '/api/dashboard/connections/context'
const citation = {
  workspace: '59b47039-6c56-4b83-afc9-895ef769f473',
  source: '23d77d33-4849-4bb3-ba87-160de879aa96',
  revision: '5'.repeat(64),
}
const path = [endpoint, citation.workspace, citation.source, citation.revision].join('/')
const legacy = endpoint + '?' + new URLSearchParams(citation)
const permalink = 'https://replova-test.slack.com/archives/C123TEST/p1796638862702159'

function fixture(provider = 'slack', available = true) {
  const calls: string[] = []
  return {
    calls,
    access: {
      workspace: citation.workspace,
      find: async (id: string) => { calls.push(id); return { provider, digest: citation.revision } },
      available: async () => available,
      permalink: async () => { calls.push('permalink'); return permalink },
    },
  }
}

test('saved Slack citations leave the query behind before returning the exact Slack Location', async () => {
  const { access, calls } = fixture()
  for (const url of [origin + legacy, origin + path + '?' + new URLSearchParams(citation)]) {
    const handoff = await connectorCitationResponse(new Request(url), citation, access)
    assert.equal(handoff.status, 200)
    assert.equal(handoff.headers.get('location'), null)
    assert.equal(handoff.headers.get('referrer-policy'), 'no-referrer')
    const html = await handoff.text()
    assert.ok(html.includes('content="0;url=' + path + '"'))
    assert.ok(html.includes('href="' + path + '"'))
    assert.doesNotMatch(html, /\?|slack\.com|workspace=/)
  }
  assert.deepEqual(calls, [citation.source, citation.source])
  const result = await connectorCitationResponse(new Request(origin + path), citation, access)
  assert.equal(result.status, 303)
  assert.equal(result.headers.get('location'), permalink)
  assert.equal(result.headers.get('referrer-policy'), 'no-referrer')
  assert.equal(result.headers.get('cache-control'), 'private, no-store')
})

test('workspace, revision and live source checks still run on both URL forms', async () => {
  for (const url of [origin + legacy, origin + path]) {
    const { access, calls } = fixture()
    const foreign = await connectorCitationResponse(new Request(url), { ...citation, workspace: citation.source }, access)
    assert.equal(foreign.status, 409)
    assert.equal(foreign.headers.get('location'), null)
    assert.deepEqual(calls, [])
    const outdated = await connectorCitationResponse(new Request(url), { ...citation, revision: 'a'.repeat(64) }, access)
    assert.equal(outdated.status, 404)
    assert.equal(outdated.headers.get('location'), null)
    const unavailable = await connectorCitationResponse(new Request(url), citation, fixture('slack', false).access)
    assert.equal(unavailable.status, 404)
    assert.equal(unavailable.headers.get('location'), null)
    assert.deepEqual(calls, [citation.source])
  }
})

test('Gmail keeps its direct redirect and provider-owned query', async () => {
  const { access } = fixture('gmail')
  const gmail = 'https://mail.google.com/mail/u/?authuser=owner%40example.invalid#all/message'
  const response = await connectorCitationResponse(new Request(origin + legacy), citation, {
    ...access, permalink: async () => gmail,
  })
  assert.equal(response.status, 303)
  assert.equal(response.headers.get('location'), gmail)
})
