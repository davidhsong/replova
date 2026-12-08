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
export async function renderTapReceipt(handoff?: TapReviewHandoff) {
  const copy = handoff?.comment
    ? '<div class="formField"><label for="review-comment">Copy your comment to reuse it on Google</label>' +
      '<textarea id="review-comment" readonly rows="3">\n' + escapePublicHtml(handoff.comment) + '</textarea></div>'
    : ''
  const review = handoff
    ? '<section class="reviewHandoff" aria-labelledby="public-review-title"><h2 id="public-review-title">Leave a public review</h2>' +
      '<p>You can also share your experience on Google, where your review will be public.</p>' +
      copy + '<a class="button light block" href="' + escapePublicHtml(handoff.url) +
      '" target="_blank" rel="noopener noreferrer">Write a Google review</a></section>'
    : ''
  const template = await publicV5Template('feedback-received')
  const markup = template.replace(/<div class="previewNote">[\s\S]*?<\/div>|<noscript>[\s\S]*?<\/noscript>/g, '')
    .replace(/<p class="portalLead">[\s\S]*?<\/p>/, '<p class="portalLead">Your private feedback was received.</p>')
    .replace(/<a class="button light block"[^>]*>[\s\S]*?<\/a>/, () => review)
  return publicV5Response('feedback-received', markup, 200, true)
}
