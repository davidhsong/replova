'use client'

import { useState, useSyncExternalStore } from 'react'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import { savePhoneWrite, startPhoneTapTest } from './actions'
import { type DeviceDraft, deviceLabel } from '@/lib/deviceSetupModel'
import { DeviceSummary, WriteDevice, preferredMethod, type Method } from '@/components/dashboard/workspace/DeviceSetupParts'
import { SetupDisclosure } from '@/components/dashboard/workspace/DeviceSetupMenus'
import styles from '@/components/dashboard/workspace/DeviceSetup.module.css'

const subscribe = () => () => {}
const serverMethod = (): Method => 'iphone'

export function PhoneDeviceSetup({ draft, expired }: { draft: DeviceDraft; expired?: boolean }) {
  const automaticMethod = useSyncExternalStore(subscribe,preferredMethod,serverMethod)
  const [chosen,setMethod] = useState<Method>()
  const [step,setStep] = useState(draft.verified ? 'done' : draft.written ? 'test' : 'write')
  const [busy,setBusy] = useState('')
  const [error,setError] = useState(expired && !draft.verified ? 'This tap test expired. Start a fresh test below.' : '')
  const [notice,setNotice] = useState('')

  async function run(label: string, task: () => Promise<void>) {
    if (busy) return
    setBusy(label)
    setError('')
    setNotice('')
    try { await task() }
    catch { setError('Could not complete that step. Try again.') }
    finally { setBusy('') }
  }
  async function written() {
    const result = await savePhoneWrite()
    if (result.error) setError(result.error)
    else setStep('test')
  }

  return <div className={styles.phoneSetup}>
    <h1>{step==='done' ? 'Device added' : step==='write' ? 'Write the feedback link' : step==='waiting' ? 'Tap the physical device now' : 'Test your device'}</h1>
    {step==='write' ? <WriteDevice draft={draft} method={chosen ?? automaticMethod} setMethod={setMethod}
      busy={Boolean(busy)} run={run} written={written} setError={setError}
      copy={async url=>{
        try { await navigator.clipboard.writeText(url); setNotice('Link copied.') }
        catch { setNotice('Select the link and copy it manually.') }
      }} /> : <>
      <DeviceSummary product={draft.product} title={draft.placement} detail={deviceLabel(draft.product)+' · '+draft.location} />
      {step==='done' && <p>Your device is ready. Return to Live Devices on your computer to see it in the directory.</p>}
      {step==='test' && <>
        <ol className={styles.instructions}>
          <li>Set the device in its permanent spot with the tap mark easy to reach.</li>
          <li>Select <strong>Start tap test</strong>. Hold the top of your unlocked iPhone or the NFC area on the back of your Android phone against the tag.</li>
          <li>Open the notification in this browser. Check the business, location and placement, then select <strong>Confirm this device</strong>.</li>
        </ol>
        <SetupDisclosure label="Nothing opens?"><p>Close the NFC writing app first. Check that NFC is enabled on Android, lift your phone briefly, then tap again away from metal.</p></SetupDisclosure>
        <button type="button" className={styles.primary} disabled={Boolean(busy)} onClick={()=>void run('Starting tap test…',async()=>{
          const result = await startPhoneTapTest()
          if (result.error) setError(result.error)
          else setStep('waiting')
        })}>Start tap test</button>
      </>}
      {step==='waiting' && <><p>Tap the device within ten minutes and open the notification in this browser.</p>
        <button type="button" className={styles.secondary} onClick={()=>setStep('test')}>Back to tap test</button></>}
    </>}
    {busy && <ReplovaLoading label={busy} delay={200} />}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </div>
}
