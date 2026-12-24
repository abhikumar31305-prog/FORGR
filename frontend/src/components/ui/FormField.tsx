import type { ReactNode } from 'react'

interface FormFieldProps {
  label: string
  htmlFor?: string
  hint?: string
  error?: string
  children: ReactNode
  className?: string
}

export function FormField({ label, htmlFor, hint, error, children, className = '' }: FormFieldProps) {
  return (
    <div className={`ds-form-field ${className}`}>
      <div className="ds-form-label-row">
        <label htmlFor={htmlFor}>{label}</label>
        {hint ? <span className="ds-form-hint">{hint}</span> : null}
      </div>
      {children}
      {error ? <p className="ds-form-error" role="alert">{error}</p> : null}
    </div>
  )
}
