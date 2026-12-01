'use client'

import { useRef, useState } from 'react'
import { deleteEmployee, saveEmployee, suggestTeamProfile } from './actions'
import type { TeamMember, TeamOption, TeamOptionKind } from '@/lib/workspaceTeam'
import { DeviceBusy } from '@/components/dashboard/workspace/DeviceBusy'
import { ChoiceMenu } from '@/components/dashboard/workspace/FilterMenus'
import layout from '@/components/dashboard/workspace/DeviceSetup.module.css'
import styles from './Team.module.css'

const newOption='new'
const matching=(options:TeamOption[], name:string) => options.find(option=>option.name.toLowerCase()===name.trim().toLowerCase())

function ProfileChoice({kind,label,options,value,onChange}: {
  kind:TeamOptionKind; label:string; options:TeamOption[]; value:string; onChange:(value:string)=>void
}) {
  const [adding,setAdding]=useState(false)
  const selected=matching(options,value)
  const custom=adding || Boolean(value && !selected)
  return <div className={styles.teamChoice}>
    <span>{label}</span>
    <ChoiceMenu label={label} value={custom ? newOption : selected?.id ?? ''} placeholder={'Choose '+label.toLowerCase()}
      options={[...options.map(option=>[option.id,option.name] as [string,string]),[newOption,'Add new '+label.toLowerCase()]]}
      onSelect={id=>{
        setAdding(id===newOption)
        onChange(options.find(option=>option.id===id)?.name ?? '')
      }} />
    {custom ? <><input type="hidden" name={'new_'+kind} value="1" />
      <input aria-label={'New '+label.toLowerCase()} name={kind} required minLength={2}
        maxLength={kind==='title'?120:100} value={value} onChange={event=>onChange(event.target.value)} placeholder={'Enter '+label.toLowerCase()} /></>
      : <input name={kind} type="hidden" value={value} />}
  </div>
}

export function TeamEditor({ member, options }: { member?:TeamMember; options:TeamOption[] }) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [editorKey,setEditorKey]=useState(0)
  const [error,setError]=useState('')
  const [confirm,setConfirm]=useState(false)
  const [busy,setBusy]=useState('')
  const [title,setTitle]=useState(member?.job_title ?? '')
  const [department,setDepartment]=useState(member?.department ?? '')
  const [responsibilities,setResponsibilities]=useState(member?.responsibilities ?? '')
  const [suggested,setSuggested]=useState(false)
  const headingId=member ? `team-editor-${member.id}` : 'add-team-member-title'

  async function submit(form?:FormData) {
    if (busy) return
    if (form && (!title.trim() || !department.trim())) {
      setError('Choose or add a job title and department.')
      return
    }
    setBusy(form?'Saving team member…':'Removing team member…')
    setError('')
    try {
      const result=form ? await saveEmployee(member?.id ?? null,form) : await deleteEmployee(member!.id)
      if (result.error) setError(result.error)
      else dialog.current?.close()
    } catch { setError('Something went wrong. Try again.') }
    finally { setBusy('') }
  }

  async function suggest() {
    if (busy) return
    setError('')
    setSuggested(false)
    setBusy('Drafting team profile…')
    try {
      const result=await suggestTeamProfile({title,department,responsibilities})
      if (result.draft) {
        const draft=result.draft
        setTitle(matching(options.filter(option=>option.kind==='title'),draft.title)?.name ?? draft.title)
        setDepartment(matching(options.filter(option=>option.kind==='department'),draft.department)?.name ?? draft.department)
        setResponsibilities(draft.responsibilities)
        setSuggested(true)
        setEditorKey(key=>key+1)
      } else setError(result.error ?? 'Could not draft this profile.')
    } catch { setError('Could not draft this profile. Try again.') }
    finally { setBusy('') }
  }

  return <>
    <button type="button" className={member ? layout.secondary : styles.addMember}
      aria-label={member ? 'Edit '+member.display_name : undefined}
      onClick={()=>{
        setError(''); setConfirm(false); setSuggested(false)
        setTitle(member?.job_title ?? ''); setDepartment(member?.department ?? ''); setResponsibilities(member?.responsibilities ?? '')
        dialog.current?.querySelector('form')?.reset()
        setEditorKey(key=>key+1)
        dialog.current?.showModal()
        dialog.current?.querySelector<HTMLInputElement>('input[name=name]')?.focus()
      }}>
      {member ? 'Edit' : <><span aria-hidden="true">+</span> Add team member</>}
    </button>
    <dialog ref={dialog} className={`${layout.dialog} ${styles.teamDialog}`} aria-labelledby={headingId}
      onCancel={event=>{if (busy) event.preventDefault()}}>
      <div className={layout.dialogContent} inert={Boolean(busy)}>
        <div className={styles.dialogHead}>
          <div><h2 id={headingId}>{confirm ? 'Remove team member?' : member ? 'Edit team member' : 'Add team member'}</h2>
            {!confirm && <p>Use the name customers are likely to mention in feedback.</p>}</div>
          <button type="button" className={layout.close} aria-label="Close team member editor" onClick={()=>dialog.current?.close()}>×</button>
        </div>
        <div className={styles.dialogBody}>
          {confirm ? <>
            <p>{member?.display_name} will leave the active directory. Existing Playbook history will be retained.</p>
            <div className={layout.footer}><button className={layout.secondary} type="button" onClick={()=>setConfirm(false)}>Back</button>
              <button type="button" className={styles.remove} onClick={()=>void submit()}>Remove team member</button></div>
          </> : <form onSubmit={event=>{event.preventDefault();void submit(new FormData(event.currentTarget))}}>
            <div className={styles.profileFields}>
              <label>Full name<input name="name" required minLength={2} maxLength={120} defaultValue={member?.display_name} /></label>
              <div className={styles.profileRole} key={editorKey}>
                <ProfileChoice kind="title" label="Job title" value={title} onChange={setTitle} options={options.filter(option=>option.kind==='title')} />
                <ProfileChoice kind="department" label="Department" value={department} onChange={setDepartment} options={options.filter(option=>option.kind==='department')} />
              </div>
              <fieldset className={styles.contactFields}>
                <legend>Contact information <small>Optional</small></legend>
                <p>Visible to the workspace owner.</p>
                <div className={styles.profileRole}>
                  <label>Email<input name="contact_email" type="email" maxLength={254} defaultValue={member?.contact_email} autoComplete="off" /></label>
                  <label>Phone<input name="contact_phone" type="tel" maxLength={50} defaultValue={member?.contact_phone} autoComplete="off" /></label>
                </div>
                <label>Contact notes<input name="contact_notes" maxLength={400} defaultValue={member?.contact_notes}
                  placeholder="Extension or best time to reach them" /></label>
              </fieldset>
              <label><span>Responsibilities <small>Optional</small></span>
                <textarea name="responsibilities" rows={4} maxLength={2000} value={responsibilities}
                  onChange={event=>setResponsibilities(event.target.value)} placeholder="Add a few words about what they do day to day." /></label>
              <div className={styles.aiDraft}>
                <p>{suggested ? 'Review and edit the suggested fields before saving.' : 'Choose a job title or describe the role to get a draft from Replova AI.'}</p>
                <button type="button" className={layout.secondary} onClick={()=>void suggest()}>Suggest with Replova AI</button>
              </div>
            </div>
            {error && <p className={layout.error} role="alert">{error}</p>}
            <div className={layout.footer}>{member && !member.is_workspace_owner ? <button className={styles.remove} type="button" onClick={()=>{setError('');setConfirm(true)}}>Remove team member</button>
              : <button className={layout.secondary} type="button" onClick={()=>dialog.current?.close()}>Cancel</button>}
              <button className={layout.primary}>{member ? 'Save changes' : 'Add team member'}</button></div>
          </form>}
          {confirm && error && <p className={layout.error} role="alert">{error}</p>}
        </div>
      </div>
      {busy && <DeviceBusy label={busy} />}
    </dialog>
  </>
}
