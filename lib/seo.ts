import type { Metadata } from 'next'

export const SITE_NAME = 'Replova'
export const SITE_URL = 'https://www.replova.app'
export const SITE_TITLE = 'Replova | Fix issues early. Earn repeat business.'
export const SITE_DESCRIPTION =
  'Collect anonymous feedback with Replova Dot and Tap, find recurring issues in Core, and track fixes in Playbooks. Connected AI workflows are in development.'

// Preview cards should fetch artwork from the deployment being reviewed.
export const BRAND_ORIGIN = process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}` : SITE_URL

export const SITE_SHARE_IMAGE = {
  url: `${BRAND_ORIGIN}/brand/social/logo-social.png?v=arrow2`,
  width: 1024,
  height: 1024,
  alt: 'Replova',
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
      card: 'summary_large_image',
      images: [SITE_SHARE_IMAGE],
      title: socialTitle,
      description,
      creator: '@Replova',
      site: '@Replova',
    },
  }
}
