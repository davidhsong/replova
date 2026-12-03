import { pilotContext } from '@/lib/pilot/access'
import SettingsControls from './SettingsControls'

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ emailChange?: string }> }) {
  const { emailChange } = await searchParams
  const { admin, account, workspace, locations, location, legacyLocation } = await pilotContext()
  const site = location ?? legacyLocation
  const [settings, analysis] = await Promise.all([
    site ? admin.from('restaurant_settings').select('auto_reply_enabled,auto_reply_delay_hours').eq('restaurant_id',site.id).maybeSingle() : null,
    location ? admin.from('tap_analysis_locations').select('enabled,remaining_claims').eq('location_id',location.id).single() : null,
  ])
  if (analysis?.error) throw new Error('Unable to load feedback settings.')
  if (settings?.error) throw new Error('Unable to load location reply settings.')
  return <SettingsControls key={site?.id ?? workspace.id} initial={site ? (settings?.data ?? {auto_reply_enabled:false,auto_reply_delay_hours:2}) : null}
    feedback={location && analysis?.data ? { id: location.id, name: location.name, enabled: analysis.data.enabled, exhausted: analysis.data.remaining_claims === 0 } : null}
    provider={Boolean(location && process.env.PILOT_PROVIDER_LOCATION_ID === location.id && process.env.PILOT_PROVIDER_URL && process.env.PILOT_PROVIDER_TOKEN)}
    email={account.owner_email} emailChange={emailChange} workspaceName={workspace.name}
    locations={locations.filter(site => site.workspace_id === workspace.id).map(({ id,name }) => ({ id,name }))}
    integrations={process.env.GOOGLE_BUSINESS_WORKSPACE_INTEGRATION_ENABLED === 'true'} />
}
