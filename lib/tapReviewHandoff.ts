import type { SupabaseClient } from '@supabase/supabase-js'
import { getGoogleBusinessAvailability } from './googleBusinessFeature'

export type TapReceiptDetails = {
  rating?: number
  review?: { url: string; comment?: string }
}

export async function getTapReviewHandoff(
  admin: SupabaseClient,
  placard: string,
  encounter: string,
  submittedComment?: string,
  test = false,
): Promise<TapReceiptDetails> {
  const columns = 'rating, location_id, restaurants!inner(workspace_id)'
  const { data: feedback, error: feedbackError } = await admin.from('tap_feedback')
    .select(submittedComment ? columns + ', comment' : columns)
    .eq('id', encounter)
    .eq('placard_id', placard)
    .eq('is_test', test)
    .eq('restaurants.active', true)
    .maybeSingle<{
      rating: number
      location_id: string
      restaurants: { workspace_id: string | null }
      comment?: string
    }>()
  if (feedbackError || !feedback) return {}
  const rating = feedback.rating
  // Reloaded receipts never expose the guest's original comment.
  const comment = submittedComment === feedback.comment ? submittedComment : undefined
  if (test) {
    if (process.env.NODE_ENV !== 'development') return { rating }
    return { rating, review: { url: '/t/' + placard + '?test=1&visit=' + encounter + '&review=google', comment } }
  }
  const workspace = feedback.restaurants.workspace_id
  if (!workspace || !getGoogleBusinessAvailability().enabled) return { rating }

  const { data: links, error: linksError } = await admin.from('google_business_locations')
    .select('place_id, google_business_connections!inner(status)')
    .eq('workspace_id', workspace)
    .eq('restaurant_id', feedback.location_id)
    .eq('is_active', true)
    .eq('google_business_connections.status', 'active')
  if (linksError || !links) return { rating }

  const placeIds = new Set(links.map(link => link.place_id).filter(
    (id): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,300}$/.test(id),
  ))
  if (placeIds.size !== 1) return { rating }

  const url = new URL('https://search.google.com/local/writereview')
  for (const placeId of placeIds) url.searchParams.set('placeid', placeId)
  return { rating, review: { url: url.toString(), comment } }
}
