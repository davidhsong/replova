'use client'

import { useState } from 'react'
import { ChoiceMenu } from './FilterMenus'
import styles from './WorkspaceViews.module.css'

export function PlaybookAssignee({ value, options }: { value:string; options:[string,string][] }) {
  const [choice,setChoice]=useState(value)
  return <div className={styles.stepOwner}>
    <span>Assigned to</span>
    <ChoiceMenu label="Assigned to" value={choice} options={options} placeholder="Choose a team member" onSelect={setChoice} />
    <input type="hidden" name="assignee" value={choice} />
  </div>
}
