import { PlacementManager } from '../tap/PlacementManager'

export default function Dot({searchParams}: {searchParams: Promise<{notice?: string}>}) {
  return <PlacementManager product="Dot" searchParams={searchParams} />
}
