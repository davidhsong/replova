import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import { conversationFixtures, harborleafAnswer } from './fixtures/askReplova.mjs'

const ui = vm.createContext({
  esc: String, icon: () => '', countLabel: String, stamp: () => 'Dec 7', URLSearchParams,
  btn: (label: string) => '<button>' + label + '</button>',
})
for (const file of ['receipts', 'chatTitles', 'chat'])
  vm.runInContext(readFileSync('workspace-ui/' + file + '.js', 'utf8'), ui)

test('Activity and evidence includes steps with connector citations, with or without internal records', () => {
  for (const trace of [
    harborleafAnswer.trace,
    { ...harborleafAnswer.trace, evidence: [{ action: 'issue', label: 'Service issue', ref: 'issue-1' }] },
  ]) {
    const reply = { ...harborleafAnswer, trace }
    const receipt = ui.renderReceipt({ reply })
    assert.doesNotMatch(receipt, /No supporting records found/)
    for (const step of trace.steps) assert.ok(receipt.includes(step.command))
    for (const item of trace.evidence) assert.ok(receipt.includes(item.label))
    const citations = ui.contextCitations(reply)
    for (const citation of reply.citations) {
      assert.ok(citations.includes(citation.label))
      assert.ok(citations.includes(citation.href))
    }
  }
  for (const citations of [[], [{ label: 'Bad link', href: 'https://example.invalid' }],
    [{ label: 'Missing source', href: '/api/dashboard/connections/context?workspace=missing' }]]) {
    const reply = { ...harborleafAnswer, citations }
    assert.equal(ui.contextCitations(reply), '')
    assert.match(ui.renderReceipt({ reply }), /No supporting records found/)
  }
})

test('History uses the conversation topic for long, vague, and untitled saved chats', () => {
  for (const fixture of conversationFixtures) assert.equal(ui.chatTopicTitle(fixture.turns), fixture.title)
  const slack = conversationFixtures[1].turns
  assert.equal(ui.chatTopicTitle(slack.slice(0, 1)), 'Workspace conversation')
  assert.equal(ui.chatTopicTitle(slack.slice(0, 2)), 'Slack task delivery')
  assert.equal(ui.chatTopicTitle([...slack, { q: 'Can you help me with this?', reply: {
    heading: 'Workspace answer', body: 'Which step?', historyTitle: 'Workspace follow-up',
  } }]), 'Slack task delivery')
  assert.equal(ui.chatTopicTitle([...slack, { q: 'How do I verify the receipt for an approved Slack task?', reply: {
    heading: 'Slack receipt', body: 'Open the delivery receipt.', historyTitle: 'Slack task delivery receipts',
  } }]), 'Slack task delivery receipts')
})

test('Inline links use prompt indices for saved and new answers independently of findings order', () => {
  const replay = ui.formatAnswer(harborleafAnswer)
  assert.doesNotMatch(replay, /\[[01]\]/)
  assert.deepEqual([...replay.matchAll(/class="cite inlineCitation"[^>]*>([^<]+)/g)].map(match => match[1]),
    ['Harborleaf Service Policy', 'Harborleaf West Store Handoff', 'Harborleaf Service Policy', 'Harborleaf West Store Handoff'])
  const indexed = { ...harborleafAnswer, body:'First [3], second [2].',
    citations: harborleafAnswer.citations.map((ref, i) => ({ ...ref, sourceIndex:2+i })) }
  const current = ui.formatAnswer(indexed)
  assert.ok(current.indexOf('Harborleaf Service Policy') < current.indexOf('Harborleaf West Store Handoff'))
  assert.equal(ui.contextCitations(indexed, true), '')
})
test('Structured answer bullets render nested details and cite the selected source', () => {
  const [policy] = harborleafAnswer.citations
  const reply = {
    heading: 'Next steps',
    body: 'Review the handoff.',
    citations: [{ ...policy, sourceIndex: 4 }],
    sections: [{ heading: 'Finish the handoff', items: [{
      text: 'Check the queue.',
      details: ['Record the last open item. [4]'],
      sourceIndices: [4],
    }] }],
  }
  const rendered = ui.formatAnswer(reply)
  assert.match(rendered, /<h4>Finish the handoff<\/h4>/)
  assert.match(rendered, /<li>Check the queue\.<ul><li>Record the last open item\.<\/li><\/ul>/)
  assert.ok(rendered.includes(policy.href))
  assert.equal(ui.contextCitations(reply, true), '')
})

test('Supporting findings render in a closed disclosure and history informs starters', () => {
  const reply = { ...harborleafAnswer, sections: [{
    heading: 'Supporting findings', items: [{text:'A checked observation.'}],
  }] }
  assert.match(ui.formatAnswer(reply), /<details class="disclosure answerFindings"><summary>/)
  const history = [
    { q:'What was the late pickup procedure?', at:10, reply:{followUps:['Would you like a checklist?', 'How should we record pickup delays?']} },
    { q:'Can you review the pickup policy?', at:5, reply:{} },
    { q:'What do customers praise in reviews?', at:15, reply:{followUps:['What praise should we share with the team?']} },
  ]
  const suggestions = Array.from(ui.starterQuestions(null, history, 20))
  assert.equal(suggestions.length,3)
  assert.equal(suggestions[0],'How should we record pickup delays?')
  assert.ok(suggestions.includes('What praise should we share with the team?'))
  assert.ok(!Array.from(ui.starterQuestions(null, history.slice(1),20)).includes(suggestions[0]))
})
