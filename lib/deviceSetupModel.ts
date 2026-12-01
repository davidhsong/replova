export const deviceSetupPath = '/dashboard/devices'
export const deviceSetupTransfer = '/device-setup'
export const phoneSetupPath = '/device-setup/phone'
export const phoneSetupCookie = 'replova-phone-setup'
export const phoneSetupWindow = 30 * 60
export const deviceSetupTestCookie = 'replova-device-test'
export const deviceSetupWindow = 10 * 60
export type DeviceProduct = 'Tap' | 'Dot'
export type DeviceDraft = {
  id: string
  product: DeviceProduct
  packaged: boolean
  locationId: string
  location: string
  placement: string
  written: boolean
  verified: boolean
  publicUrl: string
}
export const deviceLabel = (product: DeviceProduct) => product === 'Tap' ? 'Tap placard' : 'Dot sticker'
export function devicePublicPath(id: string, name: string) {
  const slug = name.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,48)
  return slug ? '/' + encodeURIComponent(slug) + '/t/' + id : '/t/' + id
}
export const deviceDirectoryUrl = (id: string, locationId: string) =>
  deviceSetupPath + '?' + new URLSearchParams({ location: locationId, source: id })
