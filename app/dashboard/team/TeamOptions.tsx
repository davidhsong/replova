'use client'

import { useRef, useState } from 'react'
import { manageTeamOption } from './actions'
import { ChoiceMenu } from '@/components/dashboard/workspace/FilterMenus'
import { DeviceBusy } from '@/components/dashboard/workspace/DeviceBusy'
import type { TeamOption, TeamOptionKind } from '@/lib/workspaceTeam'
import layout from '@/components/dashboard/workspace/DeviceSetup.module.css'
import styles from './Team.module.css'

export function TeamOptions({options, usage}: {options:TeamOption[];usage:Record<string,number>}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [kind,setKind]=useState<TeamOptionKind>('department')
  const [edit,setEdit]=useState<{mode:'add'|'rename'|'remove';option?:TeamOption}>()
  const [name,setName]=useState('')
  const [replacement,setReplacement]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const label=kind==='title' ? 'job title' : 'department'
  const active=options.filter(option=>option.kind===kind)
  const assigned=edit?.option ? usage[edit.option.id] ?? 0 : 0
  const removing=edit?.mode==='remove'
  function choose(mode:'add'|'rename'|'remove',option?:TeamOption) {
    setEdit({mode,option}); setName(option?.name ?? ''); setReplacement(''); setError('')
  }
  async function save() {
    if (!edit || busy) return
    if (removing && assigned && !replacement) { setError('Choose a replacement first.'); return }
    setBusy(true)
    setError('')
    try {
      const result=await manageTeamOption(kind,edit.option?.id ?? null,removing ? null : name,replacement || null)
      if (result.error) setError(result.error)
      else setEdit(undefined)
    } catch { setError('Could not update the directory. Try again.') }
    finally { setBusy(false) }
  }
  return <>
    <button className={styles.manageButton} type="button" onClick={()=>{
      setKind('department'); setEdit(undefined); setError(''); dialog.current?.showModal()
    }}>Manage departments and job titles</button>
    <dialog ref={dialog} className={`${layout.dialog} ${styles.teamDialog}`} aria-labelledby="team-options-heading" onCancel={event=>{if (busy) event.preventDefault()}}>
      <div className={layout.dialogContent} inert={busy}>
        <div className={styles.dialogHead}>
          <div><h2 id="team-options-heading">Departments and job titles</h2><p>Manage the options people can select in the directory.</p></div>
          <button type="button" className={layout.close} aria-label="Close department and job title manager" onClick={()=>dialog.current?.close()}>×</button>
        </div>
        <div className={styles.dialogBody}>
          <div className={styles.optionToolbar}>
            <div className={styles.optionTabs} aria-label="Directory option type">
              {([['department','Departments'],['title','Job titles']] as const).map(([value,text])=>
                <button type="button" key={value} aria-pressed={kind===value} onClick={()=>{setKind(value);setEdit(undefined);setError('')}}>{text}</button>)}
            </div>
            <button type="button" className={layout.secondary} onClick={()=>choose('add')}>Add {label}</button>
          </div>
          {edit && <form className={styles.optionEditor} onSubmit={event=>{event.preventDefault();void save()}}>
            <strong>{removing ? `Remove ${edit.option?.name}?` : edit.mode==='rename' ? `Rename ${label}` : `New ${label}`}</strong>
            {removing ? assigned>0 ? <>
              <p>Assigned to {assigned} {assigned===1?'team member':'team members'}. Choose a replacement to move them before removing this option.</p>
              {active.length>1 ? <div className={styles.teamChoice}><ChoiceMenu label="Replacement" value={replacement}
                options={active.filter(option=>option.id!==edit.option?.id).map(option=>[option.id,option.name])}
                placeholder={'Choose replacement '+label} onSelect={setReplacement} /></div>
                : <p>Add another {label} first so these team members can be reassigned.</p>}
            </> : <p>This option will be removed from the directory.</p> :
              <label>Name<input required minLength={2} maxLength={kind==='title'?120:100} value={name} onChange={event=>setName(event.target.value)} /></label>}
            {error && <p className={layout.error} role="alert">{error}</p>}
            <div className={styles.optionActions}>
              <button className={layout.secondary} type="button" onClick={()=>setEdit(undefined)}>Cancel</button>
              <button className={removing ? styles.remove : layout.primary} disabled={removing && assigned>0 && active.length===1}>
                {removing ? 'Remove '+label : 'Save '+label}</button>
            </div>
          </form>}
          {active.length ? <ul className={styles.optionsList}>
            {active.map(option=><li key={option.id}>
              <div><strong>{option.name}</strong><small>{usage[option.id] ?? 0} assigned</small></div>
              <button className={layout.secondary} type="button" aria-label={'Rename '+option.name} onClick={()=>choose('rename',option)}>Rename</button>
              <button className={styles.remove} type="button" aria-label={'Remove '+option.name} onClick={()=>choose('remove',option)}>Remove</button>
            </li>)}
          </ul> : <p className={styles.optionEmpty}>No {label}s yet.</p>}
        </div>
      </div>
      {busy && <DeviceBusy label="Updating directory options…" />}
    </dialog>
  </>
}
