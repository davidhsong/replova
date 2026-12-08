import { createHash } from 'node:crypto'
import { escapePublicHtml, publicV5Response, publicV5Template } from './publicV5'
import type { TapReviewHandoff } from './tapReviewHandoff'

export function tapDocument(content: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Visit feedback | Replova</title><link rel="icon" href="/favicon.ico?v=navy64"><link rel="stylesheet" href="/replova-design.css"><link rel="stylesheet" href="/tap-form.css"></head><body><main><img src="/brand/logos/logo-primary-light.svg?v=arrow2" width="89" height="25" alt="Replova">${content}</main></body></html>`,
    {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow',
        'Content-Security-Policy':
          "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      },
    },
  )
}

export async function renderTapForm(
  name: string,
  encounter: string,
  test: boolean,
  error = '',
  comment = '',
) {
  const template = await publicV5Template('feedback')
  const markup = template
    .replace(/<div class="previewNote">[\s\S]*?<\/div>|<noscript>[\s\S]*?<\/noscript>/g, '')
    .replace('<p class="kicker">Guest feedback</p>', () => '<p class="kicker">' + escapePublicHtml(name) + (test ? ' · Test submission' : '') + '</p>')
    .replace('<form data-flow="feedback" autocomplete="off" novalidate><fieldset disabled>',
      '<form method="post" action="?visit=' + encodeURIComponent(encounter) + (test ? '&amp;test=1' : '') +
      '"><fieldset><input type="hidden" name="encounter" value="' + escapePublicHtml(encounter) + '">')
    .replace('id="visit-note" maxlength="1200"', 'id="visit-note" name="comment" maxlength="2000" aria-describedby="privacy-hint"')
    .replace('</textarea>', () => escapePublicHtml(comment) + '</textarea><p class="fieldHint" id="privacy-hint">Please leave out names, contact details and other personal information.</p>')
    .replace('<p class="formError" role="alert" hidden></p>', () => error ? '<p class="formError" role="alert">' + escapePublicHtml(error) + '</p>' : '')
    .replace('Submit sample feedback', 'Submit feedback')
  return publicV5Response('feedback', markup, error ? 422 : 200, true)
}

const copyReceiptComment = `
const button = document.getElementById('copy-review-comment')
const comment = document.getElementById('review-comment')
const status = document.getElementById('copy-review-status')

button.hidden = false
button.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(comment.value)
    button.textContent = 'Copied'
    status.textContent = 'Paste your comment into the Google review form.'
  } catch {
    comment.focus()
    comment.select()
    status.textContent = "Use your device's copy command to copy the selected text."
  }
})
`

export async function renderTapReceipt(handoff?: TapReviewHandoff) {
  const copy = handoff?.comment
    ? `<div class="receiptComment formField">
        <div class="receiptCommentHeader">
          <label for="review-comment">Your comment</label>
          <button class="receiptCopy" type="button" id="copy-review-comment" hidden>Copy comment</button>
        </div>
        <textarea id="review-comment" readonly rows="3" aria-describedby="copy-review-status">
${escapePublicHtml(handoff.comment)}</textarea>
        <p id="copy-review-status" role="status">You can reuse your comment in your public review.</p>
      </div>`
    : ''
  const review = handoff
    ? `<section class="reviewHandoff" aria-labelledby="public-review-title">
        <div class="receiptReviewText">
          <p class="kicker">Optional public review</p>
          <h2 id="public-review-title">Share your experience</h2>
          <p>Reviews you post on Google are public.</p>
        </div>
        <a class="button light block receiptWrite" href="${escapePublicHtml(handoff.url)}" target="_blank" rel="noopener noreferrer">
          Write a Google review<span class="receiptArrow" aria-hidden="true"></span>
        </a>
        ${copy}
      </section>`
    : ''
  const template = await publicV5Template('feedback-received')
  const markup = template
    .replace('class="journey" data-page="feedback-received"', 'class="journey tapReceipt" data-page="feedback-received"')
    .replace(/<a class="topLink" href="[^"]+">Book a demo<\/a>/, '')
    .replace(/<main id="main"[\s\S]*?<\/main>/, () => `<main id="main" class="flowMain">
      <div class="receiptCard">
        <header class="receiptConfirmation">
          <span class="receiptCheck" aria-hidden="true"></span>
          <div><h1>Feedback received</h1><p>Your feedback was shared privately with the business.</p></div>
        </header>
        ${review}
      </div>
    </main>`)
  const response = publicV5Response('feedback-received', markup, 200, true)
  if (!handoff?.comment) return response

  // The form stays script-free. This receipt allows only the clipboard script.
  const html = await response.text()
  const scriptHash = createHash('sha256').update(copyReceiptComment).digest('base64')
  const policy = response.headers.get('Content-Security-Policy')
  response.headers.set('Content-Security-Policy', policy + "; script-src 'sha256-" + scriptHash + "'")
  return new Response(html.replace('</body>', () => '<script>' + copyReceiptComment + '</script></body>'), response)
}
