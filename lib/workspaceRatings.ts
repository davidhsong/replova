import type { Day } from './workspaceFeedback'

export function ratingTotals(days: Day[]) {
  const totals = days.reduce(
    (sum, day) => ({
      count: sum.count + day.n,
      points: sum.points + day.points,
      high: sum.high + day.high,
      low: sum.low + day.low,
    }),
    { count: 0, points: 0, high: 0, low: 0 },
  )
  return {
    ...totals,
    average: totals.count ? totals.points / totals.count : null,
    highShare: totals.count ? (totals.high * 100) / totals.count : null,
  }
}
