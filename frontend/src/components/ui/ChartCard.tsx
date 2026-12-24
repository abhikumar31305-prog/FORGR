import type { ReactNode } from 'react'

interface ChartCardProps {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  ariaLabel?: string
}

export function ChartCard({ title, subtitle, action, children, ariaLabel }: ChartCardProps) {
  return (
    <section className="fg-card ds-chart-card" aria-label={ariaLabel ?? title}>
      <div className="ds-card-header">
        <div>
          <h3 className="ds-card-title">{title}</h3>
          {subtitle ? <p className="fg-cap ds-card-subtitle">{subtitle}</p> : null}
        </div>
        {action ? <div className="ds-card-action">{action}</div> : null}
      </div>
      <div className="ds-chart-body">{children}</div>
    </section>
  )
}
