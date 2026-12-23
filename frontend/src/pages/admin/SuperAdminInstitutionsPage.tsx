import { useEffect, useState, type FormEvent } from 'react'
import { SectionCard } from '../../components/ui/SectionCard'
import {
  createInstitution,
  inviteInstitutionMember,
  listInstitutions,
  setInstitutionActive,
  type Institution,
} from '../../services/institutionApi'

export function SuperAdminInstitutionsPage() {
  const [institutions, setInstitutions] = useState<Institution[]>([])
  const [search, setSearch] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [inviteInstitutionId, setInviteInstitutionId] = useState<number | ''>('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'admin' | 'faculty' | 'placement_cell' | 'student' | 'parent' | 'recruiter'>('admin')

  const load = async () => {
    setIsLoading(true)
    setError('')
    try {
      setInstitutions(await listInstitutions(search))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load institutions.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    listInstitutions('')
      .then((records) => {
        if (active) setInstitutions(records)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load institutions.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const onCreate = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setMessage('')
    try {
      await createInstitution({
        name,
        code,
        contact_email: contactEmail || undefined,
      })
      setName('')
      setCode('')
      setContactEmail('')
      setMessage('Institution created successfully.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create institution.')
    }
  }

  const toggleActive = async (institution: Institution) => {
    setError('')
    setMessage('')
    try {
      await setInstitutionActive(institution.id, !institution.is_active)
      setMessage(`Institution ${institution.is_active ? 'deactivated' : 'activated'} successfully.`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update institution status.')
    }
  }

  const onInvite = async (event: FormEvent) => {
    event.preventDefault()
    if (inviteInstitutionId === '') return
    setError('')
    setMessage('')
    try {
      await inviteInstitutionMember(inviteInstitutionId, inviteEmail, inviteRole)
      setInviteEmail('')
      setMessage('Institution invitation created.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create invitation.')
    }
  }

  return (
    <div className="grid stagger">
      <header className="dashboard-hero">
        <p className="eyebrow">Platform Administration</p>
        <h1 className="headline" style={{ fontSize: '2rem' }}>Institution Management</h1>
        <p className="subtle">Create institutions, manage activation, and issue role invitations.</p>
      </header>

      {error && <div className="error">{error}</div>}
      {message && <div className="success">{message}</div>}

      <section className="grid two">
        <SectionCard title="Create Institution">
          <form className="edit-form" onSubmit={onCreate}>
            <div className="field"><span>Name</span><input value={name} onChange={(event) => setName(event.target.value)} required /></div>
            <div className="field"><span>Code</span><input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} required /></div>
            <div className="field"><span>Contact Email</span><input type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} /></div>
            <button className="btn btn-primary" type="submit">Create Institution</button>
          </form>
        </SectionCard>

        <SectionCard title="Invite Institution Member">
          <form className="edit-form" onSubmit={onInvite}>
            <div className="field">
              <span>Institution</span>
              <select value={inviteInstitutionId} onChange={(event) => setInviteInstitutionId(event.target.value ? Number(event.target.value) : '')} required>
                <option value="">Select institution</option>
                {institutions.map((institution) => <option key={institution.id} value={institution.id}>{institution.name}</option>)}
              </select>
            </div>
            <div className="field"><span>Email</span><input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} required /></div>
            <div className="field">
              <span>Role</span>
              <select value={inviteRole} onChange={(event) => setInviteRole(event.target.value as typeof inviteRole)}>
                <option value="admin">Institution Admin</option>
                <option value="faculty">Faculty</option>
                <option value="placement_cell">Placement Cell</option>
                <option value="student">Student</option>
                <option value="parent">Parent</option>
                <option value="recruiter">Recruiter</option>
              </select>
            </div>
            <button className="btn btn-primary" type="submit">Create Invitation</button>
          </form>
        </SectionCard>
      </section>

      <SectionCard title="Institutions">
        <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem' }}>
          <input className="input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search institutions" />
          <button className="button" type="button" onClick={() => void load()}>Search</button>
        </div>
        {isLoading ? <div className="loading">Loading institutions...</div> : (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {institutions.map((institution) => (
              <article className="card" key={institution.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <div>
                  <strong>{institution.name}</strong>
                  <div className="subtle">{institution.code} · {institution.onboarding_status}</div>
                </div>
                <button className="button" type="button" onClick={() => void toggleActive(institution)}>
                  {institution.is_active ? 'Deactivate' : 'Activate'}
                </button>
              </article>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  )
}
