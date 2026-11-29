export const demoProducts = ['Dot', 'Tap', 'AI'] as const
export type DemoProduct = (typeof demoProducts)[number]
type Comment = { rating: number; theme: string; comment: string }
type Observation = Comment & { date: string; device?: string }
const profiles = {
  Dot: {
    title: 'Sticker feedback',
    source: 'NFC sticker',
    description: 'Private ratings collected where customers find a Replova Dot.',
  },
  Tap: {
    title: 'Placard feedback',
    source: 'Countertop placard',
    description: 'Private feedback from customers who used a Replova Tap placard.',
  },
  AI: {
    title: 'Review insights',
    source: 'Sample public reviews',
    description: 'Explore the themes behind a set of fictional public reviews.',
  },
}

const comments: Record<DemoProduct, Comment[]> = {
  Dot: [
    { rating: 2, theme: 'Visibility', comment: 'I nearly missed the sticker beside the display.' },
    { rating: 3, theme: 'Instructions', comment: 'I wasn’t sure which part of my phone to tap.' },
    { rating: 4, theme: 'Visibility', comment: 'The sticker by the entrance was easy to spot.' },
    { rating: 5, theme: 'Ease of use', comment: 'One tap and the feedback form was ready.' },
    { rating: 3, theme: 'Visibility', comment: 'The stand sometimes covers the sticker.' },
    { rating: 4, theme: 'Instructions', comment: 'The short prompt showed me what to do.' },
    { rating: 5, theme: 'Ease of use', comment: 'I could leave a rating before I walked out.' },
    { rating: 5, theme: 'Visibility', comment: 'The sticker caught my eye on the way in.' },
  ],
  Tap: [
    {
      rating: 2,
      theme: 'Wait updates',
      comment: 'I waited without knowing when someone would be available.',
    },
    { rating: 3, theme: 'Wait updates', comment: 'A time estimate would have helped me plan.' },
    { rating: 4, theme: 'Team support', comment: 'Someone checked in while I waited.' },
    { rating: 5, theme: 'Team support', comment: 'The team explained my options clearly.' },
    { rating: 3, theme: 'Wayfinding', comment: 'I wasn’t sure which counter to use.' },
    { rating: 4, theme: 'Wayfinding', comment: 'The new sign pointed me to the right desk.' },
    {
      rating: 5,
      theme: 'Wait updates',
      comment: 'I got an accurate estimate as soon as I arrived.',
    },
    {
      rating: 5,
      theme: 'Team support',
      comment: 'The person at the desk answered every question.',
    },
  ],
  AI: [
    { rating: 2, theme: 'Instructions', comment: 'I left without understanding the next step.' },
    { rating: 3, theme: 'Follow-up', comment: 'I had to ask twice for an update.' },
    { rating: 4, theme: 'Instructions', comment: 'The written checklist helped.' },
    {
      rating: 5,
      theme: 'Follow-up',
      comment: 'They followed up the next day and resolved my question.',
    },
    { rating: 3, theme: 'Instructions', comment: 'One part of the email was unclear.' },
    { rating: 4, theme: 'Follow-up', comment: 'My follow-up arrived when promised.' },
    { rating: 5, theme: 'Instructions', comment: 'Every step was clearly laid out before I left.' },
    { rating: 5, theme: 'Follow-up', comment: 'I appreciated the personal check-in afterwards.' },
  ],
}

const devices = [
  { name: 'Dot A', product: 'Dot', placement: 'Front desk', december: 18 },
  { name: 'Tap B', product: 'Tap', placement: 'Front desk', december: 10 },
  { name: 'Tap C', product: 'Tap', placement: 'Entrance', december: 24 },
  { name: 'Dot D', product: 'Dot', placement: 'Lounge', december: 7 },
  { name: 'Dot E', product: 'Dot', placement: 'Lounge', december: 0 },
] as const

// December's in-person campaign feeds the placement comparison for the last 30 days.
const monthlyCounts = {
  Dot: [2, 2, 2, 3, 2, 3, 2, 2, 2, 2, 3, 25],
  Tap: [1, 2, 1, 2, 1, 1, 2, 1, 2, 1, 2, 34],
  AI: [3, 4, 3, 4, 4, 3, 5, 4, 5, 4, 5, 6],
}
const monthlyRatings = [
  [2, 3],
  [4, 3],
  [2, 2],
  [4, 5, 3],
  [3, 2],
  [4, 4],
  [3, 3],
  [5, 4],
  [3, 4],
  [5, 4],
  [4, 3],
  [5, 4, 5, 5],
]

function annualSample(product: DemoProduct) {
  const units = devices.filter((d) => d.product === product && d.december > 0)
  const december = units.flatMap((d) => Array<string>(d.december).fill(d.name))
  const notes = [...comments[product]]
  const observations: Observation[] = monthlyCounts[product].flatMap((count, month) =>
    Array.from({ length: count }, (_, index) => {
      const rating = monthlyRatings[month][index % monthlyRatings[month].length]
      const day = 2 + Math.floor((28 * index) / count)
      const date = '2025-' + String(month + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0')
      const unit =
        month === 11
          ? december[index]
          : units.length
            ? units[(month + index) % units.length].name
            : undefined
      const note = notes.findIndex((note) => note.rating === rating)
      const text = note >= 0 ? notes.splice(note, 1)[0] : { rating, theme: '', comment: '' }
      return { ...text, date, device: unit }
    }),
  )
  return { ...profiles[product], observations }
}

export const demoDataset = {
  Dot: annualSample('Dot'),
  Tap: annualSample('Tap'),
  AI: annualSample('AI'),
}
export const demoPlacements = devices.map(({ name, product, placement }) => ({
  device: name,
  name,
  product,
  placement,
  spot: placement,
  deployed: true,
  n: demoDataset[product].observations.filter((o) => o.date >= '2025-12-02' && o.device === name)
    .length,
}))

export function monthlyDemoRatings(rows: Observation[]) {
  return Array.from({ length: 12 }, (_, index) => {
    const month = rows.filter((row) => Number(row.date.slice(5, 7)) === index + 1)
    return month.length ? month.reduce((sum, row) => sum + row.rating, 0) / month.length : null
  })
}

export function demoChatEvidence(product: DemoProduct) {
  const { source, observations } = demoDataset[product]
  return {
    source,
    period: 'January through December 2025',
    responses: observations.length,
    monthlyAverageRatingsJanToDec: monthlyDemoRatings(observations).map((value) =>
      value?.toFixed(2),
    ),
    ratings: [1, 2, 3, 4, 5].map((rating) => ({
      rating,
      responses: observations.filter((r) => r.rating === rating).length,
    })),
    devices: devices
      .filter((d) => d.product === product)
      .map((d) => ({
        name: d.name,
        placement: d.placement,
        responses: observations.filter((r) => r.device === d.name).length,
      })),
    comments: observations.filter((r) => r.comment),
  }
}

export function isDemoProduct(value: unknown): value is DemoProduct {
  return demoProducts.some((product) => product === value)
}
