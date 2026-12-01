import type { Metadata } from 'next'
import { ReplovaLogo } from '@/components/brand/ReplovaLogo'
import { readPhoneSetup } from '@/lib/devicePhoneSetup'
import styles from '@/components/dashboard/workspace/DeviceSetup.module.css'
import { PhoneDeviceSetup } from './PhoneDeviceSetup'

export const metadata: Metadata = {
  title:'Set up your device', robots:{index:false,follow:false}, referrer:'no-referrer',
}

export default async function PhoneSetupPage({ searchParams }: { searchParams:Promise<{ test?:string }> }) {
  const [phone,query] = await Promise.all([readPhoneSetup(),searchParams])
  return <main className={styles.phone}><section className={styles.phoneCard}>
    <ReplovaLogo variant="horizontal" height={17} />
    {phone ? <PhoneDeviceSetup draft={phone.draft} expired={query.test === 'expired'} /> :
      <><h1>Phone setup expired</h1><p>Open Live Devices on your computer and scan a fresh QR code.</p></>}
  </section></main>
}
