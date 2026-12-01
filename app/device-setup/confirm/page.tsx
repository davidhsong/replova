import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { confirmDeviceTap } from '@/app/dashboard/devices/setup-actions'
import { deviceDraft, deviceSetupContext, readDeviceChallenge } from '@/lib/deviceSetup'
import { confirmPhoneTap } from '../phone/actions'
import { readPhoneSetup } from '@/lib/devicePhoneSetup'
import { digestDeviceToken } from '@/lib/deviceSetupSecrets'
import { deviceSetupPath, deviceSetupTestCookie, phoneSetupPath } from '@/lib/deviceSetupModel'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import styles from '@/components/dashboard/workspace/DeviceSetup.module.css'

export const metadata: Metadata = {
  title: 'Confirm device | Replova', referrer: 'no-referrer', robots: { index: false, follow: false },
}

export default async function ConfirmDevice({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const [{ result }, phone] = await Promise.all([searchParams,readPhoneSetup()])
  const context = phone ? null : await deviceSetupContext()
  const challenge = context && await readDeviceChallenge(context)
  const draft = phone?.draft ?? (context && challenge ? deviceDraft(context,challenge.row) : null)
  const test = phone?.jar.get(deviceSetupTestCookie)?.value
  const phoneActive = Boolean(phone && test && digestDeviceToken(test) === phone.row.test_digest &&
    phone.testActive)
  const active = phone ? phoneActive : challenge?.active
  const wrong = active && result === 'wrong'
  const matching = active && result === 'matched' && (phone?.row.observed_at ?? challenge?.row.observed_at) && !draft?.verified
  const business = phone?.business ?? context?.workspaces.find(workspace => workspace.id === challenge?.row.workspace_id)?.name
  const resume = phone ? phoneSetupPath : deviceSetupPath + '?setup=' + (draft?.id ?? 'open')
  const confirm = phone ? confirmPhoneTap : confirmDeviceTap
  if (draft?.verified) redirect(resume)
  return <main className={styles.phone}><section className={styles.phoneCard}>
    <ReplovaLogo variant="horizontal" height={17} />
    <h1>{wrong ? 'That’s a different device' : matching ? 'Did this tap open the right placement?' : 'Start a new tap test'}</h1>
    {matching && draft ? <>
      <p><strong>{draft.placement}</strong> · {draft.location}{business && business !== draft.location ? ' · ' + business : ''}<br />Confirm only if you opened this page by tapping that physical device.</p>
      <form action={confirm.bind(null,draft.id)}><button type="submit" className={styles.primary}>Confirm this device</button></form>
    </> : <><p>{wrong ? 'Return to the placement you just set up and tap its NFC mark.' : 'This test is no longer available. Return to device setup to try again.'}</p>
      <Link className={styles.secondary} href={resume}>Back to device setup</Link></>}
  </section></main>
}
