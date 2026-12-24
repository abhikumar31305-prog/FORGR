import { Link } from 'react-router-dom'
import { FileQuestion } from 'lucide-react'
import { StatusBadge } from '../components/ui'

export function NotFoundPage() {
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '2rem' }}>
      <section
        className="fg-card"
        style={{
          maxWidth: 460,
          width: '100%',
          textAlign: 'center',
          padding: '2.5rem 2rem',
          display: 'grid',
          gap: 14,
          justifyItems: 'center',
        }}
      >
        <div className="ds-empty-icon">
          <FileQuestion size={22} />
        </div>
        <StatusBadge tone="neutral">404 · PAGE NOT FOUND</StatusBadge>
        <h1 className="ds-page-title">Page Not Found</h1>
        <p className="ds-page-subtitle">
          The page you requested does not exist or has been moved.
        </p>
        <Link to="/" className="ds-btn ds-btn-primary" style={{ marginTop: 8 }}>
          Return to FORGR Home →
        </Link>
      </section>
    </main>
  )
}
