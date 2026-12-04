export const dotProduct = ['Replova Dot', 'Surface-mounted feedback device', '/products/replova-dot', 'dot'] as const
export const tapProduct = ['Replova Tap', 'Freestanding feedback display', '/products/replova-tap', 'tap'] as const
export const coreProduct = ['Replova Core', 'Feedback intelligence and playbooks', '/products/replova-core', 'core'] as const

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

export const resourceLinks = [
  ['Resource center', 'Guides to working with customer feedback.', '/resources', 'guide'],
  ['Customer review research', 'Read the studies behind the guidance.', '/resources/customer-review-research', 'research'],
  ['Replying to reviews', 'Help your team write a useful response.', '/resources#replying', 'reply'],
] as const

export const companyLinks = [
  ['Careers', 'Explore student internships at Replova.', '/careers', 'team'],
  ['Contact', 'Get in touch with our team.', 'mailto:support@replova.app', 'mail'],
  ['Privacy', 'Learn how Replova handles information.', '/privacy', 'controls'],
] as const
