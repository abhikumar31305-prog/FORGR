import type { ReactNode } from 'react'

interface SectionCardProps {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
}

export function SectionCard({ title, subtitle, action, children }: SectionCardProps) {
  return (
    <section className="card ui-section-card">
      <div className="ui-section-header">
        <div>
          <h3 className="card-title">{title}</h3>
          {subtitle ? (
            <p className="subtle ui-section-subtitle">
              {subtitle}
            </p>
          ) : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}
