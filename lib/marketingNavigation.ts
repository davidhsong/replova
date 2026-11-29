export const productLinks = [
  ['Replova Dot', 'A flat NFC tag for private guest feedback.', '/products/replova-dot', 'dot'],
  ['Replova Tap', 'A freestanding sign for private guest feedback.', '/products/replova-tap', 'tap'],
  ['Replova AI', 'In progress · Reply drafts and trends for Google reviews.', '/products/replova-ai', 'ai'],
] as const

export const featuredIndustries = [
  ['Tea brands', 'Hear which drinks guests would order again.', 'boba-tea-shops', 'cup'],
  ['Hotels', 'Learn what makes guests book again.', 'hotels-short-stays', 'bed'],
  ['Multifamily', 'Hear what residents value before lease renewal.', 'apartment-communities', 'building'],
  ['Restaurants', 'Learn what brings diners back.', 'restaurants-cafes', 'utensils'],
  ['Retail', 'Hear why shoppers buy or walk away.', 'specialty-retail-stores', 'bag'],
  ['Fitness', 'Learn what members value before renewal.', 'fitness-studios', 'dumbbell'],
  ['Auto service', 'Find out what earns the next service visit.', 'auto-repair-quick-lube', 'wrench'],
] as const

export const industryLinks = [
  ...featuredIndustries.map(([name, description, slug, icon]) => [name, description, `/industries/${slug}`, icon] as const),
  ['All industries', 'Explore feedback examples for your business.', '/industries', 'local'],
] as const
