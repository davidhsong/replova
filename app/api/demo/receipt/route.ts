import { type NextRequest } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase'
import { isUuid } from '@/lib/playbook'
import { demoReceiptCookie, managedBooking, publicBooking } from '@/lib/managedDemoBooking'

export async function GET(request: NextRequest) {
  const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }
  const receipt = request.cookies.get(demoReceiptCookie)?.value
  if (!isUuid(receipt)) return Response.json({ booking: null }, { headers })
  try {
    const booking = await managedBooking(receipt)
    if (booking) return Response.json({ booking: publicBooking(booking) }, { headers })
  } catch {
    return Response.json({ error: 'Booking details could not be loaded.' }, { status: 503, headers })
  }
  const { data, error } = await getSupabaseAdmin().from('demo_reservations').select('starts_at')
    .eq('request_id', receipt).eq('delivered', true).maybeSingle()
  if (error) return Response.json({ error: 'Booking details could not be loaded.' }, { status: 503, headers })
  return Response.json({
    booking: data ? { start: Date.parse(data.starts_at), delivery: 'accepted' } : null,
  }, { headers })
}
