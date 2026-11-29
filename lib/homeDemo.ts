export const demoProducts = ['Dot', 'Tap', 'AI'] as const
export type DemoProduct = (typeof demoProducts)[number]

type DemoObservation = { rating: number; theme: string; comment: string }
type ProductDataset = { title: string; description: string; source: string; observations: DemoObservation[] }

export const demoDataset: Record<DemoProduct, ProductDataset> = {
  Dot: {
    title: 'Sticker feedback', source: 'NFC sticker',
    description: 'Private ratings collected where customers find a Replova Dot.',
    observations: [
      { rating: 3, theme: 'Visibility', comment: 'I nearly missed the sticker beside the display.' },
      { rating: 5, theme: 'Ease of use', comment: 'One tap and the feedback form was ready.' },
      { rating: 4, theme: 'Visibility', comment: 'A larger label would make the sticker easier to spot.' },
      { rating: 5, theme: 'Ease of use', comment: 'Leaving a quick rating felt effortless.' },
    ],
  },
  Tap: {
    title: 'Placard feedback', source: 'Countertop placard',
    description: 'Private feedback from customers who used a Replova Tap placard.',
    observations: [
      { rating: 5, theme: 'Team support', comment: 'The team explained my options clearly.' },
      { rating: 3, theme: 'Wait updates', comment: 'A time estimate would have helped me plan.' },
      { rating: 4, theme: 'Wait updates', comment: 'I wanted an update while I waited.' },
      { rating: 5, theme: 'Team support', comment: 'Someone checked in and answered all my questions.' },
    ],
  },
  AI: {
    title: 'Review insights', source: 'Sample public reviews',
    description: 'Explore the themes behind a set of fictional public reviews.',
    observations: [
      { rating: 5, theme: 'Follow-up', comment: 'They followed up the next day and resolved my question.' },
      { rating: 3, theme: 'Instructions', comment: 'The next steps in the email were unclear.' },
      { rating: 5, theme: 'Follow-up', comment: 'I appreciated the personal check-in afterwards.' },
      { rating: 3, theme: 'Instructions', comment: 'A short checklist would make the instructions easier to follow.' },
    ],
  },
}

export function isDemoProduct(value: unknown): value is DemoProduct {
  return demoProducts.some(product => product === value)
}
