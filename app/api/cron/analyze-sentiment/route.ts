import { NextRequest, NextResponse } from 'next/server'
import { batchAnalyzePendingReviews } from '@/lib/sentiment'
import { isAuthorizedCron } from '@/lib/cronAuth'
import { modelCallsEnabled } from '@/lib/openai'

export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!modelCallsEnabled()) return NextResponse.json({ skipped: true, processed: 0, errors: 0 })

  const { processed, errors } = await batchAnalyzePendingReviews()

  return NextResponse.json({ processed, errors })
}
