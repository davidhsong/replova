import { pilotContext } from '@/lib/pilot/access'
import { dashboardOwnership } from '@/lib/dashboardOwnership'
import { getPlanLimits } from '@/lib/planLimits'
import SettingsControls from './SettingsControls'

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ emailChange?: string; section?: string }> }) {
  const { emailChange, section } = await searchParams
  const { admin, account, workspace, locations, location, legacyLocation } = await pilotContext()
  const { restaurants } = await dashboardOwnership()
  const site = location ?? legacyLocation
  const [settings, analysis, branding] = await Promise.all([
    site ? admin.from('restaurant_settings').select('auto_reply_enabled,auto_reply_delay_hours,notify_negative_reviews,negative_threshold,reply_persona').eq('restaurant_id',site.id).maybeSingle() : null,
    location ? admin.from('tap_analysis_locations').select('enabled,remaining_claims').eq('location_id',location.id).single() : null,
    site && account.plan === 'agency' ? admin.from('restaurants').select('report_logo_url').eq('id',site.id).single() : null,
  ])
  if (analysis?.error) throw new Error('Unable to load feedback settings.')
  if (branding?.error) throw new Error('Unable to load report branding.')
  if (settings?.error) throw new Error('Unable to load location reply settings.')
  return <SettingsControls key={site?.id ?? workspace.id} locationId={site?.id} agency={account.plan === 'agency'} logo={branding?.data?.report_logo_url ?? ''}
    initial={site ? {auto_reply_enabled:settings?.data?.auto_reply_enabled ?? false,auto_reply_delay_hours:settings?.data?.auto_reply_delay_hours ?? 2,
      notify_negative_reviews:settings?.data?.notify_negative_reviews ?? true,negative_threshold:settings?.data?.negative_threshold ?? 3,
      reply_persona:account.plan === 'agency' ? settings?.data?.reply_persona ?? '' : ''} : null}
    feedback={location && analysis?.data ? { id: location.id, name: location.name, enabled: analysis.data.enabled, exhausted: analysis.data.remaining_claims === 0 } : null}
    provider={Boolean(location && process.env.PILOT_PROVIDER_LOCATION_ID === location.id && process.env.PILOT_PROVIDER_URL && process.env.PILOT_PROVIDER_TOKEN)}
    email={account.owner_email} emailChange={emailChange} workspaceName={workspace.name}
    initialSection={section === 'workspace' ? 'workspace' : 'account'}
    canAddLocation={restaurants.length < getPlanLimits(account.plan).locations}
    locations={locations.filter(site => site.workspace_id === workspace.id).map(({ id,name }) => ({ id,name }))}
    integrations={process.env.GOOGLE_BUSINESS_WORKSPACE_INTEGRATION_ENABLED === 'true'} />
}
