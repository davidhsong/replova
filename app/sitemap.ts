import type { MetadataRoute } from 'next'
import { careerRoles } from '@/lib/careerRoles'
import { industrySolutions } from '@/lib/industrySolutions'
import { SITE_URL } from '@/lib/seo'

export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE_URL

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${base}/demo`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/tour`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/products/replova-tap`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/products/replova-dot`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/resources`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/integrations`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/customer-retention-research`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/resources/customer-review-research`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/careers`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${base}/help`, changeFrequency: 'yearly', priority: 0.4 },
    { url: `${base}/privacy`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${base}/terms`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${base}/refunds`, changeFrequency: 'yearly', priority: 0.3 },
  ]

  return [
    ...staticRoutes,
    ...careerRoles.map(role => ({
      url: `${base}/careers/${role.slug}`,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })),
    ...industrySolutions.map(solution => ({
      url: `${base}/industries/${solution.slug}`,
      changeFrequency: 'monthly' as const,
      priority: 0.75,
    })),
  ]
}
