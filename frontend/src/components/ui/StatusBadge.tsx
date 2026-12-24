import type { ReactNode } from 'react'
import type { StatusTone } from './statusTone'

interface StatusBadgeProps {
  children: ReactNode
  tone?: StatusTone
  dot?: boolean
}

export function StatusBadge({ children, tone = 'neutral', dot = false }: StatusBadgeProps) {
  return (
    <span className={`ds-badge ds-badge-${tone}`}>
      {dot ? <span className="ds-badge-dot" aria-hidden="true" /> : null}
      {children}
    </span>
  )
}
