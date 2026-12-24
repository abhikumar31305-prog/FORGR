import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { confirmPasswordReset, requestPasswordReset } from '../services/authApi'

export function PasswordResetPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')

    if (token && password !== confirmation) {
      setError('Passwords do not match.')
      return
    }

    setIsSubmitting(true)
    try {
      const result = token
        ? await confirmPasswordReset(token, password)
        : await requestPasswordReset(email.trim())
      setMessage(result.message)
      if (token) {
        setPassword('')
        setConfirmation('')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process this request.')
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
            <h2>{token ? 'Choose a new password' : 'Reset your password'}</h2>
            <p>
              {token
                ? 'Choose a new password for your FORGR account.'
                : 'Enter your account email. If it is registered, we will send a reset link.'}
            </p>
          </div>

          <form onSubmit={onSubmit}>
            {!token ? (
              <div className="forgr-field">
                <label htmlFor="reset-email">Account email</label>
                <div className="forgr-field-wrap">
                  <input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={255}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="forgr-field">
                  <label htmlFor="reset-password">New password</label>
                  <div className="forgr-field-wrap">
                    <input
                      id="reset-password"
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
                  <label htmlFor="reset-confirmation">Confirm new password</label>
                  <div className="forgr-field-wrap">
                    <input
                      id="reset-confirmation"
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
              </>
            )}

            {error && <div className="forgr-error" role="alert">{error}</div>}
            {message && <p role="status">{message}</p>}

            <button className="forgr-btn-forge" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Please wait...' : token ? 'Update password' : 'Send reset link'}
            </button>
          </form>
        </div>
      </section>
    </main>
  )
}
