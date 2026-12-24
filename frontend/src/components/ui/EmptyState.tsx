import type { ReactNode } from 'react'
import { Inbox } from 'lucide-react'

interface EmptyStateProps {
  title: string
  description?: string
  icon?: ReactNode
  action?: ReactNode
}

export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <div className="ds-empty-state" role="status">
      <div className="ds-empty-icon" aria-hidden="true">
        {icon ?? <Inbox size={20} strokeWidth={1.75} />}
      </div>
      <h3 className="ds-empty-title">{title}</h3>
      {description ? <p className="ds-empty-desc">{description}</p> : null}
      {action ? <div className="ds-empty-action">{action}</div> : null}
    </div>
  )
}
