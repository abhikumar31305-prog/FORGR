interface StatCardProps {
  title: string
  value: string | number
  subtitle?: string
  trend?: {
    direction: 'up' | 'down' | 'neutral'
    value: string
  }
  badge?: string
}

export function StatCard({ title, value, subtitle, trend, badge }: StatCardProps) {
  return (
    <article className="card ui-stat-card">
      <div className="ui-stat-heading">
        <h3 className="stat-title">{title}</h3>
        {badge ? <span className="chip chip-soft" style={{ fontSize: '0.7rem', padding: '0.15rem 0.45rem' }}>{badge}</span> : null}
      </div>
      <p className="stat-value">{value}</p>
      {trend ? (
        <div className={`ui-stat-trend ${trend.direction}`}>
          {trend.direction === 'up' ? '↑ ' : trend.direction === 'down' ? '↓ ' : '• '}{trend.value}
        </div>
      ) : null}
      {subtitle ? <p className="subtle stat-subtitle">{subtitle}</p> : null}
    </article>
  )
}
