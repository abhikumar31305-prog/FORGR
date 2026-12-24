import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Activity, FilePlus2, FileSpreadsheet, PenSquare } from 'lucide-react'
import {
  DataTable,
  ErrorState,
  FilterBar,
  MetricCard,
  PageHeader,
  SearchInput,
  SectionCard,
  StatusBadge,
  type DataTableColumn,
} from '../../components/ui'
import { getAdminAuditLogs, type AuditLogEntry } from '../../services/bulkImportApi'

function actionTone(action: string) {
  const a = action.toLowerCase()
  if (a === 'import') return 'info'
  if (a === 'create') return 'success'
  if (a === 'delete') return 'danger'
  return 'warning'
}

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionFilter, setActionFilter] = useState('all')
  const [tableFilter, setTableFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  const loadLogs = async () => {
    setIsLoading(true)
    setError('')
    try {
      const records = await getAdminAuditLogs(150, actionFilter, tableFilter, searchQuery)
      setLogs(records)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve system audit logs.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    const fetchLogs = async () => {
      try {
        const records = await getAdminAuditLogs(150, actionFilter, tableFilter, '')
        if (active) setLogs(records)
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to retrieve system audit logs.')
      } finally {
        if (active) setIsLoading(false)
      }
    }
    void fetchLogs()
    return () => {
      active = false
    }
  }, [actionFilter, tableFilter])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    void loadLogs()
  }

  const importCount = logs.filter((l) => l.action.toLowerCase() === 'import').length
  const updateCount = logs.filter((l) => l.action.toLowerCase() === 'update').length
  const createCount = logs.filter((l) => l.action.toLowerCase() === 'create').length

  const columns: DataTableColumn<AuditLogEntry>[] = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      sortable: true,
      sortValue: (e) => e.created_at,
      render: (entry) => (
        <span style={{ whiteSpace: 'nowrap', color: 'var(--text-subtle)', fontSize: 12 }}>
          {new Date(entry.created_at).toLocaleString()}
        </span>
      ),
    },
    {
      key: 'user',
      header: 'Actor',
      sortable: true,
      sortValue: (e) => e.user_email,
      render: (entry) => <strong>{entry.user_email}</strong>,
    },
    {
      key: 'action',
      header: 'Action',
      sortable: true,
      sortValue: (e) => e.action,
      render: (entry) => (
        <StatusBadge tone={actionTone(entry.action)}>
          {entry.action.toUpperCase()}
        </StatusBadge>
      ),
    },
    {
      key: 'table',
      header: 'Resource',
      sortable: true,
      sortValue: (e) => e.table_name,
      render: (entry) => <code style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{entry.table_name}</code>,
    },
    {
      key: 'student',
      header: 'Student ID',
      sortable: true,
      sortValue: (e) => e.student_id || '',
      render: (entry) => entry.student_id || 'All / Master',
    },
    {
      key: 'field',
      header: 'Field',
      render: (entry) => <span style={{ color: 'var(--text-subtle)' }}>{entry.field_changed || '—'}</span>,
    },
    {
      key: 'old',
      header: 'Old Value',
      render: (entry) => (
        <span
          style={{ display: 'inline-block', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-muted)' }}
          title={entry.old_value || ''}
        >
          {entry.old_value || '—'}
        </span>
      ),
    },
    {
      key: 'new',
      header: 'New Value',
      render: (entry) => (
        <span
          style={{ display: 'inline-block', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#10b981' }}
          title={entry.new_value || ''}
        >
          {entry.new_value || '—'}
        </span>
      ),
    },
  ]

  return (
    <div className="ds-stack">
      <PageHeader
        eyebrow="Enterprise Compliance & Security"
        title="Institutional Audit Trail"
        subtitle="Immutable log of all administrative mutations, bulk imports, and student record updates."
        actions={
          <>
            <Link to="/admin" className="ds-btn ds-btn-secondary">
              Admin Dashboard
            </Link>
            <Link to="/admin/bulk-import" className="ds-btn ds-btn-primary">
              Bulk Data Import
            </Link>
          </>
        }
      />

      <section className="ds-grid-4" aria-label="Audit summary metrics">
        <MetricCard label="Audited Events" value={logs.length.toLocaleString()} delta="Current filter view" accent="var(--tempered)" icon={<Activity size={16} />} />
        <MetricCard label="Bulk Imports" value={importCount.toLocaleString()} delta="Batch ingestion events" accent="var(--amber)" icon={<FileSpreadsheet size={16} />} />
        <MetricCard label="Record Updates" value={updateCount.toLocaleString()} delta="Field modifications" accent="var(--ember)" icon={<PenSquare size={16} />} />
        <MetricCard label="Entities Created" value={createCount.toLocaleString()} delta="New records" accent="var(--patina)" icon={<FilePlus2 size={16} />} />
      </section>

      {error && <ErrorState message={error} onRetry={() => void loadLogs()} />}

      <SectionCard title="Audit Event Log" subtitle="Filter by action type, target table, or actor email.">
        <form onSubmit={handleSearchSubmit}>
          <FilterBar meta={<span>{logs.length} events</span>}>
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search user email or student ID..."
              ariaLabel="Search audit logs"
            />
            <select aria-label="Filter by action" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
              <option value="all">All Actions</option>
              <option value="import">Import</option>
              <option value="create">Create</option>
              <option value="update">Update</option>
              <option value="delete">Delete</option>
            </select>
            <select aria-label="Filter by table" value={tableFilter} onChange={(e) => setTableFilter(e.target.value)}>
              <option value="all">All Tables</option>
              <option value="students">Students</option>
              <option value="academics">Academics</option>
              <option value="attendance">Attendance</option>
              <option value="skills">Skills</option>
              <option value="placement">Placement</option>
              <option value="portfolio">Portfolio</option>
              <option value="risk">Risk</option>
              <option value="unified">Unified</option>
            </select>
            <button type="submit" className="ds-btn ds-btn-primary ds-btn-sm">
              Apply
            </button>
          </FilterBar>
        </form>

        <DataTable
          rows={logs}
          columns={columns}
          rowKey={(e) => String(e.id)}
          ariaLabel="Institutional audit log"
          isLoading={isLoading}
          emptyTitle="No audit events found"
          emptyDescription="No audit events match the selected action or table filters."
          pageSize={20}
        />
      </SectionCard>
    </div>
  )
}
