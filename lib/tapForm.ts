import { createHash } from 'node:crypto'
import { escapePublicHtml as html, publicV5Response } from './publicV5'
import type { TapReceiptDetails } from './tapReviewHandoff'

export async function tapDocument(content: string, status = 200, script?: string) {
  const response = publicV5Response('feedback', `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#181716"><title>Visit feedback | Replova</title>
<link rel="icon" href="/brand/social/company-linkedin-logo.png"><link rel="stylesheet" href="/tap-form.css"></head>
<body><a class="guestSkip" href="#main">Skip to feedback</a><div class="guestShell">
<header class="guestMast"><span class="guestBrand"><img src="/brand/social/company-linkedin-logo.png" width="26" height="26" alt="">Replova</span></header>
<main class="guestPanel" id="main">${content}</main>
<footer class="guestFoot"><a href="/privacy">Privacy</a></footer>
</div></body></html>`, status, true)
  if (!script) return response
  const body = await response.text()
  const hash = createHash('sha256').update(script).digest('base64')
  response.headers.set('Content-Security-Policy', response.headers.get('Content-Security-Policy') + "; script-src 'sha256-" + hash + "'")
  return new Response(body.replace('</body>', () => '<script>' + script + '</script></body>'), response)
}

export function renderTapForm(
  name: string,
  encounter: string,
  test: boolean,
  error = '',
  comment = '',
  selectedRating = '',
) {
  const action = '?visit=' + encodeURIComponent(encounter) + (test ? '&amp;test=1' : '')
  const ratings = [1, 2, 3, 4, 5].map(value =>
    '<label><input type="radio" name="rating" value="' + value + '" aria-label="' + value + ' out of 5" required' +
    (String(value) === selectedRating ? ' checked' : '') +
    '><span>' + value + '</span></label>',
  ).join('')
  return tapDocument(
    `<header class="guestIntro">
      <p class="guestLocation">${html(name)}</p>
      <h1>How was <em>your visit?</em></h1>
      <p>Send private feedback directly to the business.</p>
    </header>
    <form method="post" action="${action}">
      <input type="hidden" name="encounter" value="${html(encounter)}">
      <fieldset>
        <legend>Visit rating</legend>
        <div class="guestRatings">${ratings}</div>
        <div class="guestScale" aria-hidden="true"><span>Poor</span><span>Excellent</span></div>
      </fieldset>
      <div class="guestNote">
        <label for="visit-note">What would you like us to know? <small>Optional</small></label>
        <textarea id="visit-note" name="comment" maxlength="2000" rows="3" aria-describedby="privacy-hint" placeholder="What went well or could be better?">${html(comment)}</textarea>
        <p id="privacy-hint">Leave out names and contact details.</p>
      </div>
      ${error ? '<p class="guestError" role="alert">' + html(error) + '</p>' : ''}
      <div class="guestActions"><button class="guestPill" type="submit">Submit feedback <span aria-hidden="true">&rarr;</span></button></div>
    </form>`,
    error ? 422 : 200,
  )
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

export function renderTapReceipt({ rating, review }: TapReceiptDetails = {}) {
  const lowRating = rating !== undefined && rating <= 3
  const reviewCard = review
    ? `<section class="guestSection reviewHandoff" aria-labelledby="public-review-title">
        <h2 id="public-review-title">Share your experience</h2>
        <p>You can also post a public review on Google.</p>
        ${review.comment ? `<div class="receiptComment">
          <div class="receiptCommentHeader"><label for="review-comment">Your comment</label>
          <button class="guestQuiet" type="button" id="copy-review-comment" hidden>Copy comment</button></div>
          <textarea id="review-comment" readonly rows="3" aria-describedby="copy-review-status">
${html(review.comment)}</textarea>
          <p id="copy-review-status" role="status">Copy your comment if you want to reuse it.</p>
        </div>` : ''}
        <a class="guestPill receiptWrite" href="${html(review.url)}" target="_blank" rel="noopener noreferrer">
          Write a Google review <span aria-hidden="true">&rarr;</span>
        </a>
      </section>` : ''
  return tapDocument(`<header class="guestIntro">
      <span class="receiptCheck" aria-hidden="true">&#10003;</span>
      <h1>Feedback <em>received.</em></h1>
      <p>${lowRating ? 'We’re sorry your visit fell short. Your feedback was sent privately to the business.' : 'Your feedback was received and shared privately with the business.'}</p>
    </header>
    ${reviewCard}
    ${lowRating ? `<section class="guestSection" aria-labelledby="guest-help">
      <h2 id="guest-help">Need help with this visit?</h2>
      <p>If you’re still at the location, ask a team member for help. Your feedback is anonymous, so the business can’t reply directly to this submission.</p>
    </section>` : ''}`, 200, review?.comment ? copyReceiptComment : undefined)
}
