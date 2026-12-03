import type { Metadata } from 'next'
import { connection } from 'next/server'
import DemoScheduler from './DemoScheduler'
import { getIndustrySolution } from '@/lib/industrySolutions'
import { DEMO_TIME_ZONE } from '@/lib/demoBooking'
import { createPageMetadata } from '@/lib/seo'

export const metadata: Metadata = createPageMetadata({
  title: 'Schedule a Demo',
  description: 'Choose a time to see how Replova Dot and Tap collect anonymous feedback, and how Replova Core helps you find recurring issues and track fixes.',
  path: '/demo',
})

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ industry?: string }> }) {
  await connection()
  const industry = getIndustrySolution((await searchParams).industry ?? '')?.slug
  const now = new Date()
  const dateParts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: DEMO_TIME_ZONE,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(now)
      .filter(part => part.type !== 'literal')
      .map(part => [part.type, Number(part.value)]),
  )

  return (
    <DemoScheduler
      industry={industry}
      initialYear={dateParts.year}
      initialMonth={dateParts.month - 1}
      initialDay={dateParts.day}
    />
  )
}
