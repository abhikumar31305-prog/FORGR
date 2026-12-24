import type { ReactNode } from 'react'

interface PageHeaderProps {
  eyebrow?: string
  title: string
  subtitle?: string
  actions?: ReactNode
  meta?: ReactNode
}

export function PageHeader({ eyebrow, title, subtitle, actions, meta }: PageHeaderProps) {
  return (
    <header className="ds-page-header">
      <div className="ds-page-header-copy">
        {eyebrow ? <p className="ds-eyebrow">{eyebrow}</p> : null}
        <h2 className="ds-page-title">{title}</h2>
        {subtitle ? <p className="ds-page-subtitle">{subtitle}</p> : null}
        {meta ? <div className="ds-page-meta">{meta}</div> : null}
      </div>
      {actions ? <div className="ds-page-actions">{actions}</div> : null}
    </header>
  )
}
