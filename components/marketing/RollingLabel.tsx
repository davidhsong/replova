export function RollingLabel({ children }: { children: string }) {
  return <span className="lp-demo-label">
    <span>{children}</span>
    <span aria-hidden="true">{children}</span>
  </span>
}
