import assert from 'node:assert/strict'
import test from 'node:test'
import { demoDataset, demoPlacements, demoProducts, demoChatEvidence } from '../lib/homeDemo'
import { businessOnlyReply, chatAnswerText, chatFollowUps, formatWorkspaceAnswer, partialBusinessAnswer, partialWorkspaceAnswer, scopedChatResult } from '../lib/chatAnswer'

test('each product covers twelve months with 50 responses and an uneven rise in monthly ratings', () => {
  for (const product of demoProducts) {
    const rows = demoDataset[product].observations
    assert.equal(rows.length, 50)
    const means = Array.from({ length: 12 }, (_, i) => {
      const month = rows.filter((row) => Number(row.date.slice(5, 7)) === i + 1)
      assert.ok(month.length)
      return month.reduce((sum, row) => sum + row.rating, 0) / month.length
    })
    const evidence = demoChatEvidence(product)
    assert.equal(evidence.responses, 50)
    assert.deepEqual(
      evidence.monthlyAverageRatingsJanToDec,
      means.map((n) => n.toFixed(2)),
    )
    const changes = means.slice(1).map((mean, i) => mean - means[i])
    const dips = changes.filter((change) => change < 0)
    assert.ok(dips.length >= 1 && dips.length <= 2)
    assert.ok(dips.every((change) => change >= -0.25))
    assert.ok(changes.every((change, i) => change >= 0 || changes[i + 1] > 0))
    assert.ok(changes.filter((change) => change > 0).length >= 2 * dips.length)
    assert.ok(Math.max(...changes) >= 0.5 && means.at(-1)! - means[0] > 2.5)
  }
  assert.deepEqual(
    demoPlacements.map((row) => row.n),
    [18, 10, 24, 7, 0],
  )
})

test('chat points retain their boundaries and existing receipts still supply conversation history', () => {
  assert.equal(
    chatAnswerText({ points: ['First finding.', 'Another finding.'] }),
    'First finding.\nAnother finding.',
  )
  assert.equal(chatAnswerText({ answer: 'Previously saved answer.' }), 'Previously saved answer.')
})

test('chat text streams through split JSON escapes and Markdown delimiters', () => {
  const text = '**What needs attention**\n- Pickup waits drew the most complaints.\n  - 27 of 177 responses.'
  const wire = JSON.stringify({ answer: text })
  const escape = wire.indexOf('\\n')
  assert.equal(partialWorkspaceAnswer(wire.slice(0, escape + 1)), '**What needs attention**')
  assert.equal(partialWorkspaceAnswer(wire.slice(0, escape + 2)), '**What needs attention**\n')
  assert.equal(partialWorkspaceAnswer(wire), text)
  assert.equal(partialWorkspaceAnswer('{"answer":"x\\uD83D'), 'x')
})

test('workspace chat suggestions are concise, distinct and separate from streamed text', () => {
  const question = 'Which comments mention pickup delays?'
  const answer = '**What needs attention**\n- Review pickup waits.'
  const followUps = ['  Which comments mention pickup delays  ', 'How can we measure the change?', 'how can we measure the change',
    null, 'x'.repeat(121), 'What should we try first?', 'Which location should we review?', 'What comes next?']
  assert.deepEqual(chatFollowUps(followUps, question), [
    'How can we measure the change?', 'What should we try first?', 'Which location should we review?',
  ])
  assert.equal(partialWorkspaceAnswer(JSON.stringify({ answer, followUps })), answer)
})

test('business-only chat withholds unrelated output before and after streaming', () => {
  const rejected = { scope:'off_topic' as const, answer:'Unrelated content', followUps:['More trivia?'] }
  assert.equal(partialBusinessAnswer(JSON.stringify(rejected)), '')
  assert.equal(partialBusinessAnswer('{"answer":"Unclassified draft'), '')
  assert.equal(partialBusinessAnswer('{"scope":"bus'), '')
  assert.equal(partialBusinessAnswer('{"scope":"business","answer":"First finding'), 'First finding')
  assert.deepEqual(scopedChatResult(rejected,'Give me trivia'),{ answer:businessOnlyReply, followUps:[] })
})

test('workspace answers stay structured while streaming and when complete', () => {
  assert.equal(formatWorkspaceAnswer('**Top findings',true),'')
  assert.equal(formatWorkspaceAnswer('**Top findings**\n-'), '**Top findings**')
  assert.equal(formatWorkspaceAnswer('**Top findings**\n-',true),'**Top findings**')
  const raw='## Feedback themes\nService was mentioned most often.\n  - 12 of 40 responses.\n**Next step:**\n1. Read the supporting feedback.'
  const expected='**Feedback themes**\n- Service was mentioned most often.\n  - 12 of 40 responses.\n**Next step**\n- Read the supporting feedback.'
  assert.equal(formatWorkspaceAnswer(raw,true),expected)
  assert.equal(formatWorkspaceAnswer(raw),expected)
  assert.equal(formatWorkspaceAnswer('There were three responses.'),'**Answer**\n- There were three responses.')
})
