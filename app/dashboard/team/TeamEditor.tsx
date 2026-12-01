'use client'

import { useRef, useState } from 'react'
import { deleteEmployee, saveEmployee } from './actions'
import type { TeamMember } from '@/lib/workspaceTeam'
import { DeviceBusy } from '@/components/dashboard/workspace/DeviceBusy'
import layout from '@/components/dashboard/workspace/DeviceSetup.module.css'
import styles from './Team.module.css'

export function TeamEditor({ member }: { member?:TeamMember }) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [error,setError]=useState('')
  const [confirm,setConfirm]=useState(false)
  const [busy,setBusy]=useState('')
  async function submit(form?:FormData) {
    if(busy) return
    setBusy(form?'Saving employee…':'Removing employee…')
    setError('')
    try {
      const result=form?await saveEmployee(member?.id ?? null,form):await deleteEmployee(member!.id)
      if(result.error) setError(result.error)
      else dialog.current?.close()
    } catch {setError('Something went wrong. Try again.')}
    finally {setBusy('')}
  }
  return <>
    <button type="button" className={member?layout.secondary:`${layout.primary} ${styles.addMember}`}
      aria-label={member?'Edit '+member.display_name:undefined}
      onClick={()=>{setError('');setConfirm(false);dialog.current?.querySelector('form')?.reset();dialog.current?.showModal()}}>
      {member ? 'Edit' : <><span aria-hidden="true">+</span> Add team member</>}
    </button>
    <dialog ref={dialog} className={layout.dialog} aria-labelledby={member ? `team-editor-${member.id}` : 'add-team-member-title'} onCancel={event=>{if(busy)event.preventDefault()}}>
      <div className={layout.dialogContent} inert={Boolean(busy)}>
        <div className={layout.top}><span className={layout.crumb}>Team</span>
          <button type="button" className={layout.close} aria-label="Close employee editor" onClick={()=>dialog.current?.close()}>×</button></div>
        <div className={layout.inner}>
          <h2 id={member ? `team-editor-${member.id}` : 'add-team-member-title'}>{confirm ? 'Remove employee?' : member ? 'Edit team member' : 'Add team member'}</h2>
          {confirm ? <><p>{member?.display_name} will leave the active directory. Existing Playbook history will be retained.</p>
            <div className={layout.footer}><button className={layout.secondary} type="button" onClick={()=>setConfirm(false)}>Back</button>
              <button type="button" className={styles.remove} onClick={()=>void submit()}>Remove employee</button></div></> :
            <form onSubmit={event=>{event.preventDefault();void submit(new FormData(event.currentTarget))}}>
              {!member && <p className={styles.editorIntro}>Enter the person’s name and role. Replova uses the name to find mentions in customer feedback.</p>}
              <div className={layout.editFields}>
                <label>Full name<input name="name" required minLength={2} maxLength={120} defaultValue={member?.display_name} /></label>
                <div className={layout.editLocation}>
                  <label>Job title<input name="title" required minLength={2} maxLength={120} defaultValue={member?.job_title} /></label>
                  <label>Department <small>Optional</small><input name="department" maxLength={100} defaultValue={member?.department} /></label>
                </div>
                <label>Responsibilities <small>Optional</small><textarea name="responsibilities" maxLength={2000} defaultValue={member?.responsibilities} /></label>
              </div>
              <div className={layout.footer}>{member ? <button className={styles.remove} type="button" onClick={()=>setConfirm(true)}>Remove employee</button>
                : <button className={layout.secondary} type="button" onClick={()=>dialog.current?.close()}>Cancel</button>}
                <button className={layout.primary}>{member ? 'Save changes' : 'Add team member'}</button></div>
            </form>}
          {error && <p className={layout.error} role="alert">{error}</p>}
        </div>
      </div>
      {busy && <DeviceBusy label={busy} />}
    </dialog>
  </>
}
