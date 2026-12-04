import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { reviewStudies } from '../lib/reviewStudies'

test('published findings use the matching artwork and publisher source in homepage order', async () => {
  const expected = [
    ['reviews-io', 'https://assets.reviews.io/img/all-global-assets/pdf/2022-state-of-reviews-io-uk.pdf', '94%'],
    ['marketing-science', 'https://pubsonline.informs.org/doi/abs/10.1287/mksc.2017.1043', '0.12-star'],
    ['northwestern-medill', 'https://spiegel.medill.northwestern.edu/how-online-reviews-influence-sales/', '270%'],
    ['pew', 'https://www.pewresearch.org/internet/2016/12/19/online-reviews/', '82%'],
  ]
  assert.equal(reviewStudies.length, expected.length)
  for (const [i, study] of reviewStudies.entries()) {
    const [file, href, metric] = expected[i]
    assert.equal(study.artwork, '/research/replova-research-' + file + '.png')
    assert.equal(study.href, href)
    assert.ok(study.finding.includes(metric))
    assert.ok(study.method && study.limit)
    const png = await readFile('public' + study.artwork)
    assert.equal(png.readUInt32BE(16), 1605)
    assert.equal(png.readUInt32BE(20), 858)
  }
})

test('the homepage links to the published evidence and accessible source plaques', async () => {
  const [home, component, brief, css] = await Promise.all([
    readFile('app/page.tsx', 'utf8'),
    readFile('components/marketing/ResearchProof.tsx', 'utf8'),
    readFile('app/resources/customer-review-research/page.tsx', 'utf8'),
    readFile('app/globals.css', 'utf8'),
  ])
  assert.match(home, /href="\/resources\/customer-review-research"/)
  assert.match(component, /<a className="research-plaque" href=\{study.href\}[^>]*>\s*<Image/)
  assert.match(component, /alt=\{[^\n]*study.source[^\n]*study.finding/)
  assert.match(brief, /<ResearchPlaque study=\{item\} \/>/)
  assert.match(brief, /What not to assume/)
  assert.match(css, /\.research-plaque:focus-visible \{[^}]*outline:/)
})
