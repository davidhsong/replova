'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { NavItemIcon, type NavIconName } from './NavItemIcon'
import styles from './VisitWorkflow.module.css'

type Step = { title: string; text: string; icon: NavIconName }

const homeSteps: readonly Step[] = [
  { title: 'collect', text: 'customers tap dot or tap to leave anonymous feedback.', icon: 'tap' },
  { title: 'understand', text: 'group recurring issues and bring in relevant business context.', icon: 'document' },
  { title: 'investigate', text: 'ai agents look for possible causes in the available evidence.', icon: 'research' },
  { title: 'act', text: 'use a playbook or run a workflow within your guardrails.', icon: 'play' },
  { title: 'improve', text: 'check later feedback to see whether the issue improves.', icon: 'trend' },
]

const coreSteps: readonly Step[] = [
  { title: 'collect feedback', text: 'start with anonymous first-party feedback from a phone tap.', icon: 'reply' },
  { title: 'retrieve context', text: 'bring in relevant business information you authorize.', icon: 'document' },
  { title: 'investigate', text: 'have ai agents look for causes supported by evidence.', icon: 'research' },
  { title: 'apply guardrails', text: 'check which actions are permitted and which need approval.', icon: 'controls' },
  { title: 'act on the issue', text: 'generate a playbook or run an authorized workflow.', icon: 'play' },
  { title: 'check the result', text: 'monitor later feedback to see whether the fix helps.', icon: 'trend' },
]

export function VisitWorkflow({ core = false }: { core?: boolean }) {
  const steps = core ? coreSteps : homeSteps
  const flow = useRef<HTMLOListElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!flow.current || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setVisible(true)
      observer.disconnect()
    }, { threshold: .18 })
    observer.observe(flow.current)
    return () => observer.disconnect()
  }, [])

  return <ol ref={flow} role="list" className={styles.flow} data-visible={visible}
    aria-label="planned workflow" style={{ '--steps': steps.length } as CSSProperties}>
    {steps.map(({ title, text, icon }, index) => <li key={title} style={{ '--step': index } as CSSProperties}>
      <span className={styles.node}><NavItemIcon name={icon} className={styles.icon} /></span>
      <h3>{title}</h3>
      <p>{text}</p>
    </li>)}
  </ol>
}
