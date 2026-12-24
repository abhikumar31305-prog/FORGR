import type { ReactNode } from 'react'

interface FilterBarProps {
  children: ReactNode
  meta?: ReactNode
}

export function FilterBar({ children, meta }: FilterBarProps) {
  return (
    <div className="ds-filter-bar">
      <div className="ds-filter-controls">{children}</div>
      {meta ? <div className="ds-filter-meta">{meta}</div> : null}
    </div>
  )
}
