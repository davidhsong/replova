export const dotProduct = ['Replova Dot', 'surface-mounted nfc feedback', '/products/replova-dot', 'dot'] as const
export const tapProduct = ['Replova Tap', 'freestanding nfc feedback', '/products/replova-tap', 'tap'] as const
export const coreProduct = ['Replova Core', 'business context and autonomous workflows', '/products/replova-core', 'core'] as const

export const productGroups = [
  { label: 'physical products', links: [dotProduct, tapProduct] },
  { label: 'software', links: [coreProduct] },
] as const

export const productLinks = productGroups.map(group => [...group.links]).flat()

export const featuredIndustries = [
  ['Tea brands', 'Hear which drinks guests would order again.', 'boba-tea-shops', 'cup'],
  ['Hotels', 'Learn what makes guests book again.', 'hotels-short-stays', 'bed'],
  ['Multifamily', 'Hear what residents value before lease renewal.', 'apartment-communities', 'building'],
  ['Restaurants', 'Learn what brings diners back.', 'restaurants-cafes', 'utensils'],
  ['Retail', 'Hear why shoppers buy or walk away.', 'specialty-retail-stores', 'bag'],
  ['Fitness', 'Learn what members value before renewal.', 'fitness-studios', 'dumbbell'],
  ['Auto service', 'Find out what earns the next service visit.', 'auto-repair-quick-lube', 'wrench'],
] as const

export const industryLinks = featuredIndustries.map(([name, description, slug, icon]) =>
  [name, description, `/industries/${slug}`, icon] as const,
)
