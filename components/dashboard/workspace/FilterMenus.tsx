'use client'

import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import styles from './WorkspaceViews.module.css'

const MenuContext = createContext<{ id:string; set:(id:string) => void }>({ id:'', set:() => {} })

export function FilterMenus({ children }: { children: ReactNode }) {
  const [id, set] = useState('')
  useEffect(() => {
    function close(event: PointerEvent) {
      if (event.target instanceof Element && !event.target.closest('[data-filter-menu]')) set('')
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])
  return <MenuContext.Provider value={{ id, set }}>{children}</MenuContext.Provider>
}

function FilterMenu({ label, title, icon, date, children }: {
  label: string; title?: string; icon?: ReactNode; date?: boolean; children: ReactNode
}) {
  const { id, set } = useContext(MenuContext)
  const ownId = useId()
  const open = id === ownId
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const options = panel.current
    const button = trigger.current
    if (!options || !button) return
    if (!open) {
      delete options.dataset.visible
      if (!options.matches(':popover-open')) return
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        options.hidePopover()
        return
      }
      const timer = window.setTimeout(() => options.hidePopover(), 180)
      return () => window.clearTimeout(timer)
    }
    const place = () => {
      const anchor = button.getBoundingClientRect()
      const viewportWidth = document.documentElement.clientWidth
      const viewportHeight = document.documentElement.clientHeight
      const margin = 8
      const gap = 4
      const below = viewportHeight - anchor.bottom - gap - margin
      const above = anchor.top - gap - margin
      const naturalHeight = Math.min(260, options.scrollHeight + 2)
      const opensAbove = below < naturalHeight && above > below
      const height = Math.max(0, Math.min(naturalHeight, opensAbove ? above : below))
      options.style.setProperty('--menu-min-width', Math.min(anchor.width, viewportWidth - margin * 2) + 'px')
      options.style.setProperty('--menu-height', height + 'px')
      const left = Math.max(margin, Math.min(anchor.left, viewportWidth - margin - options.offsetWidth))
      options.style.setProperty('--menu-left', left + 'px')
      options.style.setProperty('--menu-top', Math.max(margin, opensAbove ? anchor.top - gap - options.offsetHeight : anchor.bottom + gap) + 'px')
      options.toggleAttribute('data-above', opensAbove)
    }
    if (!options.matches(':popover-open')) options.showPopover()
    place()
    // Commit the starting geometry before revealing the top-layer panel.
    options.getBoundingClientRect()
    options.dataset.visible = ''
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open])
  function close() {
    set('')
    trigger.current?.focus({ preventScroll: true })
  }
  return <div className={styles.filterMenu} data-filter-menu="" data-open={open} data-dates-menu={date || undefined}
    onBlur={event => { if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) set('') }}
    onKeyDown={event => {
      if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); return }
      if (!date && ['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
        event.preventDefault()
        const buttons = [...(panel.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
        const index = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
          : event.key === 'ArrowDown' ? (current + 1) % buttons.length : current <= 0 ? buttons.length - 1 : current - 1
        if (!open) set(ownId)
        requestAnimationFrame(() => buttons[index]?.focus())
      }
    }}>
    <button type="button" ref={trigger} className={styles.filterTrigger} aria-label={label} aria-controls={ownId}
      aria-expanded={open} title={title ? label + ': ' + title : label} data-date-toggle={date || undefined}
      onClick={() => open ? close() : set(ownId)}>
      {icon}{title && <><span>{title}</span><i aria-hidden="true">⌄</i></>}
    </button>
    <div id={ownId} ref={panel} className={styles.filterOptions} popover="manual" inert={!open} aria-hidden={!open}>
      {children}
    </div>
  </div>
}

export function FilterSelect({ name, label, value, options }: {
  name: string; label: string; value?: string; options: [string, string][]
}) {
  const { set } = useContext(MenuContext)
  const input = useRef<HTMLInputElement>(null)
  const [choice, setChoice] = useState(value)
  const selected = options.find(([key]) => key === choice) ?? options[0] ?? ['',label]
  return <FilterMenu label={label} title={selected[1]}>
    <input name={name} type="hidden" defaultValue={selected[0]} ref={input} />
    {options.map(([key, text]) => <button type="button" key={key} aria-pressed={key === selected[0]} onClick={event => {
      const form = input.current?.form
      if (input.current) input.current.value = key
      setChoice(key)
      dismissMenu(event, set)
      if (name === 'range' && key === 'custom') {
        form?.querySelector<HTMLButtonElement>('[data-date-toggle]')?.click()
        return
      }
      if (name === 'range') for (const date of ['start','end']) {
        const field = form?.elements.namedItem(date)
        if (field instanceof HTMLInputElement) field.value = ''
      }
      form?.dispatchEvent(new CustomEvent('dashboard-filter-submit', { detail:name }))
    }}>{text}</button>)}
  </FilterMenu>
}

export function ChoiceMenu({label, value, options, onSelect, placeholder}: {
  label:string; value:string; options:[string,string][]; onSelect:(value:string)=>void; placeholder:string
}) {
  const {set}=useContext(MenuContext)
  return <FilterMenu label={label} title={options.find(([id])=>id===value)?.[1] ?? placeholder}>
    {options.map(([id,text])=><button key={id} type="button" aria-pressed={id===value} onClick={event=>{
      dismissMenu(event,set)
      onSelect(id)
    }}>{text}</button>)}
  </FilterMenu>
}

export function DateRangeMenu({ start, end, icon }: { start?: string; end?: string; icon: ReactNode }) {
  const { set } = useContext(MenuContext)
  return <FilterMenu label="Custom dates" icon={icon} date>
    <label>Start <input type="date" name="start" defaultValue={start} /></label>
    <label>End <input type="date" name="end" defaultValue={end} /></label>
    <button type="submit" onClick={event => {
      const range = event.currentTarget.form?.elements.namedItem('range')
      if (range instanceof HTMLInputElement) range.value = 'custom'
      dismissMenu(event,set)
    }}>Apply dates</button>
  </FilterMenu>
}

function dismissMenu(event: MouseEvent<HTMLButtonElement>, set: (id:string)=>void) {
  const trigger = event.currentTarget.closest('[data-filter-menu]')?.querySelector<HTMLButtonElement>(':scope > button')
  set('')
  trigger?.focus({ preventScroll:true })
}
