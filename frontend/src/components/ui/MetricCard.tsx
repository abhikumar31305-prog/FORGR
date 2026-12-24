import type { CSSProperties, ReactNode } from 'react'

interface MetricCardProps {
  label: string
  value: string | number
  unit?: string
  delta?: string
  deltaTone?: 'up' | 'down' | 'flat'
  accent?: string
  icon?: ReactNode
  badge?: ReactNode
}

export function MetricCard({
  label,
  value,
  unit,
  delta,
  deltaTone = 'flat',
  accent = 'var(--tempered)',
  icon,
  badge,
}: MetricCardProps) {
  return (
    <article
      className="fg-stat-card ds-metric-card"
      style={{ '--accent': accent } as CSSProperties}
    >
      <div className="ds-metric-top">
        <span className="fg-lbl">{label}</span>
        {icon ? <span className="ds-metric-icon" aria-hidden="true">{icon}</span> : badge}
      </div>
      <div className="fg-val ds-tabular">
        {value}
        {unit ? <span className="fg-u">{unit}</span> : null}
      </div>
      {delta ? <div className={`fg-delta ${deltaTone}`}>{delta}</div> : null}
    </article>
  )
}
