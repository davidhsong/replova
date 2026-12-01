import { getSupabaseAdmin } from '@/lib/supabase'

// This public marketing endpoint exposes only the aggregate account total.
export async function GET() {
  const { count, error } = await getSupabaseAdmin()
    .from('accounts')
    .select('id', { count: 'exact', head: true })
    .abortSignal(AbortSignal.timeout(5000))

  if (error || count === null) {
    return Response.json({ error: 'Account count unavailable.' }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    })
  }

  return Response.json({ count }, {
    headers: { 'Cache-Control': 'public, max-age=0, s-maxage=15' },
  })
}
