'use client'

import { useEffect, useRef, useState } from 'react'
import { manageTeamOption, rankTeamTitles, saveManualTitleOrder } from './actions'
import { ChoiceMenu } from '@/components/dashboard/workspace/FilterMenus'
import { DeviceBusy } from '@/components/dashboard/workspace/DeviceBusy'
import type { TeamHierarchySettings, TeamOption, TeamOptionKind } from '@/lib/workspaceTeam'
import layout from '@/components/dashboard/workspace/DeviceSetup.module.css'
import styles from './Team.module.css'

export function TeamOptions({options, usage, hierarchy}: {options:TeamOption[];usage:Record<string,number>;hierarchy:TeamHierarchySettings}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [kind,setKind]=useState<TeamOptionKind>('department')
  const [edit,setEdit]=useState<{mode:'add'|'rename'|'remove';option?:TeamOption}>()
  const [name,setName]=useState('')
  const [replacement,setReplacement]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [ordering,setOrdering]=useState<{order:string[];version:number}>()
  const [orderError,setOrderError]=useState('')
  const [orderBusy,setOrderBusy]=useState('')
  const attempted=useRef('')
  const catalogKey=options.filter(option=>option.kind==='title' && option.authority_rank===null).map(option=>option.id+':'+option.name).join('|')
  useEffect(()=>{
    if (hierarchy.manual || !catalogKey) return
    const key=hierarchy.version+':'+catalogKey
    if (attempted.current===key) return
    attempted.current=key
    void rankTeamTitles(false,hierarchy.version).catch(()=>{})
  },[catalogKey,hierarchy.manual,hierarchy.version])
  const label=kind==='title' ? 'job title' : 'department'
  const active=options.filter(option=>option.kind===kind)
  const assigned=edit?.option ? usage[edit.option.id] ?? 0 : 0
  const removing=edit?.mode==='remove'
  const ordered=ordering ? ordering.order.map(id=>active.find(option=>option.id===id)).filter((option):option is TeamOption=>Boolean(option)) : active
  function move(index:number,offset:number) {
    setOrdering(current=>{
      if (!current || index+offset<0 || index+offset>=current.order.length) return current
      const order=[...current.order]
      const [id]=order.splice(index,1)
      order.splice(index+offset,0,id)
      return {...current,order}
    })
  }
  async function changeOrder(useAI:boolean) {
    if (busy || orderBusy || (!useAI && !ordering)) return
    setOrderBusy(useAI ? 'Ranking job titles…' : 'Saving hierarchy…')
    setOrderError('')
    try {
      const result=useAI ? await rankTeamTitles(true,hierarchy.version) : await saveManualTitleOrder(ordering!.order,ordering!.version)
      if (result.error) setOrderError(result.error)
      else setOrdering(undefined)
    } catch { setOrderError('Could not change the hierarchy. Try again.') }
    finally { setOrderBusy('') }
  }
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
      setKind('department'); setEdit(undefined); setError(''); setOrdering(undefined); setOrderError(''); dialog.current?.showModal()
    }}>Manage departments and job titles</button>
    <dialog ref={dialog} className={`${layout.dialog} ${styles.teamDialog}`} aria-labelledby="team-options-heading" onCancel={event=>{if (busy || orderBusy) event.preventDefault()}}>
      <div className={layout.dialogContent} inert={busy || Boolean(orderBusy)}>
        <div className={styles.dialogHead}>
          <div><h2 id="team-options-heading">Departments and job titles</h2><p>Manage the options people can select in the directory.</p></div>
          <button type="button" className={layout.close} aria-label="Close department and job title manager" onClick={()=>dialog.current?.close()}>×</button>
        </div>
        <div className={styles.dialogBody}>
          <div className={styles.optionToolbar}>
            <div className={styles.optionTabs} aria-label="Directory option type">
              {([['department','Departments'],['title','Job titles']] as const).map(([value,text])=>
                <button type="button" key={value} aria-pressed={kind===value} onClick={()=>{setKind(value);setEdit(undefined);setError('');setOrdering(undefined);setOrderError('')}}>{text}</button>)}
            </div>
            {!ordering && <button type="button" className={layout.secondary} onClick={()=>choose('add')}>Add {label}</button>}
          </div>
          {kind==='title' && active.length>0 && <section className={styles.hierarchy} aria-label="Job title hierarchy">
            <div><strong>Authority order</strong><p>Highest authority first. The Team directory and Replova AI use this order.</p></div>
            {!ordering && !edit && active.length>1 && <div className={styles.hierarchyActions}>
              <button type="button" className={layout.secondary} onClick={()=>{setOrderError('');setOrdering({order:active.map(option=>option.id),version:hierarchy.version})}}>Change order</button>
              <button type="button" className={layout.secondary} onClick={()=>void changeOrder(true)}>Rank with Replova AI</button>
            </div>}
            {orderError && <p className={layout.error} role="alert">{orderError}</p>}
            {ordering ? <p>Use the arrows to move titles, then save your order.</p> : <p>{hierarchy.manual ? 'Using your custom order.' : active.some(option=>option.authority_rank===null) ? 'Using title cues until AI ranking is available.' : 'Using the automatic order.'}</p>}
          </section>}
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
          {ordered.length ? <ul className={styles.optionsList}>
            {ordered.map((option,index)=><li key={option.id}>
              <div className={styles.optionName}>{kind==='title' && <span className={styles.rank} aria-label={'Position '+(index+1)}>{index+1}</span>}
                <div><strong>{option.name}</strong><small>{usage[option.id] ?? 0} assigned</small></div></div>
              {ordering ? <>
                <button className={layout.secondary} type="button" aria-label={'Move '+option.name+' up'} disabled={index===0} onClick={()=>move(index,-1)}>↑</button>
                <button className={layout.secondary} type="button" aria-label={'Move '+option.name+' down'} disabled={index===ordered.length-1} onClick={()=>move(index,1)}>↓</button>
              </> : <>
                <button className={layout.secondary} type="button" aria-label={'Rename '+option.name} onClick={()=>choose('rename',option)}>Rename</button>
                <button className={styles.remove} type="button" aria-label={'Remove '+option.name} onClick={()=>choose('remove',option)}>Remove</button>
              </>}
            </li>)}
          </ul> : <p className={styles.optionEmpty}>No {label}s yet.</p>}
          {ordering && <div className={layout.footer}>
            <button type="button" className={layout.secondary} onClick={()=>{setOrdering(undefined);setOrderError('')}}>Cancel</button>
            <button type="button" className={layout.primary} onClick={()=>void changeOrder(false)}>Save hierarchy</button>
          </div>}
        </div>
      </div>
      {(busy || orderBusy) && <DeviceBusy label={orderBusy || 'Updating directory options…'} />}
    </dialog>
  </>
}
