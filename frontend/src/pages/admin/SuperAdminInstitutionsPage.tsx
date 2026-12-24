import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Building2, CheckCircle2, MailPlus, ShieldAlert, Users } from 'lucide-react'
import {
  ConfirmDialog,
  DataTable,
  ErrorState,
  FilterBar,
  FormField,
  MetricCard,
  PageHeader,
  SearchInput,
  SectionCard,
  StatusBadge,
  type DataTableColumn,
} from '../../components/ui'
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
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  const [inviteInstitutionId, setInviteInstitutionId] = useState<number | ''>('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'admin' | 'faculty' | 'placement_cell' | 'student' | 'parent' | 'recruiter'>('admin')
  const [isInviting, setIsInviting] = useState(false)

  const [pendingToggle, setPendingToggle] = useState<Institution | null>(null)
  const [isToggling, setIsToggling] = useState(false)

  const load = async (query = search) => {
    setIsLoading(true)
    setError('')
    try {
      setInstitutions(await listInstitutions(query))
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
    setIsCreating(true)
    try {
      await createInstitution({
        name: name.trim(),
        code: code.trim(),
        contact_email: contactEmail.trim() || undefined,
      })
      setName('')
      setCode('')
      setContactEmail('')
      setMessage('Institution created successfully.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create institution.')
    } finally {
      setIsCreating(false)
    }
  }

  const confirmToggleActive = async () => {
    if (!pendingToggle) return
    setIsToggling(true)
    setError('')
    setMessage('')
    try {
      await setInstitutionActive(pendingToggle.id, !pendingToggle.is_active)
      setMessage(`Institution ${pendingToggle.is_active ? 'deactivated' : 'activated'} successfully.`)
      setPendingToggle(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update institution status.')
    } finally {
      setIsToggling(false)
    }
  }

  const onInvite = async (event: FormEvent) => {
    event.preventDefault()
    if (inviteInstitutionId === '') return
    setError('')
    setMessage('')
    setIsInviting(true)
    try {
      await inviteInstitutionMember(inviteInstitutionId, inviteEmail.trim(), inviteRole)
      setInviteEmail('')
      setMessage('Institution invitation created and dispatched.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create invitation.')
    } finally {
      setIsInviting(false)
    }
  }

  const filteredInstitutions = useMemo(() => {
    const q = search.trim().toLowerCase()
    return institutions.filter((inst) => {
      const statusMatch =
        statusFilter === 'all' ||
        (statusFilter === 'active' && inst.is_active) ||
        (statusFilter === 'inactive' && !inst.is_active)
      const searchMatch =
        !q ||
        inst.name.toLowerCase().includes(q) ||
        inst.code.toLowerCase().includes(q) ||
        (inst.contact_email || '').toLowerCase().includes(q)
      return statusMatch && searchMatch
    })
  }, [institutions, search, statusFilter])

  const activeCount = institutions.filter((i) => i.is_active).length
  const inactiveCount = institutions.length - activeCount
  const pendingOnboarding = institutions.filter((i) => i.onboarding_status !== 'completed' && i.onboarding_status !== 'active').length

  const columns: DataTableColumn<Institution>[] = [
    {
      key: 'name',
      header: 'Institution',
      sortable: true,
      sortValue: (i) => i.name,
      render: (inst) => (
        <div>
          <strong style={{ display: 'block', color: 'var(--text)' }}>{inst.name}</strong>
          <small style={{ color: 'var(--text-muted)' }}>{inst.contact_email || 'No contact email'}</small>
        </div>
      ),
    },
    {
      key: 'code',
      header: 'Code',
      sortable: true,
      sortValue: (i) => i.code,
      render: (inst) => <code style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{inst.code}</code>,
    },
    {
      key: 'onboarding',
      header: 'Onboarding',
      sortable: true,
      sortValue: (i) => i.onboarding_status,
      render: (inst) => (
        <StatusBadge tone={inst.onboarding_status === 'active' || inst.onboarding_status === 'completed' ? 'info' : 'neutral'}>
          {inst.onboarding_status}
        </StatusBadge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (i) => (i.is_active ? 1 : 0),
      render: (inst) => (
        <StatusBadge tone={inst.is_active ? 'success' : 'danger'} dot>
          {inst.is_active ? 'Active' : 'Inactive'}
        </StatusBadge>
      ),
    },
    {
      key: 'created',
      header: 'Provisioned',
      sortable: true,
      sortValue: (i) => i.created_at,
      render: (inst) => new Date(inst.created_at).toLocaleDateString(),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (inst) => (
        <button
          type="button"
          className="ds-btn ds-btn-secondary ds-btn-sm"
          onClick={() => setPendingToggle(inst)}
        >
          {inst.is_active ? 'Deactivate' : 'Activate'}
        </button>
      ),
    },
  ]

  return (
    <div className="ds-stack">
      <PageHeader
        eyebrow="Platform Control Center"
        title="Institution Management"
        subtitle="Provision multi-tenant educational institutions, govern tenant activation, and issue role invitations."
        actions={
          <button type="button" className="ds-btn ds-btn-secondary" onClick={() => void load('')}>
            Refresh directory
          </button>
        }
      />

      <section className="ds-grid-4" aria-label="Platform institution metrics">
        <MetricCard
          label="Total Institutions"
          value={institutions.length}
          delta="Provisioned tenants"
          accent="var(--tempered)"
          icon={<Building2 size={16} />}
        />
        <MetricCard
          label="Active Tenants"
          value={activeCount}
          delta="Live production access"
          deltaTone="up"
          accent="var(--patina)"
          icon={<CheckCircle2 size={16} />}
        />
        <MetricCard
          label="Inactive / Suspended"
          value={inactiveCount}
          delta="Restricted access"
          deltaTone={inactiveCount > 0 ? 'down' : 'flat'}
          accent="var(--ember)"
          icon={<ShieldAlert size={16} />}
        />
        <MetricCard
          label="Onboarding Queue"
          value={pendingOnboarding}
          delta="Awaiting completion"
          accent="var(--amber)"
          icon={<Users size={16} />}
        />
      </section>

      {error && <ErrorState message={error} onRetry={() => void load()} />}
      {message && <div className="fg-success" role="status">{message}</div>}

      <section className="ds-grid-2">
        <SectionCard title="Create Institution" subtitle="Provision a new isolated institutional tenant.">
          <form className="edit-form" onSubmit={onCreate} style={{ display: 'grid', gap: 14 }}>
            <FormField label="Institution Name" htmlFor="inst-name">
              <input
                id="inst-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Horizon Institute of Technology"
                required
              />
            </FormField>
            <div className="ds-grid-2">
              <FormField label="Tenant Code" htmlFor="inst-code" hint="Uppercase identifier">
                <input
                  id="inst-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                  placeholder="HIT-2026"
                  required
                />
              </FormField>
              <FormField label="Contact Email" htmlFor="inst-email">
                <input
                  id="inst-email"
                  type="email"
                  value={contactEmail}
                  onChange={(event) => setContactEmail(event.target.value)}
                  placeholder="admin@institution.edu"
                />
              </FormField>
            </div>
            <button className="ds-btn ds-btn-primary" type="submit" disabled={isCreating} style={{ width: 'fit-content' }}>
              {isCreating ? 'Provisioning...' : 'Create Institution'}
            </button>
          </form>
        </SectionCard>

        <SectionCard title="Invite Institution Member" subtitle="Send a scoped onboarding invitation to a tenant role.">
          <form className="edit-form" onSubmit={onInvite} style={{ display: 'grid', gap: 14 }}>
            <FormField label="Institution" htmlFor="invite-inst">
              <select
                id="invite-inst"
                value={inviteInstitutionId}
                onChange={(event) => setInviteInstitutionId(event.target.value ? Number(event.target.value) : '')}
                required
              >
                <option value="">Select institution</option>
                {institutions.map((institution) => (
                  <option key={institution.id} value={institution.id}>{institution.name}</option>
                ))}
              </select>
            </FormField>
            <div className="ds-grid-2">
              <FormField label="Recipient Email" htmlFor="invite-email">
                <input
                  id="invite-email"
                  type="email"
                  value={inviteEmail}
                  onChange={(event) => setInviteEmail(event.target.value)}
                  placeholder="dean@institution.edu"
                  required
                />
              </FormField>
              <FormField label="Role" htmlFor="invite-role">
                <select
                  id="invite-role"
                  value={inviteRole}
                  onChange={(event) => setInviteRole(event.target.value as typeof inviteRole)}
                >
                  <option value="admin">Institution Admin</option>
                  <option value="faculty">Faculty</option>
                  <option value="placement_cell">Placement Cell</option>
                  <option value="student">Student</option>
                  <option value="parent">Parent</option>
                  <option value="recruiter">Recruiter</option>
                </select>
              </FormField>
            </div>
            <button className="ds-btn ds-btn-primary" type="submit" disabled={isInviting} style={{ width: 'fit-content' }}>
              <MailPlus size={15} />
              {isInviting ? 'Sending...' : 'Create Invitation'}
            </button>
          </form>
        </SectionCard>
      </section>

      <SectionCard title="Institutions Directory" subtitle="Search, filter, and manage active tenant status.">
        <FilterBar
          meta={<span>{filteredInstitutions.length} of {institutions.length} institutions</span>}
        >
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search name, code, or email..."
            ariaLabel="Search institutions"
          />
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          >
            <option value="all">All statuses</option>
            <option value="active">Active only</option>
            <option value="inactive">Inactive only</option>
          </select>
          <button className="ds-btn ds-btn-secondary ds-btn-sm" type="button" onClick={() => void load(search)}>
            Query server
          </button>
        </FilterBar>

        <DataTable
          rows={filteredInstitutions}
          columns={columns}
          rowKey={(inst) => String(inst.id)}
          ariaLabel="Institutions directory"
          isLoading={isLoading}
          emptyTitle="No institutions found"
          emptyDescription="Adjust your search query or provision a new institution above."
        />
      </SectionCard>

      <ConfirmDialog
        isOpen={Boolean(pendingToggle)}
        title={pendingToggle?.is_active ? 'Deactivate institution?' : 'Activate institution?'}
        description={
          pendingToggle?.is_active
            ? `Deactivating ${pendingToggle.name} will suspend member access for this tenant until reactivated.`
            : `Activating ${pendingToggle?.name ?? ''} will restore member access for this tenant.`
        }
        confirmLabel={pendingToggle?.is_active ? 'Deactivate' : 'Activate'}
        tone={pendingToggle?.is_active ? 'danger' : 'primary'}
        isBusy={isToggling}
        onConfirm={() => void confirmToggleActive()}
        onCancel={() => setPendingToggle(null)}
      />
    </div>
  )
}
