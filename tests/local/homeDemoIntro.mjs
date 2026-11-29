import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const origin = process.argv[2] || 'http://localhost:3689'
const browser = await chromium.launch()
try {
  for (const [width, height] of [
    [320, 740],
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: 'no-preference',
    })
    // Pause the actual CSS intro on its first frame so each phase can be measured.
    await page.addInitScript(() => {
      document.addEventListener('animationstart', (event) => {
        if (!event.target.matches('[data-preview] [data-assistant-open]')) return
        for (const animation of event.target.getAnimations({ subtree: true })) animation.pause()
      })
    })
    await page.goto(origin)
    const demo = page.locator('[data-preview]')
    await demo.scrollIntoViewIfNeeded()
    const shell = demo.locator('[data-assistant-open]')
    await page.waitForFunction(() =>
      document
        .querySelector('[data-preview] [data-assistant-open]')
        ?.getAnimations()
        .some((animation) => animation.playState === 'paused'),
    )
    const measure = (progress) =>
      shell.evaluate((el, fraction) => {
        const duration = el.getAnimations()[0].effect.getTiming().duration
        for (const animation of el.getAnimations({ subtree: true }))
          animation.currentTime = duration * fraction
        const box = (node) => node.getBoundingClientRect()
        const root = box(el),
          center = box(el.querySelector('[data-part=center]'))
        const left = box(el.querySelector('[data-part=navigation]')),
          right = box(el.querySelector('[data-part=assistant]'))
        return {
          duration,
          width: root.width,
          center: center.width,
          left: left.width,
          right: right.width,
          start: center.left - root.left,
          end: root.right - center.right,
        }
      }, progress)
    const initial = await measure(0.1),
      navMoving = await measure(0.39),
      navOnly = await measure(0.6)
    const chatMoving = await measure(0.81),
      finished = await measure(0.999)
    assert.ok(initial.duration >= 3000)
    assert.equal(initial.left, 0)
    assert.equal(initial.right, 0)
    assert.ok(
      Math.abs(initial.start) < 1 &&
        Math.abs(initial.end) < 1 &&
        Math.abs(initial.center - initial.width) < 1,
    )
    assert.ok(navMoving.left > 0 && navMoving.left < navOnly.left && navMoving.right === 0)
    assert.ok(navOnly.right === 0 && Math.abs(navOnly.left - finished.left) < 1)
    assert.ok(chatMoving.right > 0 && chatMoving.right < finished.right)
    assert.ok(
      [initial, navMoving, navOnly, chatMoving].every(
        (item, i) => item.center > [navMoving, navOnly, chatMoving, finished][i].center,
      ),
    )
    await shell.evaluate((el) =>
      el.getAnimations({ subtree: true }).forEach((animation) => animation.play()),
    )
    await page.waitForFunction(
      () => document.querySelector('[data-preview]').dataset.enter === 'done',
    )
    assert.ok(
      await demo.evaluate(
        (el) =>
          el.clientHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    for (const product of ['Dot', 'Tap', 'AI']) {
      await demo.locator('aside select').selectOption(product)
      await demo.getByRole('row', { name: 'Responses 50', exact: true }).waitFor()
      const points = await demo.locator('[data-part=chart] polyline').getAttribute('points')
      const y = points.split(' ').map((pair) => Number(pair.split(',')[1]))
      const dips = y
        .slice(1)
        .map((value, i) => value - y[i])
        .filter((change) => change > 0)
      assert.equal(y.length, 12)
      assert.ok(dips.length >= 1 && dips.length <= 2 && Math.max(...dips) <= 5)
    }
    await page.close()
    console.log(
      width + '×' + height + ' passed full-width start, sequential panel growth and annual trends.',
    )
  }
  const page = await browser.newPage({
    reducedMotion: 'reduce',
    viewport: { width: 390, height: 844 },
  })
  await page.goto(origin)
  const demo = page.locator('[data-preview]')
  await demo.scrollIntoViewIfNeeded()
  await page.waitForFunction(
    () => document.querySelector('[data-preview]').dataset.enter === 'done',
  )
  assert.ok(
    await demo
      .locator('[data-assistant-open]')
      .evaluate(
        (el) =>
          !el.getAnimations().length &&
          Array.from(el.children).every((child) => child.getBoundingClientRect().width > 0),
      ),
  )
  await demo.getByRole('button', { name: 'Close Ask Replova', exact: true }).last().click()
  await demo.getByRole('button', { name: 'Open ask Replova AI' }).click()
  console.log('Reduced-motion layout and chat toggle passed.')
} finally {
  await browser.close()
}
