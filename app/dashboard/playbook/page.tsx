import { notFound } from 'next/navigation'
import { pilotContext } from '@/lib/pilot/access'
import { isUuid } from '@/lib/playbook'
import type { Metadata } from 'next'
import { getPlaybookPageContext } from '@/lib/playbookPage'
import { DirectoryViews } from '@/components/dashboard/workspace/WorkspaceDirectory'
import { styles } from '@/components/dashboard/workspace/ViewParts'
import PlaybookClient from './PlaybookClient'

export const metadata: Metadata = {
  title: 'Business Playbook',
  robots: { index: false, follow: false, nocache: true },
}

export default async function PlaybookPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; procedure?: string; workspace?: string }>
}) {
  const { view: requestedView, procedure, workspace: requestedWorkspace } = await searchParams
  const { workspace } = requestedWorkspace ? await pilotContext() : await getPlaybookPageContext()
  if (requestedWorkspace && requestedWorkspace !== workspace.id) notFound()
  const initialView =
    requestedView === 'review' || requestedView === 'tasks'
      ? requestedView
      : 'procedures'
  return (
    <>
    <div className={styles.libraryViews}>
      <DirectoryViews label="Playbook library views" views={[
        { href:'/dashboard/playbooks', label:'Business playbooks' },
        { href:'/dashboard/playbook', label:'Procedure library', current:initialView === 'procedures' },
      ]} />
    </div>
    <PlaybookClient
      key={workspace.id + initialView + (procedure ?? '')}
      initialProcedure={isUuid(procedure) ? procedure : null}
      mode="real"
      workspaceId={workspace.id}
      workspaceName={workspace.name}
      initialView={initialView}
    />
    </>
  )
}
