import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

export async function checkAccessibility(pageOrFrame, label) {
  await pageOrFrame.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
  const violations = await pageOrFrame.evaluate(async () => {
    const result = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    })
    return result.violations.map(rule => ({
      rule: rule.id,
      elements: rule.nodes.map(node => node.target),
    }))
  })
  assert.deepEqual(violations, [], label + ' accessibility findings: ' + JSON.stringify(violations))
}
