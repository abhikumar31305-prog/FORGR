import { Link } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'
import { StatusBadge } from '../components/ui'
import { useAuth } from '../context/useAuth'
import { dashboardRouteForRole } from '../utils/routes'

export function UnauthorizedPage() {
  const { session } = useAuth()
  const returnRoute = session ? dashboardRouteForRole(session.role) : '/login'

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '2rem' }}>
      <section
        className="fg-card"
        style={{
          maxWidth: 480,
          width: '100%',
          textAlign: 'center',
          padding: '2.5rem 2rem',
          display: 'grid',
          gap: 14,
          justifyItems: 'center',
        }}
      >
        <div className="ds-empty-icon" style={{ color: '#ef4444', background: 'rgba(239,68,68,0.12)' }}>
          <ShieldAlert size={22} />
        </div>
        <StatusBadge tone="danger" dot>403 FORBIDDEN · ACCESS RESTRICTED</StatusBadge>
        <h1 className="ds-page-title" style={{ marginTop: 4 }}>Restricted Resource</h1>
        <p className="ds-page-subtitle">
          Your authenticated role{' '}
          <strong style={{ color: 'var(--text)' }}>({session?.role?.toUpperCase() || 'ANONYMOUS'})</strong>{' '}
          is not authorized to view this administrative or protected resource.
        </p>
        <Link to={returnRoute} className="ds-btn ds-btn-primary" style={{ marginTop: 8 }}>
          Return to Your Dashboard →
        </Link>
      </section>
    </main>
  )
}
