import { randomBytes } from 'node:crypto'
import QRCode from 'qrcode'
import { createClient } from '@supabase/supabase-js'
import { deviceSetupOrigin, digestDeviceToken } from '../lib/deviceSetupSecrets'

async function provision() {
  const [product] = process.argv.slice(2)
  if (product !== 'Tap' && product !== 'Dot') throw new Error('Usage: npx tsx scripts/provision-device.ts Tap|Dot')
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env
  if (!url || !key) throw new Error('Configure Supabase URL and service role credentials.')
  const admin = createClient(url, key, { auth: { persistSession: false } })
  const claim = randomBytes(10).toString('hex').toUpperCase()
  const code = claim.match(/.{4}/g)!.join('-')
  const { data, error } = await admin.from('tap_device_setups')
    .insert({ product, claim_digest: digestDeviceToken(claim) }).select('id').single()
  if (error) throw new Error('Could not provision the device: ' + error.code)
  const origin = deviceSetupOrigin()
  const packagingUrl = origin + '/device-setup#claim=' + code
  console.log(JSON.stringify({
    product, publicUrl: origin + '/t/' + data.id, code, packagingUrl,
    packagingQr: await QRCode.toDataURL(packagingUrl, { errorCorrectionLevel: 'M' }),
  }, null, 2))
}
provision().catch(error => { console.error(error.message); process.exitCode = 1 })
