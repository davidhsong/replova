import { HeadingText } from '@/components/HeadingText'
import { printablePlacard } from '@/lib/pilot/placard'
import Image from 'next/image'
import Link from 'next/link'
import { BASE_URL } from '@/lib/baseUrl'
import { checked, pilotContext } from '@/lib/pilot/access'
import CopyButton from '../CopyButton'
import { firstLocation, placardAction, attachLocation } from '../pilot-actions'

function Timezone({ value }: { value: string }) {
  return (
    <label>
      Location time zone
      <input name="timezone" required defaultValue={value} list="timezones" />
      <datalist id="timezones">
        {Intl.supportedValuesOf('timeZone').map((z) => (
          <option key={z}>{z}</option>
        ))}
      </datalist>
    </label>
  )
}
export async function PlacementManager({
  product,
  searchParams,
}: {
  product: 'Dot' | 'Tap'
  searchParams: Promise<{ notice?: string }>
}) {
  const { admin, location, workspace, legacyLocation } = await pilotContext()
  const { notice } = await searchParams
  const spots = location
    ? (checked(
        await admin
          .from('tap_placements')
          .select('id,name')
          .eq('location_id', location.id)
          .order('name'),
      ) ?? [])
    : []
  const placards = location
    ? (checked(
        await admin
          .from('tap_placards')
          .select('id,placement_id,device_name,product_type')
          .eq('location_id', location.id)
          .is('revoked_at', null)
          .order('created_at', { ascending: false }),
      ) ?? [])
    : []
  return (
    <main className="pilot" id="main-content">
      <header>
        <small>{workspace.name}</small>
        <h1>
          <HeadingText display accent={'your ' + product}>
            Set up
          </HeadingText>
        </h1>
        <p>
          {location
            ? location.name
            : 'Start with the location where customers will tap or scan your placard.'}
        </p>
      </header>
      {notice && <p role="alert">{notice}</p>}
      {legacyLocation ? (
        <form action={attachLocation.bind(null, legacyLocation.id)}>
          <h2>
            <HeadingText accent={legacyLocation.name}>Use</HeadingText>
          </h2>
          <p>Connect this existing location to {workspace.name} for Tap and Playbooks.</p>
          <Timezone value={legacyLocation.pilot_timezone} />
          <button>Use this location</button>
        </form>
      ) : !location ? (
        <form action={firstLocation}>
          <h2>
            <HeadingText accent="first location">Your</HeadingText>
          </h2>
          <label>
            Location name
            <input
              name="name"
              defaultValue={workspace.name}
              required
              minLength={2}
              maxLength={200}
            />
          </label>
          <Timezone value="UTC" />
          <button>Create location</button>
        </form>
      ) : (
        <>
          <datalist id="placement-names">
            {spots.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
          {placards.map((p) => (
            <Placard
              key={p.id}
              id={p.id}
              name={p.device_name || 'Shared or legacy link'}
              description={[
                p.product_type,
                spots.find((s) => s.id === p.placement_id)?.name || 'Unknown placement',
              ]
                .filter(Boolean)
                .join(' · ')}
              locationId={location.id}
            />
          ))}
          <form action={placardAction.bind(null, location.id)}>
            <h2>
              <HeadingText>
                {placards.length ? 'Add another device' : 'Set up a device'}
              </HeadingText>
            </h2>
            <p>
              Create one link per physical unit. Tags sharing an older link keep their combined
              feedback history.
            </p>
            <label>
              Product
              <select name="product" defaultValue={product}>
                <option>Dot</option>
                <option>Tap</option>
              </select>
            </label>
            <label>
              Device name
              <input name="name" required maxLength={100} placeholder="Lobby Dot A" />
            </label>
            <SpotInput />
            <Timezone value={location.pilot_timezone} />
            <button>Create device link</button>
          </form>
          {spots.length > 0 && (
            <details>
              <summary>Rename a placement</summary>
              <form action={placardAction.bind(null, location.id)}>
                <input type="hidden" name="action" value="rename" />
                <label>
                  Existing placement
                  <select name="id">
                    {spots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  New placement name
                  <input name="name" maxLength={100} required />
                </label>
                <button>Save placement name</button>
              </form>
            </details>
          )}
        </>
      )}
      <p>These placements and feedback are shared across Dot and Tap.</p>
      <Link href={'/dashboard/feedback?product=' + product}>View feedback</Link> ?{' '}
      <Link href={'/dashboard/feedback?test=1&product=' + product}>View test submissions</Link>
    </main>
  )
}
function SpotInput() {
  return (
    <label>
      Placement
      <input
        name="placement"
        required
        list="placement-names"
        maxLength={100}
        placeholder="Select or enter a spot"
      />
    </label>
  )
}
async function Placard({
  id,
  name,
  description,
  locationId,
}: {
  id: string
  name: string
  description: string
  locationId: string
}) {
  const url = new URL('/t/' + id, BASE_URL)
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname))
    throw new Error('Set NEXT_PUBLIC_BASE_URL to the HTTPS pilot origin.')
  const qr = await printablePlacard(url.href)
  const src = 'data:image/svg+xml;base64,' + Buffer.from(qr).toString('base64')
  return (
    <section className="pilot-placard">
      <div>
        <h2>
          <HeadingText>{name}</HeadingText>
        </h2>
        <p>{description}</p>
        <p>
          Copy this URL into the URL record in your NFC writing app, then write it to this unit’s
          tag. Its printable QR opens the same link. Setup tests stay out of live reports.
        </p>
        <code>{url.href}</code>
        <CopyButton text={url.href} />
        <p>
          <a href={src} download={'replova-tap-' + id + '.svg'}>
            Download printable QR
          </a>
        </p>
        <a className="pilot-button" href={url.href + '?test=1'}>
          Preview and test form
        </a>
        <details>
          <summary>Move device</summary>
          <form action={placardAction.bind(null, locationId)}>
            <input type="hidden" name="action" value="move" />
            <input type="hidden" name="id" value={id} />
            <SpotInput />
            <button>Save move</button>
          </form>
        </details>
        <details>
          <summary>Revoke this link</summary>
          <form action={placardAction.bind(null, locationId)}>
            <input type="hidden" name="action" value="revoke" />
            <input type="hidden" name="id" value={id} />
            <p>The NFC tag, printed QR and open forms will stop accepting feedback.</p>
            <button>Confirm revocation</button>
          </form>
        </details>
      </div>
      <Image unoptimized src={src} alt={'QR code for ' + name} width={160} height={179} />
    </section>
  )
}
