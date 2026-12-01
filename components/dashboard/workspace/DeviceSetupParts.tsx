'use client'

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import type { DeviceDraft, DeviceProduct } from '@/lib/deviceSetupModel'
import { SetupDisclosure } from './DeviceSetupMenus'
import styles from './DeviceSetup.module.css'

export type Method = 'browser' | 'iphone' | 'android'
const subscribeNfc = () => () => {}
const getServerNfc = () => false

type NfcReader = new () => {
  write(message: { records: { recordType: 'url'; data: string }[] }, options: {
    overwrite: false; signal: AbortSignal
  }): Promise<void>
}
function nfcReader() {
  if (typeof window === 'undefined' || !/Android/i.test(navigator.userAgent) || !window.isSecureContext || window.top !== window.self) return
  return (window as Window & { NDEFReader?: NfcReader }).NDEFReader
}
export function preferredMethod(): Method {
  if (nfcReader()) return 'browser'
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent) ? 'android' : 'iphone'
}

export function NfcIcon({ dot = false }: { dot?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={dot ? 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 10a3 3 0 0 1 0 4m3-6a6 6 0 0 1 0 8m3-10a9 9 0 0 1 0 12'
      : 'M5 3h13v15H5zM5 18l-2 3h18l-3-3M9 8a3 3 0 0 1 0 4m3-5.5a6 6 0 0 1 0 7'} />
  </svg>
}
export function DeviceSummary({ product, title, detail }: { product: DeviceProduct; title: string; detail: string }) {
  return <div className={styles.summary}><span className={styles.icon}><NfcIcon dot={product === 'Dot'} /></span>
    <div><strong>{title}</strong><small>{detail}</small></div></div>
}
export function SetupOption({ title, detail, onClick, dot = true, disabled }: {
  title: string; detail: string; onClick: () => void; dot?: boolean; disabled?: boolean
}) {
  return <button type="button" className={styles.option} onClick={onClick} disabled={disabled}>
    <span className={styles.icon}><NfcIcon dot={dot} /></span><span><strong>{title}</strong><small>{detail}</small></span>
    <span aria-hidden="true">›</span>
  </button>
}
export function Footer({ back, label, children }: { back: () => void; label: string; children: ReactNode }) {
  return <footer className={styles.footer}>
    <button type="button" className={styles.text} onClick={back}>{label}</button>{children}
  </footer>
}

export function WriteDevice({ draft, method, setMethod, copy, close, busy, run, setError, written }: {
  draft: DeviceDraft; method: Method; setMethod: (method: Method) => void; copy: (url: string) => Promise<void>
  close?: () => void; busy: boolean; run: (label: string, operation: () => Promise<void>) => Promise<void>
  setError: (error: string) => void; written: () => Promise<void>
}) {
  const supported = useSyncExternalStore(subscribeNfc,() => Boolean(nfcReader()),getServerNfc)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  function writeNfc() {
    const Reader = nfcReader()
    if (!Reader) {
      setMethod('android')
      return
    }
    void run('Waiting for NFC tag…', async () => {
      const controller = new AbortController()
      pending.current = controller
      const timer = window.setTimeout(() => controller.abort(), 45000)
      try {
        await new Reader().write({ records: [{ recordType: 'url', data: draft.publicUrl }] }, {
          overwrite: false, signal: controller.signal,
        })
      } catch (failure) {
        setMethod('android')
        setError(failure instanceof DOMException && failure.name === 'NotAllowedError'
          ? 'NFC permission was declined. You can write the link with NFC Tools.'
          : 'Couldn’t write to the tag. Check it’s blank and writable, or use NFC Tools.')
        return
      } finally {
        window.clearTimeout(timer)
        pending.current = null
      }
      await written()
    })
  }

  return <>
    <p className={styles.sub}>This is the single link customers will open when they tap this device.</p>
    <DeviceSummary product={draft.product} title={draft.placement}
      detail={(draft.product === 'Tap' ? 'Tap placard' : 'Dot sticker') + ' · ' + draft.location} />
    <div className={styles.modes} aria-label="Writing method">
      {([['browser','This browser'], ['iphone','iPhone · NFC Tools'], ['android','Android · NFC Tools']] as const)
        .filter(([value]) => value !== 'browser' || supported)
        .map(([value,label]) => <button type="button" key={value} aria-pressed={method === value}
          disabled={busy} onClick={() => { setMethod(value); setError('') }}>{label}</button>)}
    </div>
    {method === 'browser' ? <div className={styles.box}><strong>Write with this phone</strong>
      <ol className={styles.instructions}>
        <li>Unlock your Android phone, enable NFC, and keep the blank, writable tag nearby.</li>
        <li>Choose <strong>Write to blank tag</strong> and allow NFC access in Chrome.</li>
        <li>Hold the back NFC area of your phone against the tag until writing finishes. Continue to the tap test when prompted.</li>
      </ol></div> :
      <>
        <ol className={styles.instructions}>
          <li>Copy the device link below. Open NFC Tools and use its <strong>Read</strong> tab to check that the tag is blank and writable.</li>
          <li>Choose <strong>Write → Add a record → URL / URI</strong>. Enter the link once, including the HTTPS prefix, and save the record.</li>
          <li>Select <strong>Write</strong>. Hold the phone against the tag until the app reports success, then return here and choose <strong>I wrote the link</strong>.</li>
        </ol>
        <a className={styles.secondary} target="_blank" rel="noopener noreferrer" href={method === 'iphone'
          ? 'https://apps.apple.com/app/nfc-tools/id1252962749'
          : 'https://play.google.com/store/apps/details?id=com.wakdev.wdnfc'}>
          Get NFC Tools for {method === 'iphone' ? 'iPhone' : 'Android'} ↗</a>
      </>}
    <div className={styles.url}><input readOnly value={draft.publicUrl} aria-label="Public feedback link" onFocus={e => e.currentTarget.select()} />
      <button type="button" className={styles.text} onClick={() => void copy(draft.publicUrl)}>Copy link</button></div>
    <SetupDisclosure label="Tag won’t write?"><p>Check that NFC is on and the tag is blank and writable. Move the tag away from metal and try again, or use a different blank tag.</p></SetupDisclosure>
    <div className={styles.footer}>
      {close && <button type="button" className={styles.text} onClick={close}>Save and close</button>}
      <button type="button" className={styles.primary} disabled={busy} onClick={method === 'browser' ? writeNfc
        : () => void run('Saving write step…', written)}>{method === 'browser' ? 'Write to blank tag' : 'I wrote the link'}</button>
    </div>
  </>
}
