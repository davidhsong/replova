import type { Metadata } from 'next'
import { DeviceTransfer } from './DeviceTransfer'

export const metadata: Metadata = {
  title: 'Device setup | Replova', referrer: 'no-referrer', robots: { index: false, follow: false },
}

export default function DeviceSetupTransferPage() {
  return <DeviceTransfer />
}
