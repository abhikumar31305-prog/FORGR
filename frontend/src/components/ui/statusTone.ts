export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

export function riskToTone(risk?: string | null): StatusTone {
  const normalized = (risk || '').toLowerCase()
  if (normalized === 'high') return 'danger'
  if (normalized === 'medium') return 'warning'
  if (normalized === 'low') return 'success'
  return 'neutral'
}
