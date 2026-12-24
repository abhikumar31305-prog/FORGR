import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Database, Download, FilePlus2, Layers, RefreshCw, X } from 'lucide-react'
import {
  DataTable,
  ErrorState,
  MetricCard,
  PageHeader,
  SectionCard,
  StatusBadge,
  type DataTableColumn,
} from '../../components/ui'
import {
  downloadImportErrorReport,
  getImportBatchErrors,
  getImportHistory,
  type ImportHistoryRecord,
} from '../../services/bulkImportApi'

export function AdminImportHistoryPage() {
  const [history, setHistory] = useState<ImportHistoryRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedBatchErrors, setSelectedBatchErrors] = useState<{
    batch_id: string
    file_name: string
    status: string
    failed_rows: number
    errors: unknown[]
  } | null>(null)
  const [loadingBatchId, setLoadingBatchId] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      setError('')
      try {
        const records = await getImportHistory(100)
        setHistory(records)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load import history.')
      } finally {
        setIsLoading(false)
      }
    }
    void load()
  }, [])

  const handleViewErrors = async (batchId: string) => {
    setLoadingBatchId(batchId)
    try {
      const data = await getImportBatchErrors(batchId)
      setSelectedBatchErrors(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load batch error details.')
    } finally {
      setLoadingBatchId(null)
    }
  }

  const totalProcessed = history.reduce((acc, h) => acc + h.total_rows, 0)
  const totalInserted = history.reduce((acc, h) => acc + h.inserted_rows, 0)
  const totalUpdated = history.reduce((acc, h) => acc + h.updated_rows, 0)

  const columns: DataTableColumn<ImportHistoryRecord>[] = [
    {
      key: 'batch',
      header: 'Batch ID',
      sortable: true,
      sortValue: (r) => r.import_batch_id,
      render: (r) => <code style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{r.import_batch_id}</code>,
    },
    {
      key: 'created',
      header: 'Date / Time',
      sortable: true,
      sortValue: (r) => r.created_at,
      render: (r) => <span style={{ whiteSpace: 'nowrap', fontSize: 12, color: 'var(--text-subtle)' }}>{new Date(r.created_at).toLocaleString()}</span>,
    },
    {
      key: 'admin',
      header: 'Admin',
      sortable: true,
      sortValue: (r) => r.admin_email,
      render: (r) => r.admin_email,
    },
    {
      key: 'dataset',
      header: 'Dataset',
      sortable: true,
      sortValue: (r) => r.dataset_type,
      render: (r) => <StatusBadge tone="info">{r.dataset_type.toUpperCase()}</StatusBadge>,
    },
    {
      key: 'file',
      header: 'File',
      render: (r) => (
        <span style={{ display: 'inline-block', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.file_name}>
          {r.file_name}
        </span>
      ),
    },
    {
      key: 'mode',
      header: 'Mode',
      render: (r) => <StatusBadge tone="neutral">{r.import_mode.toUpperCase()}</StatusBadge>,
    },
    {
      key: 'counts',
      header: 'Ins / Upd / Fail',
      render: (r) => (
        <span style={{ whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
          <span style={{ color: '#10b981' }}>+{r.inserted_rows}</span> /{' '}
          <span style={{ color: '#f59e0b' }}>~{r.updated_rows}</span> /{' '}
          <span style={{ color: r.failed_rows > 0 ? '#ef4444' : 'var(--text-muted)' }}>!{r.failed_rows}</span>
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => (
        <StatusBadge
          tone={r.status === 'Completed' ? 'success' : r.status === 'Failed' ? 'danger' : 'warning'}
          dot
        >
          {r.status}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (r) => (
        <div style={{ display: 'inline-flex', gap: 6 }}>
          <button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            disabled={loadingBatchId === r.import_batch_id}
            onClick={() => void handleViewErrors(r.import_batch_id)}
          >
            Details
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-secondary ds-btn-sm"
            onClick={() => void downloadImportErrorReport(r.import_batch_id)}
            aria-label={`Download error report for ${r.import_batch_id}`}
          >
            <Download size={13} />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div className="ds-stack">
      <PageHeader
        eyebrow="Institutional Data Governance"
        title="Bulk Import History"
        subtitle="Review institutional CSV batch uploads, validation summaries, and row-level synchronization logs."
        actions={
          <>
            <Link to="/admin" className="ds-btn ds-btn-secondary">
              Admin Dashboard
            </Link>
            <Link to="/admin/bulk-import" className="ds-btn ds-btn-primary">
              New Bulk Import
            </Link>
          </>
        }
      />

      <section className="ds-grid-4" aria-label="Import history metrics">
        <MetricCard label="Total Batches" value={history.length.toLocaleString()} delta="Import logs recorded" accent="var(--tempered)" icon={<Layers size={16} />} />
        <MetricCard label="Rows Processed" value={totalProcessed.toLocaleString()} delta="Across all batches" accent="var(--amber)" icon={<Database size={16} />} />
        <MetricCard label="Inserted Records" value={totalInserted.toLocaleString()} delta="New student rows" deltaTone="up" accent="var(--patina)" icon={<FilePlus2 size={16} />} />
        <MetricCard label="Updated Records" value={totalUpdated.toLocaleString()} delta="Existing synced rows" accent="var(--ember)" icon={<RefreshCw size={16} />} />
      </section>

      {error && <ErrorState message={error} />}

      <SectionCard title="Historical Import Log" subtitle="Comprehensive record of institutional imports with modes, counts, and error reports.">
        <DataTable
          rows={history}
          columns={columns}
          rowKey={(r) => String(r.id)}
          ariaLabel="Bulk import history"
          isLoading={isLoading}
          emptyTitle="No bulk import records yet"
          emptyDescription="Uploaded batches will appear here with detailed row counts and downloadable error reports."
          pageSize={15}
        />
      </SectionCard>

      {selectedBatchErrors && (
        <div className="ds-modal-backdrop" role="dialog" aria-modal="true" aria-label="Batch error details">
          <div className="ds-modal" style={{ width: 'min(760px, 100%)', maxHeight: '85vh', overflowY: 'auto' }}>
            <div className="ds-modal-header">
              <h3>Batch Details: {selectedBatchErrors.batch_id}</h3>
              <button
                type="button"
                className="ds-icon-btn"
                onClick={() => setSelectedBatchErrors(null)}
                aria-label="Close batch details"
              >
                <X size={16} />
              </button>
            </div>
            <p className="ds-modal-desc">
              File: <strong>{selectedBatchErrors.file_name}</strong> · Status: <strong>{selectedBatchErrors.status}</strong> · Failed rows:{' '}
              <strong>{selectedBatchErrors.failed_rows}</strong>
            </p>
            <div style={{ background: 'var(--surface)', borderRadius: 10, padding: 14, border: '1px solid var(--border)', maxHeight: 360, overflowY: 'auto' }}>
              {selectedBatchErrors.errors.length === 0 ? (
                <p style={{ margin: 0, color: '#10b981', fontWeight: 600 }}>No row-level errors logged for this batch.</p>
              ) : (
                <pre style={{ margin: 0, fontSize: 12, fontFamily: 'var(--font-mono)', whiteSpace: 'pre-wrap', color: 'var(--text)' }}>
                  {JSON.stringify(selectedBatchErrors.errors, null, 2)}
                </pre>
              )}
            </div>
            <div className="ds-modal-actions">
              <button
                type="button"
                className="ds-btn ds-btn-secondary"
                onClick={() => setSelectedBatchErrors(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="ds-btn ds-btn-primary"
                onClick={() => void downloadImportErrorReport(selectedBatchErrors.batch_id)}
              >
                <Download size={14} />
                Download Error Report (CSV)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
