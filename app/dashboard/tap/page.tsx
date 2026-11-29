import { PlacementManager } from './PlacementManager'
export default function Tap({ searchParams }: {searchParams: Promise<{notice?:string}>}) {
  return <PlacementManager product="Tap" searchParams={searchParams} />
}
