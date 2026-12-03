'use client'

import { HeadingText } from '@/components/HeadingText'
import { AccountForm } from '@/components/auth/AccountForm'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import { createFirstDeviceLocation } from '@/app/dashboard/pilot-actions'
import styles from './SettingsLayout.module.css'
import { useState, useTransition } from 'react'
import { renameWorkspace, renameLocation, setFeedbackAnalysis } from './workspaceAction'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { IconSignOut } from '@/components/icons'
import GoogleBusinessWorkspaceSettings from '@/components/settings/GoogleBusinessWorkspaceSettings'
import { getSupabaseBrowser } from '@/utils/supabase/client'
import { ChangeOwnerEmail } from './ChangeOwnerEmail'

function Toggle({ on, onChange, disabled = false, label }: {
  label: string
  on: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className="simple-toggle"
      role="switch"
      aria-label={label}
      aria-checked={on}
      disabled={disabled}
      data-on={on}
      onClick={() => onChange(!on)}
    >
      <span />
    </button>
  )
}

type ReplySettings = {auto_reply_enabled: boolean; auto_reply_delay_hours: number}
type SettingsProps = {email:string; emailChange?:string; workspaceName:string; locations:{id:string;name:string}[]; integrations:boolean; provider:boolean; initial:ReplySettings | null; feedback: { id: string; name: string; enabled: boolean; exhausted: boolean } | null}

export default function SettingsControls({ email, emailChange, workspaceName, locations, integrations, provider, initial, feedback }: SettingsProps) {
  const router = useRouter()
  const [panel, setPanel] = useState('account')
  const categories = [['account','Account'], ['workspace','Workspace & locations'], ['feedback','Feedback'],
    ...(initial ? [['replies','Reply automation']] : []),
    ...(provider || integrations ? [['integrations','Integrations']] : [])]
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsResult, setSettingsResult] = useState<{ ok: boolean; message: string } | null>(null)
  const [replySettings, setReplySettings] = useState(initial ?? {auto_reply_enabled:false,auto_reply_delay_hours:2})
  const [savingAnalysis, startAnalysisUpdate] = useTransition()
  const [analysisMessage, setAnalysisMessage] = useState('')

  async function saveReplySettings() {
    setSavingSettings(true)
    setSettingsResult(null)
    try {
      const response = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(replySettings),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error ?? 'Could not save settings.')
      setSettingsResult({ ok: true, message: 'Saved.' })
      router.refresh()
    } catch (error) {
      setSettingsResult({ ok: false, message: error instanceof Error ? error.message : 'Could not save settings.' })
    } finally {
      setSavingSettings(false)
    }
  }

  async function signOut() {
    await getSupabaseBrowser().auth.signOut()
    window.location.replace('/signin')
  }

  return (
    <>
      <div className={styles.settings}>
        <header><h1><HeadingText display>Settings</HeadingText></h1></header>
        <div className={styles.layout}>
          <nav aria-label="Settings categories" className={styles.categories}>
            {categories.map(([id,label]) => <button type="button" key={id} aria-current={panel === id ? 'true' : undefined}
              onClick={() => setPanel(id)}>{label}</button>)}
          </nav>
          <div className={styles.panels}>
            {panel === 'account' && <section className={styles.panel}>
              <h2>Account</h2>
              {emailChange === 'remaining' && <p role="status" className={styles.securityHint}>One address confirmed. Open the link sent to the other address to finish the change.</p>}
              {emailChange === 'confirmed' && <p role="status" className={styles.securityHint}>Your current sign-in address is shown below.</p>}
              <div className={styles.row}><div><strong>Email address</strong><p>{email}</p></div>
                <button type="button" className="btn btn-quiet btn-sm" onClick={signOut}><IconSignOut s={13} /> Sign out</button></div>
              <ChangeOwnerEmail />
              <details className={styles.security}><summary>Change password</summary><AccountForm mode="change" embedded next="/dashboard/settings" /></details>
              <div className={styles.row}><strong>Delete account</strong><DeleteAccountControl /></div>
            </section>}
            {panel === 'workspace' && <section className={styles.panel}>
              <h2>Workspace &amp; locations</h2>
              <NameEditor label="Workspace name" name={workspaceName} save={renameWorkspace} />
              <h3>Locations</h3>
              {locations.map(location => <NameEditor key={location.id} label="Location name" name={location.name}
                save={renameLocation.bind(null,location.id)} />)}
              {locations.length === 0 && <NameEditor label="First location name" name="" save={async form => {
                form.set('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone)
                const result = await createFirstDeviceLocation(form)
                if ('error' in result) throw new Error(result.error)
                if (!result.active) router.push('/dashboard/billing')
              }} />}
            </section>}
            {panel === 'integrations' && <section className={styles.panel}>
              <h2>Integrations</h2>
              {provider && <Link href="/dashboard/settings/providers" className="btn btn-quiet">Provider integrations</Link>}
              {integrations && <GoogleBusinessWorkspaceSettings />}
            </section>}
        {panel === 'feedback' && <section id="feedback" className={styles.panel}>
          <h2>Feedback</h2>
          {feedback ? <>
            <div className="simple-setting-row">
              <div><strong>Automatically analyze written feedback</strong>
                <span>{feedback.name} · {feedback.enabled ? 'On' : 'Off'}. Analyze saved and new comments automatically. Ratings without a comment get a rating label.</span>
              </div>
              <Toggle label="Automatically analyze written feedback" on={feedback.enabled} disabled={savingAnalysis}
                onChange={enabled => startAnalysisUpdate(async () => {
                  setAnalysisMessage('')
                  try {
                    await setFeedbackAnalysis(feedback.id, enabled)
                    setAnalysisMessage('Feedback setting saved.')
                  } catch {
                    setAnalysisMessage('Could not save this setting. Refresh and try again.')
                  }
                })} />
            </div>
            {feedback.enabled && feedback.exhausted && <p>The analysis allowance for this location has been reached.</p>}
            {savingAnalysis && <div className={styles.saving}><ReplovaLoading delay={200} label="Saving feedback settings…" /></div>}
            <p role="status">{analysisMessage}</p>
          </> : <p>Add or select an active workspace location to manage automatic analysis.</p>}
        </section>}

            {panel === 'replies' && initial !== null && <section className={styles.panel}>
              <h2>Reply automation</h2>
              <p className={styles.replyIntro}>Manage how Replova responds to positive Google reviews.</p>
              <form className={styles.replyForm} onSubmit={event => { event.preventDefault(); void saveReplySettings() }}>
                <div className={styles.replyRow}>
                  <div><strong>Auto-reply</strong><p>Automatically reply to eligible 4- and 5-star reviews.</p></div>
                  <Toggle label="Auto-reply" on={replySettings.auto_reply_enabled} disabled={savingSettings}
                    onChange={value => setReplySettings(current => ({ ...current, auto_reply_enabled: value }))} />
                </div>
                <div className={styles.replyRow}>
                  <div><label htmlFor="replyDelay">Send delay</label><p id="reply-delay-note">Time to wait before posting an automatic reply.</p></div>
                  <select id="replyDelay" aria-describedby="reply-delay-note" disabled={savingSettings}
                    value={replySettings.auto_reply_delay_hours}
                    onChange={event => setReplySettings(current => ({ ...current, auto_reply_delay_hours: Number(event.target.value) }))}>
                    {Array.from({ length:24 }, (_, index) => index + 1).map(hours =>
                      <option key={hours} value={hours}>{hours} {hours === 1 ? 'hour' : 'hours'}</option>)}
                  </select>
                </div>
                <footer className={styles.replyFooter}>
                  <div role="status">
                    {savingSettings && <ReplovaLoading delay={200} label="Saving reply settings…" />}
                    {settingsResult && <span className={settingsResult.ok ? 'c-pos' : 'c-neg'}>{settingsResult.message}</span>}
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={savingSettings}>Save changes</button>
                </footer>
              </form>
            </section>}

          </div>
        </div>
      </div>
    </>
  )
}

function NameEditor({ label, name, save }: { label:string; name:string; save:(form:FormData) => Promise<void> }) {
  const [editing, setEditing] = useState(!name)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  return <div className={styles.row}>
    {!editing ? <><div><strong>{label}</strong><p>{name}</p></div>
      <button type="button" className="btn btn-quiet btn-sm" aria-label={'Edit ' + label.toLowerCase() + ': ' + name}
        onClick={() => setEditing(true)}>Edit</button></> :
      <form className={styles.editForm} onSubmit={event => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)
        setError('')
        start(async () => {
          try { await save(values); setEditing(false) }
          catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save. Try again.') }
        })
      }}>
        <label>{label}<input name="name" defaultValue={name} minLength={2} maxLength={200} required /></label>
        <button className="btn btn-quiet btn-sm" disabled={pending}>{name ? 'Save' : 'Create location'}</button>
        {name && <button type="button" className="btn btn-quiet btn-sm" onClick={() => { setEditing(false); setError('') }} disabled={pending}>Cancel</button>}
        {pending && <div className={styles.saving}><ReplovaLoading delay={200} label="Saving name…" /></div>}
        {error && <p role="alert">{error}</p>}
      </form>}
  </div>
}

function DeleteAccountControl() {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function deleteAccount() {
    setDeleting(true)
    setError(null)
    try {
      const response = await fetch('/api/account/delete', { method: 'POST' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error ?? 'Account deletion failed.')
      await getSupabaseBrowser().auth.signOut()
      window.location.replace('/')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Account deletion failed.')
      setDeleting(false)
    }
  }

  if (!confirming) {
    return <button type="button" className="settings-delete-link" onClick={() => setConfirming(true)}>Delete account</button>
  }

  return (
    <div className="settings-delete-confirm">
      <p>This permanently removes the account, reviews, replies, and billing records.</p>
      {error && <span className="c-neg">{error}</span>}
      <div>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setConfirming(false)} disabled={deleting}>Cancel</button>
        <button type="button" className="btn btn-danger btn-sm" onClick={deleteAccount} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete permanently'}</button>
      </div>
    </div>
  )
}
