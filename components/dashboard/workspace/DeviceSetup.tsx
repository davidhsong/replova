'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { createFirstDeviceLocation } from '@/app/dashboard/pilot-actions'
import {
  completeDeviceTransfer, deviceSetupDrafts, deviceSetupStatus, findPackagedDevice,
  issueDeviceHandoff, markDeviceLinkWritten, saveDevicePlacement, startDeviceTapTest, viewAddedDevice,
} from '@/app/dashboard/devices/setup-actions'
import { ReplovaLoading } from '@/components/brand/ReplovaLoading'
import { deviceLabel, type DeviceDraft, type DeviceProduct } from '@/lib/deviceSetupModel'
import { Footer, NfcIcon, SetupOption, DeviceSummary, WriteDevice, preferredMethod, type Method } from './DeviceSetupParts'
import styles from './DeviceSetup.module.css'

type Step = 'entry' | 'placement' | 'handoff' | 'write' | 'test' | 'waiting' | 'ready'
type Handoff = { url: string; qr: string; expires: string }
type Location = { id: string; name: string }
const titles: Record<Step, string> = {
  entry: 'Add a device', placement: 'Where will it go?', handoff: 'Continue on your phone',
  write: 'Write the feedback link', test: 'Test your device', waiting: 'Tap the physical device now', ready: 'Device added',
}
const subscribeToHydration = () => () => {}
const clientReady = () => true
const serverReady = () => false
const onPhone = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  || navigator.maxTouchPoints > 1 && /Mac/i.test(navigator.platform)

export function DeviceSetup({ launch }: { launch?: string }) {
  const router = useRouter()
  const hydrated = useSyncExternalStore(subscribeToHydration, clientReady, serverReady)
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const requestId = useRef('')
  const activeOperation = useRef(false)
  const booted = useRef(false)
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<Step>('entry')
  const [draft, setDraft] = useState<DeviceDraft>()
  const [drafts, setDrafts] = useState<DeviceDraft[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [product, setProduct] = useState<DeviceProduct>('Tap')
  const [grant, setGrant] = useState<string>()
  const [code, setCode] = useState('')
  const [method, setMethod] = useState<Method>('iphone')
  const [handoff, setHandoff] = useState<Handoff>()
  const [expires, setExpires] = useState<string>()
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function run(label: string, operation: () => Promise<void>) {
    if (activeOperation.current) return
    activeOperation.current = true
    setError('')
    setNotice('')
    setBusy(label)
    try {
      await operation()
    } catch {
      setError('Couldn’t complete that step. Try again.')
    } finally {
      activeOperation.current = false
      setBusy('')
    }
  }
  function go(next: Step) {
    setStep(next)
    setError('')
    setNotice('')
  }
  async function makeHandoff(id: string) {
    const result = await issueDeviceHandoff(id)
    if (result.error) setError(result.error)
    else if (result.url && result.qr && result.expires) setHandoff({ url: result.url, qr: result.qr, expires: result.expires })
  }
  async function resume(value: DeviceDraft, useThisBrowser = onPhone()) {
    setDraft(value)
    setHandoff(undefined)
    setProduct(value.product)
    if (value.verified) go('ready')
    else if (useThisBrowser) go(value.packaged || value.written ? 'test' : 'write')
    else {
      go('handoff')
      await makeHandoff(value.id)
    }
  }
  async function handlePackaged(result: Awaited<ReturnType<typeof findPackagedDevice>>) {
    if (result.error) setError(result.error)
    else if (result.draft) await resume(result.draft)
    else if (result.product && result.grant) {
      setCode('')
      setProduct(result.product)
      setGrant(result.grant)
      requestId.current = crypto.randomUUID()
      go('placement')
    }
  }
  function openSetup(initial?: string) {
    setOpen(true)
    setMethod(preferredMethod())
    go('entry')
    setGrant(undefined)
    void run('Loading device setup…', async () => {
      const saved = await deviceSetupDrafts()
      setDrafts(saved.drafts)
      setLocations(saved.locations)
      if (initial === 'transfer') {
        const transfer = await completeDeviceTransfer()
        if (transfer.draft) await resume(transfer.draft, true)
        else await handlePackaged(transfer)
      } else if (initial && initial !== 'open') {
        const status = await deviceSetupStatus(initial)
        if (status.draft) await resume(status.draft)
        else setError(status.error)
      }
    })
  }

  useEffect(() => {
    if (launch && !booted.current) {
      booted.current = true
      queueMicrotask(() => openSetup(launch))
    }
    // A launch parameter opens setup once per page mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launch])
  useEffect(() => {
    if (open) dialog.current?.showModal()
  }, [open])
  useEffect(() => {
    if (open) heading.current?.focus()
  }, [step, open])
  useEffect(() => {
    if (!open || !draft || (step !== 'handoff' && step !== 'waiting')) return
    let stopped = false
    let checking = false
    const check = async () => {
      if (stopped || checking || document.visibilityState === 'hidden') return
      checking = true
      try {
        const result = await deviceSetupStatus(draft.id)
        if (!stopped && result.draft?.verified) {
          setDraft(result.draft)
          setError('')
          setStep('ready')
          router.refresh()
        }
      } catch {
        // Keep setup open for the next successful status check.
      } finally {
        checking = false
      }
    }
    const timer = window.setInterval(check, 2500)
    window.addEventListener('focus', check)
    return () => {
      stopped = true
      window.clearInterval(timer)
      window.removeEventListener('focus', check)
    }
  }, [draft, open, router, step])
  useEffect(() => {
    const deadline = step === 'waiting' ? expires : step === 'handoff' ? handoff?.expires : undefined
    if (!deadline) return
    const timer = window.setTimeout(() => {
      setError(step === 'handoff' ? 'This setup link expired. Get a fresh link.' : 'The tap test expired. Go back to start a new test.')
    }, Math.max(0, Date.parse(deadline) - Date.now()))
    return () => window.clearTimeout(timer)
  }, [expires, handoff, step])

  function close() {
    dialog.current?.close()
    setOpen(false)
    if (launch) {
      const url = new URL(window.location.href)
      url.searchParams.delete('setup')
      window.history.replaceState(null, '', url.pathname + url.search)
    }
    trigger.current?.focus()
  }
  function beginBlank() {
    setGrant(undefined)
    setProduct('Tap')
    requestId.current = crypto.randomUUID()
    go('placement')
  }
  function place(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    void run('Saving placement…', async () => {
      const result = await saveDevicePlacement({
        location: String(fields.get('location')), placement: String(fields.get('placement')),
        product, grant, request: requestId.current,
      })
      if (result.draft) await resume(result.draft)
      else setError(result.error)
    })
  }
  function addLocation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    fields.set('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone)
    void run('Creating location…', async () => {
      const result = await createFirstDeviceLocation(fields)
      if ('error' in result) setError(result.error)
      else if (!result.active) router.push('/dashboard/billing')
      else if (result.id && result.name) setLocations([{ id: result.id, name: result.name }])
    })
  }
  async function written(id: string) {
    const result = await markDeviceLinkWritten(id)
    if (result.error) setError(result.error)
    else {
      setDraft(previous => previous && { ...previous, written: true })
      go('test')
    }
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setNotice('Link copied.')
    } catch {
      setNotice('Select the link and copy it manually.')
    }
  }
  function startTest() {
    if (!draft) return
    void run('Starting tap test…', async () => {
      const result = await startDeviceTapTest(draft.id)
      if (result.error) setError(result.error)
      else {
        setExpires(result.expires)
        go('waiting')
      }
    })
  }
  function checkStatus() {
    if (!draft) return
    void run('Checking tap test…', async () => {
      const result = await deviceSetupStatus(draft.id)
      if (result.draft?.verified) {
        setDraft(result.draft)
        go('ready')
        router.refresh()
      } else if (result.expires && Date.parse(result.expires) <= Date.now()) {
        setError('The tap test expired. Go back to start a new test.')
      } else if (result.error) setError(result.error)
      else setNotice('Waiting for confirmation on your phone.')
    })
  }

  const blankSteps = step !== 'entry' && (step === 'placement' ? !grant : !draft?.packaged)
  const labels = blankSteps ? ['Placement', 'Write link', 'Test tap'] : ['Setup code', 'Placement', 'Test tap']
  const active = step === 'entry' ? 0 : step === 'placement' ? (blankSteps ? 0 : 1)
    : step === 'write' || (step === 'handoff' && blankSteps && !draft?.written) ? 1 : 2
  const summary = draft && <DeviceSummary product={draft.product} title={draft.placement}
    detail={deviceLabel(draft.product) + ' · ' + draft.location} />

  return <>
    <button type="button" ref={trigger} className={styles.toolbarButton} aria-haspopup="dialog" disabled={!hydrated || Boolean(busy) && !open} onClick={() => openSetup()}>
      <span aria-hidden="true">＋</span> Add device
    </button>
    {open && createPortal(<dialog ref={dialog} className={styles.dialog} aria-labelledby="device-setup-title" onCancel={event => {
      event.preventDefault()
      close()
    }} onChange={e => e.stopPropagation()} onSubmit={e => e.stopPropagation()}>
      <div className={styles.top}><span className={styles.crumb}><NfcIcon /> Live Devices <span aria-hidden="true">›</span> Device setup</span>
        <button type="button" className={styles.close} aria-label="Close device setup" onClick={close}>×</button>
      </div>
      <div className={styles.inner} aria-busy={Boolean(busy)}>
        {step === 'ready' ? <span className={styles.success} aria-hidden="true">✓</span> :
          <ol className={styles.steps} aria-label="Setup progress">{labels.map((label, i) =>
            <li key={label} aria-current={active === i ? 'step' : undefined} data-complete={i < active || undefined}>
              <span>{i < active ? '✓' : i + 1}</span>{label}</li>)}</ol>}
        <h2 tabIndex={-1} ref={heading} id="device-setup-title">{titles[step]}</h2>
        {step === 'entry' && <>
          <p className={styles.sub}>Have your device and an NFC-capable phone ready. For a boxed Replova device, scan the setup card with your phone camera or enter the printed code below.</p>
          <form onSubmit={event => {
            event.preventDefault()
            void run('Finding device…', async () => handlePackaged(await findPackagedDevice(code)))
          }}>
            <label className={styles.field} htmlFor="device-code">Setup code</label>
            <div className={styles.inline}>
              <input id="device-code" className={styles.code} required maxLength={24} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"
                value={code} onChange={e => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
              <button className={styles.primary} disabled={Boolean(busy)}>Find device</button>
            </div>
          </form>
          <details className={styles.help}><summary>See all setup steps</summary>
            <ol className={styles.instructions}>
              <li><strong>Identify the device.</strong> Use the private card for a boxed device. Choose <strong>Set up a blank NFC tag</strong> only for an unused, writable sticker or placard.</li>
              <li><strong>Choose the location and placement.</strong> Pick the branch, then name the exact spot customers will use, such as Front desk.</li>
              <li><strong>Continue on your phone.</strong> If you started on a computer, scan the QR code on the screen and sign in to the same workspace if asked.</li>
              <li><strong>Write the link on blank tags.</strong> Use the phone instructions. Boxed devices already contain a feedback link and skip this step.</li>
              <li><strong>Test and confirm.</strong> Put the device where customers will use it, start a tap test on your phone, and confirm the location and placement. After confirmation, the device appears in Live Devices.</li>
            </ol>
          </details>
          <div className={styles.separated}><SetupOption title="Set up a blank NFC tag" detail="Use your phone to write its feedback link."
            disabled={Boolean(busy)} onClick={beginBlank} /></div>
          {drafts.length > 0 && <div className={styles.separated}><h3>Continue a saved setup</h3>
            {drafts.map(value => <SetupOption key={value.id} dot={value.product === 'Dot'} title={value.placement}
              detail={deviceLabel(value.product) + ' · ' + value.location} disabled={Boolean(busy)}
              onClick={() => void run('Opening saved setup…', async () => {
                const result = await deviceSetupStatus(value.id)
                if (result.draft) await resume(result.draft)
                else setError(result.error)
              })} />)}
          </div>}
        </>}
        {step === 'placement' && <>
          <p className={styles.sub}>{grant ? 'Your ' + deviceLabel(product) + ' already has its link. Choose where its feedback should appear.'
            : 'Choose the tag’s location and give the spot a name you’ll recognize.'}</p>
          {grant && <DeviceSummary product={product} title={deviceLabel(product)} detail="Recognized from the setup card" />}
          {locations.length === 0 ? <form onSubmit={addLocation}>
            <p className={styles.box}>Enter the name of the branch or business where this device will be used. Select Create location, then enter the exact placement.</p>
            <label className={styles.field} htmlFor="device-new-location">Location name</label>
            <input id="device-new-location" name="name" required minLength={2} maxLength={200} placeholder="Location name" />
            <Footer back={() => go('entry')} label="Back"><button className={styles.primary} disabled={Boolean(busy)}>Create location</button></Footer>
          </form> : <form onSubmit={place}>
            {!grant && <fieldset className={styles.types}><legend className={styles.field}>What are you setting up?</legend>
              {(['Tap', 'Dot'] as const).map(value => <label key={value}>
                <input type="radio" name="product" value={value} checked={product === value} onChange={() => setProduct(value)} />{deviceLabel(value)}
              </label>)}</fieldset>}
            <div className={styles.row}>
              <div><label htmlFor="setup-location" className={styles.field}>Location</label><select id="setup-location" name="location" required defaultValue={locations.length === 1 ? locations[0].id : ''}>
                <option value="" disabled>Choose a location</option>
                {locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}
              </select></div>
              <div><label htmlFor="setup-placement" className={styles.field}>Placement name</label><input id="setup-placement" name="placement" required maxLength={100} placeholder="e.g. Pickup counter" /></div>
            </div>
            <Footer back={() => go('entry')} label="Back"><button className={styles.primary} disabled={Boolean(busy)}>Continue</button></Footer>
          </form>}
        </>}
        {step === 'handoff' && draft && <>
          <p className={styles.sub}>On your phone, open the camera and scan this QR code, or copy and send yourself the private setup link. Sign in to the same Replova workspace if asked. This window updates when your phone confirms the device.</p>
          {summary}
          {handoff && <div className={styles.handoff}>
            {/* Generated on the server from the private, short-lived handoff URL. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={handoff.qr} alt="Scan this QR code with your phone camera to continue device setup" width={180} height={180} />
            <div><h3>Scan with your phone camera</h3><p>{draft.packaged || draft.written ? 'Your phone will open the tap test for this placement.' : 'Your phone will open the NFC writing instructions.'}</p>
              <p>One use · Valid for 10 minutes from issue.</p>
              <div className={styles.transferLink}><input value={handoff.url} readOnly aria-label="Private setup link" onFocus={e => e.currentTarget.select()} />
                <button className={styles.secondary} type="button" onClick={() => void copy(handoff.url)}>Copy setup link</button></div>
            </div>
          </div>}
          <button className={styles.text} type="button" disabled={Boolean(busy)} onClick={() => void run('Generating setup link…', () => makeHandoff(draft.id))}>Get a fresh link</button>
          <Footer back={close} label="Save and close"><button className={styles.secondary} type="button"
            disabled={Boolean(busy)} onClick={() => void resume(draft, true)}>Use this browser</button></Footer>
        </>}
        {step === 'write' && draft && <WriteDevice draft={draft} method={method} setMethod={setMethod}
          copy={copy} close={close} busy={Boolean(busy)} run={run} setError={setError} written={() => written(draft.id)} />}
        {step === 'test' && <>
          <p className={styles.sub}>Confirm the correct placement opens before adding it to Live Devices. A test adds zero customer responses.</p>
          {summary}
          <div className={styles.box}><strong>Test it where customers will tap</strong>
            <ol className={styles.instructions}>
              <li>Place the device at its final spot, with the tap mark easy to reach.</li>
              <li>On your unlocked phone, select <strong>Start tap test</strong>. For Android, check that NFC is enabled.</li>
              <li>Hold the top of an iPhone or the back NFC area of an Android phone against the tap mark. Open the notification in the same browser you used to start the test.</li>
              <li>Check the business, location, and placement on the page. If they match, select <strong>Confirm this device</strong>, then <strong>View device</strong>.</li>
            </ol></div>
          <details className={styles.help}><summary>Nothing opens?</summary><ul>
            <li>Lift the phone away and tap again. On iPhone, close the camera or NFC writing app first. On Android, check that NFC is enabled.</li>
            <li>Try the tag away from metal, then test again in its final position.</li>
            <li>If a different placement opens, return to the intended tag. Each placement has its own link.</li>
          </ul></details>
          <Footer back={close} label="Save and close"><button type="button" className={styles.primary} disabled={Boolean(busy)} onClick={startTest}>Start tap test</button></Footer>
        </>}
        {step === 'waiting' && <>
          <p className={styles.sub}>Hold the unlocked phone against the NFC mark and open its notification.</p>
          {summary}
          <ReplovaLoading label="Waiting for tap confirmation…" />
          <p className={styles.small}>The test stays open for 10 minutes. If the wrong device opens, go back and tap the intended device. If time runs out, go back and start a fresh test.</p>
          <Footer back={() => go('test')} label="Back"><button type="button" className={styles.secondary} disabled={Boolean(busy)} onClick={checkStatus}>Check status</button></Footer>
        </>}
        {step === 'ready' && draft && <>
          <p className={styles.sub}>{draft.placement} is now in Live Devices. This setup added zero customer responses.</p>
          <dl className={styles.details}><dt>Device</dt><dd>{deviceLabel(draft.product)}</dd>
            <dt>Location</dt><dd>{draft.location}</dd><dt>Placement</dt><dd>{draft.placement}</dd>
            <dt>Verification</dt><dd>Phone tap confirmed</dd><dt>Customer responses added by setup</dt><dd>0</dd></dl>
          <Footer back={() => {
            setDrafts(previous => previous.filter(item => item.id !== draft.id))
            setDraft(undefined)
            go('entry')
          }} label="Add another device"><button type="button" className={styles.primary} disabled={Boolean(busy)} onClick={() => void run('Opening device directory?', async () => {
            const result = await viewAddedDevice(draft.id)
            if (result?.error) setError(result.error)
          })}>View device</button></Footer>
        </>}
        {busy && <ReplovaLoading label={busy} delay={200} />}
        {error && <p className={styles.error} role="alert">{error}</p>}
        {notice && <p className={styles.small} role="status">{notice}</p>}
      </div>
    </dialog>, document.body)}
  </>
}
