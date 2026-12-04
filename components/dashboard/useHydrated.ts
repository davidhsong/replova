'use client'

import { useSyncExternalStore } from 'react'

const subscribeToHydration = () => () => {}
const clientReady = () => true
const serverReady = () => false

export function useHydrated() {
  return useSyncExternalStore(subscribeToHydration, clientReady, serverReady)
}
