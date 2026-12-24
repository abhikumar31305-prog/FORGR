import { useEffect, useState, type FormEvent } from 'react'
import { AlertTriangle, Award, BookOpen, Lock, Trophy } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ChartCard,
  DataTable,
  EmptyState,
  ErrorState,
  FormField,
  MetricCard,
  PageHeader,
  SectionCard,
  SkeletonLoader,
  StatusBadge,
  type DataTableColumn,
} from '../../components/ui'
import { useAuth } from '../../context/useAuth'
import { getAcademics, updateAcademics } from '../../services/featureApi'
import type { AcademicRecord } from '../../types/domain'

export function AcademicsPage() {
  const { session } = useAuth()
  const [academics, setAcademics] = useState<AcademicRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')

  const [semester, setSemester] = useState('1')
  const [cgpa, setCgpa] = useState('')
  const [sgpa, setSgpa] = useState('')
  const [backlogs, setBacklogs] = useState('0')

  useEffect(() => {
    async function load() {
      if (!session?.studentId && session?.role !== 'admin') {
        setIsLoading(false)
        return
      }

      const sid = session?.studentId
      if (!sid) {
        setError('A linked student profile is required to view individual academic records.')
        setIsLoading(false)
        return
      }
      setIsLoading(true)
      setError('')

      try {
        const data = await getAcademics(sid)
        setAcademics(data)
        if (data.length) {
          const latest = data[data.length - 1]
          setSemester(String(latest.semester))
          setCgpa(String(latest.cgpa))
          setSgpa(String(latest.sgpa))
          setBacklogs(String(latest.backlogs))
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load academic records.')
      } finally {
        setIsLoading(false)
      }
    }

    void load()
  }, [session])

  const onSave = async (e: FormEvent) => {
    e.preventDefault()
    const sid = session?.studentId
    if (!sid) {
      setError('A linked student profile is required.')
      return
    }
    setIsSaving(true)
    setError('')
    setSaveMessage('')

    try {
      await updateAcademics(sid, {
        semester: Number(semester),
        cgpa: Number(cgpa),
        sgpa: Number(sgpa),
        backlogs: Number(backlogs),
      })
      const refreshed = await getAcademics(sid)
      setAcademics(refreshed)
      setSaveMessage('Academic records updated successfully.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update academic record.')
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="ds-stack">
        <SkeletonLoader type="card" />
        <div className="ds-grid-4">
          <SkeletonLoader type="card" />
          <SkeletonLoader type="card" />
          <SkeletonLoader type="card" />
          <SkeletonLoader type="card" />
        </div>
        <SkeletonLoader type="table" rows={5} />
      </div>
    )
  }

  const latest = academics.length ? academics[academics.length - 1] : null
  const trendData = academics.map((a) => ({
    label: `Sem ${a.semester}`,
    CGPA: a.cgpa,
    SGPA: a.sgpa,
    Internal: a.internal_avg ?? null,
    External: a.external_avg ?? null,
  }))

  const columns: DataTableColumn<AcademicRecord>[] = [
    {
      key: 'semester',
      header: 'Semester',
      sortable: true,
      sortValue: (r) => r.semester,
      render: (row) => <strong>Semester {row.semester}</strong>,
    },
    {
      key: 'cgpa',
      header: 'CGPA',
      sortable: true,
      sortValue: (r) => r.cgpa,
      render: (row) => <strong>{row.cgpa.toFixed(2)}</strong>,
    },
    {
      key: 'sgpa',
      header: 'SGPA',
      sortable: true,
      sortValue: (r) => r.sgpa,
      render: (row) => row.sgpa.toFixed(2),
    },
    {
      key: 'backlogs',
      header: 'Backlogs',
      sortable: true,
      sortValue: (r) => r.backlogs,
      render: (row) => (
        <StatusBadge tone={row.backlogs === 0 ? 'success' : 'danger'} dot>
          {row.backlogs}
        </StatusBadge>
      ),
    },
    {
      key: 'rank',
      header: 'Class Rank',
      sortable: true,
      sortValue: (r) => r.class_rank ?? 9999,
      render: (row) => (row.class_rank ? `#${row.class_rank}` : '—'),
    },
    {
      key: 'internal',
      header: 'Internal Avg',
      sortable: true,
      sortValue: (r) => r.internal_avg ?? -1,
      render: (row) => row.internal_avg ?? '—',
    },
    {
      key: 'external',
      header: 'External Avg',
      sortable: true,
      sortValue: (r) => r.external_avg ?? -1,
      render: (row) => row.external_avg ?? '—',
    },
  ]

  return (
    <div className="ds-stack">
      <PageHeader
        eyebrow="Academic Intelligence"
        title="Academic Performance & Growth"
        subtitle="Track semester CGPA/SGPA progression, active backlogs, and internal vs. external exam performance."
      />

      {error && !academics.length ? <ErrorState message={error} /> : null}

      <section className="ds-grid-4" aria-label="Academic summary metrics">
        <MetricCard
          label="Cumulative CGPA"
          value={latest?.cgpa.toFixed(2) ?? '—'}
          unit={latest ? '/10' : undefined}
          delta="Overall grade"
          accent="var(--tempered)"
          icon={<Award size={16} />}
        />
        <MetricCard
          label="Latest SGPA"
          value={latest?.sgpa.toFixed(2) ?? '—'}
          delta={`Semester ${latest?.semester ?? 1}`}
          accent="var(--patina)"
          icon={<BookOpen size={16} />}
        />
        <MetricCard
          label="Active Backlogs"
          value={latest ? latest.backlogs : '—'}
          delta={latest ? (latest.backlogs === 0 ? 'Clear status' : 'Attention needed') : 'No academic record'}
          deltaTone={latest && latest.backlogs > 0 ? 'down' : 'flat'}
          accent="var(--ember)"
          icon={<AlertTriangle size={16} />}
        />
        <MetricCard
          label="Class Rank"
          value={latest?.class_rank != null ? `#${latest.class_rank}` : '—'}
          delta={latest?.class_rank != null ? 'Cohort standing' : 'Not reported'}
          accent="var(--amber)"
          icon={<Trophy size={16} />}
        />
      </section>

      <section className="ds-grid-2">
        <ChartCard title="CGPA / SGPA Progression" subtitle="Semester-by-semester grade trajectory">
          {trendData.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={trendData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 12 }} />
                <YAxis domain={[4, 10]} stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 12 }} />
                <Tooltip contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }} />
                <Legend />
                <Line type="monotone" dataKey="CGPA" stroke="var(--accent)" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="SGPA" stroke="#5FA37F" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState title="No grade history yet" description="Academic records will appear here once semester grades are published." />
          )}
        </ChartCard>

        <ChartCard title="Internal vs External Marks Average" subtitle="Continuous assessment compared with final examinations">
          {trendData.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={trendData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 11 }} />
                <YAxis domain={[0, 100]} stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 12 }} />
                <Tooltip contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }} />
                <Legend />
                <Bar dataKey="Internal" fill="#5FA8C4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="External" fill="#5FA37F" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState title="No exam averages yet" description="Internal and external exam averages will appear here when available." />
          )}
        </ChartCard>
      </section>

      <SectionCard title="Semester Breakdown" subtitle="Sortable historical transcript records by semester.">
        <DataTable
          rows={academics}
          columns={columns}
          rowKey={(r) => String(r.semester)}
          ariaLabel="Semester academic breakdown"
          emptyTitle="No semester records"
          emptyDescription="Semester-level academic records will appear here once imported or recorded."
          pageSize={10}
        />
      </SectionCard>

      {session?.role === 'faculty' || session?.role === 'admin' ? (
        <SectionCard title="Official Academic Record Entry" subtitle="Faculty & Admin write access for semester grades.">
          <form className="edit-form" onSubmit={onSave} style={{ display: 'grid', gap: 14 }}>
            <div className="ds-grid-4">
              <FormField label="Semester" htmlFor="acad-sem">
                <input id="acad-sem" type="number" min="1" max="8" value={semester} onChange={(e) => setSemester(e.target.value)} />
              </FormField>
              <FormField label="CGPA" htmlFor="acad-cgpa">
                <input id="acad-cgpa" type="number" step="0.01" min="0" max="10" value={cgpa} onChange={(e) => setCgpa(e.target.value)} />
              </FormField>
              <FormField label="SGPA" htmlFor="acad-sgpa">
                <input id="acad-sgpa" type="number" step="0.01" min="0" max="10" value={sgpa} onChange={(e) => setSgpa(e.target.value)} />
              </FormField>
              <FormField label="Backlogs" htmlFor="acad-backlogs">
                <input id="acad-backlogs" type="number" min="0" value={backlogs} onChange={(e) => setBacklogs(e.target.value)} />
              </FormField>
            </div>
            {error ? <div className="fg-error" role="alert">{error}</div> : null}
            {saveMessage ? <div className="fg-success" role="status">{saveMessage}</div> : null}
            <button className="ds-btn ds-btn-primary" type="submit" disabled={isSaving} style={{ width: 'fit-content' }}>
              {isSaving ? 'Updating...' : 'Save Official Academic Record'}
            </button>
          </form>
        </SectionCard>
      ) : (
        <SectionCard title="Official Transcript Status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="ds-empty-icon" style={{ marginBottom: 0 }}>
              <Lock size={18} />
            </div>
            <div>
              <strong style={{ display: 'block', color: 'var(--text)' }}>Verified Academic Transcript</strong>
              <p className="fg-cap" style={{ margin: '2px 0 0' }}>
                Academic marks, SGPA, CGPA, and backlogs are official institutional records verified by the Examination Authority & Faculty.
              </p>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  )
}
