import assert from 'node:assert/strict'
import test from 'node:test'
import { demoDataset, demoPlacements, demoProducts, demoChatEvidence } from '../lib/homeDemo'
import { chatAnswerText } from '../lib/chatAnswer'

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
    assert.ok(means.at(-1)! > means[0])
    assert.ok(means.filter((mean, i) => i > 0 && mean < means[i - 1]).length >= 3)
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
