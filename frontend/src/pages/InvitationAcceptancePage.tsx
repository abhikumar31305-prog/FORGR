import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth'

export function InvitationAcceptancePage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const { acceptInvitation, session } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (session) return <Navigate to="/dashboard" replace />

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (!token) {
      setError('This invitation link is incomplete. Ask your administrator to send a new invitation.')
      return
    }
    if (password !== confirmation) {
      setError('Passwords do not match.')
      return
    }

    setIsSubmitting(true)
    try {
      await acceptInvitation(token, password)
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept this invitation.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="forgr-login-page">
      <section className="forgr-frame" style={{ maxWidth: 520, minHeight: 'auto', gridTemplateColumns: '1fr' }}>
        <div className="forgr-form-side">
          <div className="forgr-form-head">
            <Link to="/login" className="forgr-back-btn">Back to sign in</Link>
            <h2>Activate your FORGR account</h2>
            <p>Set a password to accept your institution’s invitation.</p>
          </div>

          <form onSubmit={onSubmit}>
            <div className="forgr-field">
              <label htmlFor="invite-password">Create password</label>
              <div className="forgr-field-wrap">
                <input
                  id="invite-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
            </div>
            <div className="forgr-field">
              <label htmlFor="invite-confirmation">Confirm password</label>
              <div className="forgr-field-wrap">
                <input
                  id="invite-confirmation"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                />
              </div>
            </div>
            {error && <div className="forgr-error" role="alert">{error}</div>}
            <button className="forgr-btn-forge" type="submit" disabled={isSubmitting || !token}>
              {isSubmitting ? 'Activating account...' : 'Accept invitation'}
            </button>
          </form>
        </div>
      </section>
    </main>
  )
}
