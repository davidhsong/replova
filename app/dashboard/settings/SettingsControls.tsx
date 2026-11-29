'use client'

import { HeadingText } from '@/components/HeadingText'
import { useState, useTransition } from 'react'
import { renameWorkspace, setFeedbackAnalysis } from './workspaceAction'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { IconSignOut } from '@/components/icons'
import GoogleBusinessWorkspaceSettings from '@/components/settings/GoogleBusinessWorkspaceSettings'
import { getSupabaseBrowser } from '@/lib/supabase'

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
type SettingsProps = {email:string; workspaceName:string; integrations:boolean; provider:boolean; initial:ReplySettings | null; feedback: { id: string; name: string; enabled: boolean; exhausted: boolean } | null}

export default function SettingsControls({ email, workspaceName, integrations, provider, initial, feedback }: SettingsProps) {
  const router = useRouter()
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
      <header className="page-header product-page-header">
        <div className="t-eyebrow">Workspace / Settings</div>
        <h1><HeadingText display>Settings</HeadingText></h1>
        <p>Manage your account, workspace and locations.</p>
      </header>

      <div className="page-body simple-settings">
        <section className="simple-settings-section simple-account-section">
          <div className="simple-section-heading">
            <div>

              <h2><HeadingText>Account</HeadingText></h2>
              <p>{email || 'Signed-in account'}</p>
            </div>
            <button type="button" className="btn btn-quiet btn-sm" onClick={signOut}><IconSignOut s={13} /> Sign out</button>
          </div>
          <Link href="/update-password?mode=change">Change password</Link> · <Link href="/dashboard/billing">Billing</Link>
          <DeleteAccountControl />
        </section>
        <section className="simple-settings-section">
          <h2>Workspace and locations</h2>
          <form action={renameWorkspace}><label>Workspace name <input name="name" required minLength={2} maxLength={200} defaultValue={workspaceName} /></label> <button className="btn btn-quiet">Save name</button></form>
          <Link href="/dashboard/tap">Manage locations and placements</Link>
        </section>
        {provider && <Link href="/dashboard/settings/providers" className="btn btn-quiet">Provider integrations</Link>}
        {integrations && <GoogleBusinessWorkspaceSettings />}

        <section id="feedback" className="simple-settings-section">
          <h2>Feedback</h2>
          {feedback ? <>
            <div className="simple-setting-row">
              <div><strong>Automatically analyze written feedback</strong>
                <span>{feedback.name} · {feedback.enabled ? 'On' : 'Off'}. Turning this on processes eligible saved comments and new feedback.</span>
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
            <span role="status">{savingAnalysis ? 'Saving…' : analysisMessage}</span>
          </> : <p>Add or select an active workspace location to manage automatic analysis.</p>}
        </section>

        {initial !== null && <section className="simple-settings-section">
          <div className="simple-section-heading">
            <div>
              <span>03</span>
              <h2><HeadingText>Reply automation</HeadingText></h2>
              <p>Keep replies manual, or automatically send safe high-rating responses.</p>
            </div>
          </div>

            <div className="simple-setting-rows">
              <div className="simple-setting-row">
                <div><strong>Auto-reply</strong><span>Only positive 4- and 5-star reviews.</span></div>
                <Toggle
                  label="Auto-reply"
                  on={replySettings.auto_reply_enabled}
                  onChange={value => setReplySettings(current => ({ ...current, auto_reply_enabled: value }))}
                  disabled={savingSettings}
                />
              </div>
              <label className="simple-setting-row" htmlFor="replyDelay">
                <div><strong>Send delay</strong><span>Wait before publishing an automatic reply.</span></div>
                <select
                  id="replyDelay"
                  value={replySettings.auto_reply_delay_hours}
                  onChange={event => setReplySettings(current => ({ ...current, auto_reply_delay_hours: Number(event.target.value) }))}
                >
                  {[1, 2, 4, 8, 12, 24].map(hours => <option key={hours} value={hours}>{hours} hour{hours === 1 ? '' : 's'}</option>)}
                </select>
              </label>
            </div>

          <div className="simple-settings-actions">
            <button type="button" className="btn btn-primary" onClick={saveReplySettings} disabled={savingSettings}>
              {savingSettings ? 'Saving…' : 'Save changes'}
            </button>
            {settingsResult && <span className={settingsResult.ok ? 'c-pos' : 'c-neg'}>{settingsResult.message}</span>}
          </div>
        </section>}

      </div>
    </>
  )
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
