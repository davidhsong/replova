'use client'

import { useState } from 'react'
import YouTubeAutoPublishingSettings from '@/components/YouTubeAutoPublishingSettings'

export default function Automation() {
  const [notice, setNotice] = useState('')
  async function disableDrafts() {
    const response = await fetch('/api/youtube/automation/settings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ automaticDraftingEnabled: false }) })
    setNotice(response.ok ? 'Automatic drafting is off.' : 'No connected automation could be updated.')
  }
  return <section><h1>YouTube automation</h1><button className="btn btn-quiet" onClick={disableDrafts}>Disable automatic drafting</button><p role="status">{notice}</p><YouTubeAutoPublishingSettings /></section>
}
