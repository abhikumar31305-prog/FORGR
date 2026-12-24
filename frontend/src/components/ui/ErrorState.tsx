import type { ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'

interface ErrorStateProps {
  title?: string
  message: string
  onRetry?: () => void
  action?: ReactNode
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
  action,
}: ErrorStateProps) {
  return (
    <div className="ds-error-state" role="alert">
      <div className="ds-error-icon" aria-hidden="true">
        <AlertCircle size={20} strokeWidth={1.85} />
      </div>
      <div className="ds-error-copy">
        <h3>{title}</h3>
        <p>{message}</p>
      </div>
      {action ?? (onRetry ? (
        <button type="button" className="ds-btn ds-btn-secondary" onClick={onRetry}>
          Try again
        </button>
      ) : null)}
    </div>
  )
}
