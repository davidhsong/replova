export type Product = 'Dot' | 'Tap'
export type Comparison = 'placement' | 'device' | 'product'
export type Contribution = {
  spot: string | null
  placement: string | null
  device: string | null
  name: string | null
  product: Product | null
  deployed: boolean
  n: number
}

export function rankPlacements(
  data: Contribution[],
  view: Comparison,
  filter: Product | 'All' = 'All',
) {
  type Row = {
    id: string | null
    label: string
    n: number
    devices: Set<string>
    parts: Contribution[]
  }
  const groups = new Map<string | null, Row>()
  function group(id: string | null, label: string) {
    let row = groups.get(id)
    if (!row) {
      row = { id, label, n: 0, devices: new Set(), parts: [] }
      groups.set(id, row)
    }
    return row
  }
  if (view === 'product') for (const product of ['Dot', 'Tap']) group(product, product)
  for (const item of data) {
    if (view !== 'product' && filter !== 'All' && item.product !== filter) continue
    const [id, label] =
      view === 'placement'
        ? [item.spot, item.placement]
        : view === 'device'
          ? [item.device, item.name]
          : [item.product, item.product]
    if (!id && !item.n) continue
    const row = group(id, label || 'Unknown ' + view)
    row.n += item.n
    row.parts.push(item)
    if (item.device && item.deployed) row.devices.add(item.device)
  }
  const rows = [...groups.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label))
  const total = rows.reduce((sum, row) => sum + row.n, 0)
  const known = rows.filter((r) => r.id && (view !== 'product' || r.parts.length))
  const leaders = known.filter((r) => r.n === known[0]?.n)
  const unknown = groups.get(null)?.n ?? 0
  let message = 'No customer submissions in this period.'
  if (total && !known.some((r) => r.n)) message = 'All submissions have unknown ' + view + '.'
  else if (total) {
    const qualifier = unknown ? 'Among submissions with known ' + view + ', ' : ''
    const top = leaders[0]
    const count = top.n + (top.n === 1 ? ' response' : ' responses')
    message =
      qualifier +
      (leaders.length > 1
        ? new Intl.ListFormat('en').format(leaders.map((r) => r.label)) +
          ' tied with ' +
          count +
          ' each.'
        : top.label +
          ' collected ' +
          count +
          (known[1] ? ', ' + (top.n - known[1].n) + ' more than ' + known[1].label : '') +
          '.')
  }
  return { rows, total, message, unknown }
}
