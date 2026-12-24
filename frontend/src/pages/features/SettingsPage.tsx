import { useState, type FormEvent } from 'react'
import { KeyRound, LogOut, Palette, User } from 'lucide-react'
import { FormField, PageHeader, SectionCard, StatusBadge, ThemeToggle } from '../../components/ui'
import { useAuth } from '../../context/useAuth'
import { useTheme } from '../../context/ThemeContext'
import { changePasswordApi } from '../../services/authApi'

export function SettingsPage() {
  const { session, logout } = useAuth()
  const { theme } = useTheme()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isSavingPassword, setIsSavingPassword] = useState(false)

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const onChangePassword = async (e: FormEvent) => {
    e.preventDefault()
    setMessage('')
    setError('')

    if (!currentPassword) {
      setError('Please enter your current password.')
      return
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.')
      return
    }

    try {
      setIsSavingPassword(true)
      const res = await changePasswordApi(currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setMessage(res.message || 'Password updated successfully.')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update password. Please check your current password.')
    } finally {
      setIsSavingPassword(false)
    }
  }

  return (
    <div className="ds-stack">
      <PageHeader
        eyebrow="Settings & Account"
        title="Account & Workspace Preferences"
        subtitle="Manage your identity details, security credentials, and interface theme."
        actions={
          <button type="button" className="ds-btn ds-btn-secondary" onClick={logout}>
            <LogOut size={15} />
            Sign out
          </button>
        }
      />

      <section className="ds-grid-2">
        <SectionCard
          title="Account Details"
          subtitle="Authenticated session identity and role scope."
          action={<User size={16} style={{ color: 'var(--text-muted)' }} />}
        >
          <dl className="ui-account-details">
            <div><dt>Full name</dt><dd>{session?.name || '—'}</dd></div>
            <div><dt>Email address</dt><dd>{session?.email || '—'}</dd></div>
            <div>
              <dt>Role</dt>
              <dd><StatusBadge tone="info">{session?.role.replace('_', ' ').toUpperCase() ?? 'USER'}</StatusBadge></dd>
            </div>
            <div><dt>Linked profile ID</dt><dd>{session?.studentId || '—'}</dd></div>
          </dl>
        </SectionCard>

        <SectionCard
          title="Security & Password"
          subtitle="Update your account password (minimum 8 characters)."
          action={<KeyRound size={16} style={{ color: 'var(--text-muted)' }} />}
        >
          <form className="edit-form" onSubmit={onChangePassword} style={{ display: 'grid', gap: 14 }}>
            <FormField label="Current Password" htmlFor="set-current-pw">
              <input
                id="set-current-pw"
                type="password"
                placeholder="••••••••"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </FormField>

            <div className="ds-grid-2">
              <FormField label="New Password" htmlFor="set-new-pw" hint="Min 8 chars">
                <input
                  id="set-new-pw"
                  type="password"
                  placeholder="At least 8 characters"
                  minLength={8}
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Confirm New Password" htmlFor="set-confirm-pw">
                <input
                  id="set-confirm-pw"
                  type="password"
                  placeholder="Repeat new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </FormField>
            </div>

            {error ? <div className="fg-error" role="alert">{error}</div> : null}
            {message ? <div className="fg-success" role="status">{message}</div> : null}

            <button
              className="ds-btn ds-btn-primary"
              type="submit"
              disabled={isSavingPassword}
              style={{ width: 'fit-content' }}
            >
              {isSavingPassword ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </SectionCard>
      </section>

      <section className="ds-grid-2">
        <SectionCard
          title="Appearance & Theme"
          subtitle="Switch between Light-first workspace and Dark content mode."
          action={<Palette size={16} style={{ color: 'var(--text-muted)' }} />}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <div>
              <strong style={{ display: 'block', color: 'var(--text)' }}>
                Active theme: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
              </strong>
              <p className="fg-cap" style={{ margin: '2px 0 0' }}>
                Persists automatically across sessions in your browser.
              </p>
            </div>
            <ThemeToggle />
          </div>
        </SectionCard>

        <SectionCard title="Notifications" subtitle="Institutional alert delivery.">
          <p className="fg-cap" style={{ margin: 0 }}>
            Notification delivery preferences are managed by your institution administrator and are not currently configurable from this page.
          </p>
        </SectionCard>
      </section>
    </div>
  )
}
