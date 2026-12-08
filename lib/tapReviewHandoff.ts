import type { SupabaseClient } from '@supabase/supabase-js'
import { getGoogleBusinessAvailability } from './googleBusinessFeature'

export type TapReviewHandoff = { url: string; comment?: string }

export async function getTapReviewHandoff(
  admin: SupabaseClient,
  placard: string,
  encounter: string,
  submittedComment?: string,
): Promise<TapReviewHandoff | undefined> {
  if (!getGoogleBusinessAvailability().enabled) return

  const columns = 'location_id, restaurants!inner(workspace_id)'
  const { data: feedback, error: feedbackError } = await admin.from('tap_feedback')
    .select(submittedComment ? columns + ', comment' : columns)
    .eq('id', encounter)
    .eq('placard_id', placard)
    .eq('is_test', false)
    .eq('restaurants.active', true)
    .maybeSingle<{
      location_id: string
      restaurants: { workspace_id: string | null }
      comment?: string
    }>()
  const workspace = feedback?.restaurants.workspace_id
  if (feedbackError || !feedback || !workspace) return

  const { data: links, error: linksError } = await admin.from('google_business_locations')
    .select('place_id, google_business_connections!inner(status)')
    .eq('workspace_id', workspace)
    .eq('restaurant_id', feedback.location_id)
    .eq('is_active', true)
    .eq('google_business_connections.status', 'active')
  if (linksError || !links) return

  const placeIds = new Set(links.map(link => link.place_id).filter(
    (id): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,300}$/.test(id),
  ))
  if (placeIds.size !== 1) return

  const url = new URL('https://search.google.com/local/writereview')
  for (const placeId of placeIds) url.searchParams.set('placeid', placeId)
  // A receipt opened by URL has no comment. On POST, only echo the same text the guest supplied.
  return {
    url: url.toString(),
    comment: submittedComment === feedback.comment ? submittedComment : undefined,
  }
}
