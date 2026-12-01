'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import styles from './DeviceSetup.module.css'

export function SetupDisclosure({ label, children }: { label:string; children:ReactNode }) {
  const [open,setOpen] = useState(false)
  const id = useId()
  return <div className={styles.help}>
    <button type="button" className={styles.disclosureToggle} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      {label}<span aria-hidden="true" />
    </button>
    <div id={id} className={styles.disclosureBody} data-open={open} inert={!open} aria-hidden={!open}>
      <div>{children}</div>
    </div>
  </div>
}

export function DeviceLocationPicker({ locations }: { locations:{id:string;name:string}[] }) {
  const [open,setOpen] = useState(false)
  const [selected,setSelected] = useState(locations.length===1 ? locations[0].id : '')
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()
  const options = useRef<HTMLDivElement>(null)
  const label = id+'-label'
  function close() {
    setOpen(false)
    button.current?.focus()
  }
  return <div className={styles.locationPicker}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}
    onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        close()
      }
      if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return
      event.preventDefault()
      const items = [...(options.current?.querySelectorAll<HTMLButtonElement>('[role=option]') ?? [])]
      const index = items.indexOf(document.activeElement as HTMLButtonElement)
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
        : event.key === 'ArrowDown' ? (index + 1) % items.length : index <= 0 ? items.length - 1 : index - 1
      setOpen(true)
      requestAnimationFrame(() => items[next]?.focus())
    }}>
    <span className={styles.field} id={label}>Location</span>
    <input name="location" type="hidden" value={selected} />
    <button type="button" ref={button} className={styles.locationTrigger} aria-labelledby={label+' '+id+'-value'}
      aria-haspopup="listbox" aria-controls={id} aria-expanded={open} onClick={() => setOpen(!open)}>
      <span id={id+'-value'}>{locations.find(location=>location.id===selected)?.name ?? 'Choose a location'}</span><i aria-hidden="true" />
    </button>
    <div className={styles.locationChoices} data-open={open} inert={!open} aria-hidden={!open}>
      <div id={id} ref={options} role="listbox" aria-labelledby={label}>
        {locations.map(location=><button type="button" key={location.id} role="option" aria-selected={selected===location.id}
          onClick={()=>{setSelected(location.id);close()}}>{location.name}</button>)}
      </div>
    </div>
  </div>
}
