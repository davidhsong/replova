import type { Metadata } from 'next'

export const SITE_NAME = 'Replova'
export const SITE_URL = 'https://www.replova.app'
export const SITE_TITLE = 'Replova | Customer feedback and business operations'
export const SITE_DESCRIPTION =
  'Replova connects private customer feedback with your existing workflows, policies, and team tools so you can spot recurring issues and decide what to fix.'

// Preview cards should fetch artwork from the deployment being reviewed.
export const BRAND_ORIGIN = process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}` : SITE_URL

export const SITE_LOGO_PATH = '/brand/social/company-linkedin-logo.png'
export const SITE_SHARE_IMAGE = {
  url: `${BRAND_ORIGIN}${SITE_LOGO_PATH}`,
  width: 1181,
  height: 1181,
  alt: 'Replova',
}

export const siteStructuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      logo: { '@type': 'ImageObject', ...SITE_SHARE_IMAGE },
      description: SITE_DESCRIPTION,
      sameAs: ['https://www.linkedin.com/company/replova/', 'https://x.com/Replova'],
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      publisher: { '@id': `${SITE_URL}/#organization` },
      inLanguage: 'en-US',
    },
  ],
}

type PageMetadataOptions = {
  title: string
  description: string
  path: `/${string}` | '/'
  absoluteTitle?: boolean
  tabTitle?: string
}

export function createPageMetadata({
  title,
  description,
  path,
  absoluteTitle = false,
  tabTitle,
}: PageMetadataOptions): Metadata {
  const socialTitle = absoluteTitle ? title : `${SITE_NAME} | ${title}`

  // Next normalizes an origin-only URL against metadataBase by dropping its slash.
  // The homepage supplies an already absolute canonical. Subpages inherit metadataBase.
  const canonical = path === '/' ? `${SITE_URL}/` : path
  return {
    ...(path === '/' && { metadataBase: null }),
    title: tabTitle ?? (absoluteTitle ? { absolute: title } : title),
    description,
    alternates: { canonical },
    openGraph: {
      type: 'website',
      locale: 'en_US',
      url: canonical,
      siteName: SITE_NAME,
      images: [SITE_SHARE_IMAGE],
      title: socialTitle,
      description,
    },
    twitter: {
      card: 'summary',
      images: [SITE_SHARE_IMAGE],
      title: socialTitle,
      description,
      creator: '@Replova',
      site: '@Replova',
    },
  }
}
