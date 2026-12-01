'use client'

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import styles from './WorkspaceViews.module.css'

type Point = {
  x:number; y:number; date:string; count:number; name:string; color:string;
  location?:string; placement?:string; type?:string;
}

export function DeviceChartPoints({ rows, width, height }: { rows:Point[][]; width:number; height:number }) {
  const [active, setActive] = useState<Point | null>(null)
  const [pinned, setPinned] = useState<Point | null>(null)
  const [tab, setTab] = useState('0-0')
  const root = useRef<HTMLDivElement>(null)
  const id = useId()
  const point = active ?? pinned

  useEffect(() => {
    const dismiss = (event:PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) {
        setActive(null)
        setPinned(null)
      }
    }
    document.addEventListener('pointerdown',dismiss)
    return () => document.removeEventListener('pointerdown',dismiss)
  },[])

  return <div ref={root} className={styles.chartPoints}>
    <svg viewBox={`0 0 ${width} ${height}`} onPointerLeave={() => setActive(null)}
      role="group" aria-label="Device response points. Use the arrow keys to explore.">
      {rows.map((row, series) => row.map((node, day) => {
        const key = series + '-' + day
        return <circle key={key} cx={node.x} cy={node.y} r={Math.min(10,width / (row.length * 2))}
          data-point={key} data-active={node === point} style={{ '--point-color':node.color } as CSSProperties}
          tabIndex={tab === key ? 0 : -1} role="button"
          aria-label={`${node.name}, ${node.date}, ${node.count} ${node.count === 1 ? 'response' : 'responses'}`}
          aria-pressed={pinned === node} aria-describedby={point === node ? id : undefined}
          onPointerEnter={event => { if (event.pointerType === 'mouse') setActive(node) }}
          onPointerLeave={() => setActive(null)}
          onFocus={() => { setTab(key); setActive(node) }} onBlur={() => setActive(null)}
          onClick={() => { setPinned(pinned === node ? null : node); setActive(null) }}
          onKeyDown={event => {
            const move = { ArrowLeft:[0,-1], ArrowRight:[0,1], ArrowUp:[-1,0], ArrowDown:[1,0] }[event.key]
            if (move) {
              event.preventDefault()
              const nextSeries = Math.max(0,Math.min(rows.length - 1,series + move[0]))
              const nextDay = Math.max(0,Math.min(row.length - 1,day + move[1]))
              root.current?.querySelector<SVGCircleElement>(`[data-point="${nextSeries}-${nextDay}"]`)?.focus()
            } else if (event.key === 'Escape') {
              setPinned(null)
              setActive(null)
            } else if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              setPinned(pinned === node ? null : node)
              setActive(pinned === node ? null : node)
            }
          }}
        />
      }))}
    </svg>
    {point && <div key={point.name + point.date + point.location + point.placement} id={id} role="tooltip" className={styles.pointTooltip}
      style={{ '--point-x':`${point.x / width * 100}%`, '--point-y':`${point.y / height * 100}%` } as CSSProperties}>
      <header><strong>{point.name}</strong><span>{point.type}</span></header>
      <dl>
        <div><dt>Date</dt><dd>{point.date}</dd></div>
        <div><dt>Responses</dt><dd>{point.count}</dd></div>
        {point.location && <div><dt>Location</dt><dd>{point.location}</dd></div>}
        {point.placement && <div><dt>Placement</dt><dd>{point.placement}</dd></div>}
      </dl>
    </div>}
  </div>
}
