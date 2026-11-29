import 'server-only'
import { notFound } from 'next/navigation'
import { dashboardOwnership } from '@/lib/dashboardOwnership'

export async function pilotContext(expected?: string) {
  const {admin,account,workspaces,workspace,restaurants,selectedLocation:selected} = await dashboardOwnership()
  const locations = restaurants.filter(site=>site.active)
  const location = selected?.workspace_id === workspace.id ? selected : undefined
  const legacyLocation = selected && !selected.workspace_id ? selected : undefined
  if (expected && location?.id !== expected) notFound()
  return { admin, workspace, account, location, legacyLocation, locations: locations.filter(
    (row) => workspaces.some((w) => w.id === row.workspace_id),
  ) }
}
export function checked<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error
  return data
}
