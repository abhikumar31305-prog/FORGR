interface ProgressBarProps {
  value: number
  max?: number
  label?: string
  showValue?: boolean
  color?: string
}

export function ProgressBar({
  value,
  max = 100,
  label,
  showValue = true,
  color,
}: ProgressBarProps) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100
  const safeValue = Number.isFinite(value) ? value : 0
  const percentage = Math.min(100, Math.max(0, (safeValue / safeMax) * 100))

  return (
    <div className="ui-progress">
      {label || showValue ? (
        <div className="ui-progress-heading">
          {label ? <span>{label}</span> : <span />}
          {showValue ? <span className="subtle">{Math.round(percentage)}%</span> : null}
        </div>
      ) : null}
      <div
        className="progress-bar"
        role="progressbar"
        aria-label={label || 'Progress'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percentage)}
      >
        <div
          className="progress-bar-fill"
          style={{
            width: `${percentage}%`,
            ...(color ? { background: color } : {}),
          }}
        />
      </div>
    </div>
  )
}
