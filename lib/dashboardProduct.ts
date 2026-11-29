export const dashboardProducts = ['Dot','Tap','AI'] as const
export type DashboardProduct = typeof dashboardProducts[number]
export const productRoutes = { Dot: '/dashboard/dot', Tap: '/dashboard/tap', AI: '/dashboard/playbooks' } as const

export function selectedProduct(path: string, choice: string | null): DashboardProduct {
  if (path.startsWith('/dashboard/dot')) return 'Dot'
  if (path.startsWith('/dashboard/tap')) return 'Tap'
  if (path.startsWith('/dashboard/playbook') || path.startsWith('/dashboard/reviews')) return 'AI'
  return dashboardProducts.find(p=>p===choice) ?? 'Dot'
}
