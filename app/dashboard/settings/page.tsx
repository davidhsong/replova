import { pilotContext } from '@/lib/pilot/access'
import SettingsControls from './SettingsControls'

export default async function SettingsPage() {
  const { admin, account, workspace, location, legacyLocation } = await pilotContext()
  const site = location ?? legacyLocation
  const settings = site ? await admin.from('restaurant_settings').select('auto_reply_enabled,auto_reply_delay_hours').eq('restaurant_id',site.id).maybeSingle() : null
  if (settings?.error) throw new Error('Unable to load location reply settings.')
  return <SettingsControls key={site?.id ?? workspace.id} initial={site ? (settings?.data ?? {auto_reply_enabled:false,auto_reply_delay_hours:2}) : null}
    provider={Boolean(location && process.env.PILOT_PROVIDER_LOCATION_ID === location.id && process.env.PILOT_PROVIDER_URL && process.env.PILOT_PROVIDER_TOKEN)}
    email={account.owner_email} workspaceName={workspace.name}
    integrations={process.env.GOOGLE_BUSINESS_WORKSPACE_INTEGRATION_ENABLED === 'true'} />
}
