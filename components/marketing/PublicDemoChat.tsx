'use client'

import { useState } from 'react'
import { publicDemoReply } from '@/lib/publicDemoChat'
import { IndustryDemoLink } from './IndustryBooking'
import styles from './FeedbackDashboard.module.css'

export function PublicDemoChat() {
  const [submitted, setSubmitted] = useState(0)
  return <div className={styles.demoChat}>
    <header><strong>Ask Replova AI</strong><span>Demo</span></header>
    <div className={styles.chatHistory}>
      <p>Ask a question about your business.</p>
      <div role="status">
        {submitted > 0 && <IndustryDemoLink key={submitted}>{publicDemoReply}</IndustryDemoLink>}
      </div>
    </div>
    <form onSubmit={event => {
      event.preventDefault()
      const form = event.currentTarget
      const question = new FormData(form).get('question')
      if (typeof question !== 'string' || !question.trim()) return
      form.reset()
      setSubmitted(count => count + 1)
    }}>
      <input name="question" required maxLength={500} aria-label="Ask a sample question" placeholder="Ask about your feedback" />
      <button type="submit">Send</button>
    </form>
  </div>
}
