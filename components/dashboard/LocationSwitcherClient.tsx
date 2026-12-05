'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import styles from '@/app/dashboard/settings/SettingsLayout.module.css'

export default function LocationSwitcherClient({ locations, activeLocationId }: {
  locations: { id: string; name: string }[]
  activeLocationId: string
}) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [refreshing, refresh] = useTransition()
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(locations.some(site => site.id === activeLocationId) ? activeLocationId : '')

  async function change(id: string) {
    setSelected(id)
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/active-location', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ restaurantId: id }),
      })
      if (!response.ok) throw new Error('Location change failed')
      const url = new URL(window.location.href)
      url.searchParams.set('section', 'workspace')
      window.history.replaceState(null, '', url)
      refresh(() => router.refresh())
    } catch {
      setSelected(locations.some(site => site.id === activeLocationId) ? activeLocationId : '')
      setError('Could not change your default location.')
    } finally {
      setSaving(false)
    }
  }

  return <div>
    <label className={styles.locationPreference}>
      <strong>Default location</strong>
      <select value={selected} disabled={saving || refreshing} onChange={event => void change(event.target.value)}>
        {selected === '' && <option value="" disabled>Choose a location</option>}
        {locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}
      </select>
    </label>
    {error && <p role="alert">{error}</p>}
  </div>
}
