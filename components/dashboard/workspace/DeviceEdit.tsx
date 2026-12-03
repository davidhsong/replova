'use client'

import { useId, useRef, useState } from 'react'
import { editWorkspaceDevice } from '@/app/dashboard/workspace-actions'
import { DeviceBusy } from './DeviceBusy'
import layout from './DeviceSetup.module.css'
import styles from './WorkspaceViews.module.css'

export function DeviceEdit({ device, locations }: {
  device: { id:string; name:string | null; location_id:string; placement:string | null }
  locations: { id:string; name:string }[]
}) {
  const popup = useRef<HTMLDialogElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const title = useId()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  return <>
    <button type="button" className={styles.button} aria-label={'Edit ' + (device.name || 'device')}
      onClick={() => { setError(''); formRef.current?.reset(); popup.current?.showModal() }}>Edit</button>
    <dialog ref={popup} className={layout.dialog + ' ' + layout.editDialog} aria-labelledby={title}
      onCancel={event => { if (saving) event.preventDefault() }}>
      <div className={layout.dialogContent} inert={saving} aria-busy={saving}>
      <header className={layout.editHeader}><div><h2 id={title}>Edit device</h2>
        <p>{device.name || 'Feedback device'}</p></div>
        <button type="button" className={layout.close} aria-label="Close device editor" disabled={saving} onClick={() => popup.current?.close()}>×</button></header>
      <div className={layout.inner}>
        <form ref={formRef} onSubmit={async event => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          setError('')
          setSaving(true)
          try {
            const result = await editWorkspaceDevice(device.id,device.location_id,form)
            if (result.error) setError(result.error)
            else popup.current?.close()
          } catch { setError('Could not save this device. Try again.') }
          finally { setSaving(false) }
        }}>
          <div className={layout.editFields}>
          <label>Device name<input name="name" required maxLength={100} defaultValue={device.name ?? ''} />
            <small>The label your team sees in the directory.</small></label>
          <div className={layout.editLocation}><label>Location<select name="location" defaultValue={device.location_id}>
            {locations.map(location => <option key={location.id} value={location.id}>{location.name}</option>)}
          </select></label>
          <label>Placement<input name="placement" required maxLength={100} defaultValue={device.placement ?? ''} placeholder="e.g. Front counter" /></label></div>
          </div>
          {error && <p className={layout.error} role="alert">{error}</p>}
          <div className={layout.footer + ' ' + layout.editFooter}><button type="button" className={layout.secondary} onClick={()=>popup.current?.close()}>Cancel</button>
            <button className={layout.primary} disabled={saving}>Save device</button></div>
        </form>
      </div>
      </div>
      {saving && <DeviceBusy label="Saving device…" />}
    </dialog>
  </>
}
