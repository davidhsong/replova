import { featuredIndustries } from './marketingNavigation'

export type FeaturedIndustrySlug = typeof featuredIndustries[number][2]

type IndustryHero = { headline: readonly [lead: string, accent: string]; lede: string; tabLabel?: string }
const featuredStories: Record<FeaturedIndustrySlug, IndustryHero> = {
  'boba-tea-shops': {
    headline: ['Use guest feedback', 'to earn repeat orders'],
    lede: 'Guests can tap their phones on Replova Tap or Replova Dot to share feedback on any part of their visit. Hear which drinks they’d reorder, how the service felt, and what would make their next visit better.',
    tabLabel: 'Tea Brands',
  },
  'hotels-short-stays': {
    headline: ['Learn what makes guests', 'book again'],
    lede: 'A phone tap on Replova Tap or Replova Dot lets guests tell you what made their stay memorable and what fell short. Use their comments to decide where to invest in rooms, service, and amenities.',
  },
  'apartment-communities': {
    headline: ['Find out what makes residents', 'want to renew'],
    lede: 'Residents can tap their phones on Replova Tap or Replova Dot to share feedback about daily life in the community. Use their comments to prioritize improvements to amenities, service, and communication before lease renewals.',
  },
  'restaurants-cafes': {
    headline: ['Find out what brings', 'diners back'],
    lede: 'A phone tap on Replova Tap or Replova Dot lets diners share feedback on the food, service, or atmosphere. See what guests would order again and which parts of the experience need work.',
  },
  'specialty-retail-stores': {
    headline: ['See why shoppers', 'buy or walk away'],
    lede: 'Replova Tap and Replova Dot let shoppers leave feedback with a phone tap, even if they didn’t buy anything. Learn what caught their eye, what was missing, and what would bring them back.',
  },
  'fitness-studios': {
    headline: ['Learn what makes a membership', 'worth renewing'],
    lede: 'A phone tap on Replova Tap or Replova Dot lets members tell you about any part of the club. Find out which classes, equipment, and services they value before you decide where to invest.',
  },
  'auto-repair-quick-lube': {
    headline: ['Hear what brings drivers', 'back for service'],
    lede: 'Drivers can tap their phones on Replova Tap or Replova Dot to tell you how the visit went, from the estimate through key pickup. Learn what built trust and what could make them hesitate to book again.',
    tabLabel: 'Auto Service',
  },
}

export const industrySolutions = featuredIndustries.map(([name, , slug]) => ({
  name, slug, ...featuredStories[slug],
}))

export function getIndustrySolution(slug: string) {
  return industrySolutions.find(industry => industry.slug === slug)
}
