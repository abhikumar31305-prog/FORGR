import { useEffect, useMemo, useState } from 'react'
import { BriefcaseBusiness, CheckCircle2, Download, TrendingUp, Users } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ChartCard,
  DataTable,
  ErrorState,
  FilterBar,
  MetricCard,
  PageHeader,
  SearchInput,
  SectionCard,
  SkeletonLoader,
  StatusBadge,
  type DataTableColumn,
} from '../../components/ui'
import { getPlacementDashboardData } from '../../services/dashboardApi'
import { getStudents } from '../../services/studentsApi'
import type { PlacementCandidateRow, PlacementDashboardData, Student } from '../../types/domain'

const probColor: Record<string, string> = {
  Low: '#ef4444',
  Medium: '#f59e0b',
  High: '#10b981',
}

function probTone(prob: string) {
  const p = prob.toLowerCase()
  if (p === 'high') return 'success'
  if (p === 'medium') return 'warning'
  return 'danger'
}

function exportCandidatesCsv(rows: PlacementCandidateRow[]) {
  const headers = ['Student ID', 'Name', 'Department', 'Year', 'Aptitude', 'Resume', 'Comm', 'Interview', 'Coding', 'Employability', 'Probability', 'Status', 'Package LPA']
  const csv = [
    headers,
    ...rows.map((c) => [
      c.student_id,
      c.name,
      c.department,
      c.year,
      c.aptitude_score,
      c.resume_score,
      c.communication_score,
      c.interview_readiness,
      c.coding_score,
      c.employability_score.toFixed(1),
      c.placement_probability,
      c.placed ? 'Placed' : 'Pending',
      c.placed && c.package_lpa > 0 ? c.package_lpa.toFixed(1) : '',
    ]),
  ]
    .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\n')

  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'forgr-placement-pipeline.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function PlacementDashboardPage() {
  const [allStudents, setAllStudents] = useState<Student[]>([])
  const [data, setData] = useState<PlacementDashboardData | null>(null)
  const [branchFilter, setBranchFilter] = useState('all')
  const [yearFilter, setYearFilter] = useState('all')
  const [probFilter, setProbFilter] = useState('all')
  const [placedFilter, setPlacedFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      setError('')

      try {
        const [loadedStudents, dashboardData] = await Promise.all([
          getStudents(),
          getPlacementDashboardData(),
        ])
        setAllStudents(loadedStudents)
        setData(dashboardData)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load placement dashboard.')
      } finally {
        setIsLoading(false)
      }
    }

    void load()
  }, [])

  const branches = useMemo(() => {
    return ['all', ...new Set(allStudents.map((s) => s.department))]
  }, [allStudents])

  const filteredCandidates = useMemo(() => {
    if (!data) return []
    const q = searchQuery.trim().toLowerCase()
    return data.candidates.filter((c) => {
      const branchMatch = branchFilter === 'all' || c.department === branchFilter
      const yearMatch = yearFilter === 'all' || String(c.year) === yearFilter
      const probMatch = probFilter === 'all' || c.placement_probability === probFilter
      const placedMatch =
        placedFilter === 'all' ||
        (placedFilter === 'placed' && c.placed) ||
        (placedFilter === 'not_placed' && !c.placed)
      const searchMatch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.student_id.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q)
      return branchMatch && yearMatch && probMatch && placedMatch && searchMatch
    })
  }, [branchFilter, data, placedFilter, probFilter, searchQuery, yearFilter])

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
        <SkeletonLoader type="table" rows={6} />
      </div>
    )
  }

  if (error || !data) {
    return <ErrorState title="Unable to load placement dashboard" message={error || 'Unknown dashboard error.'} />
  }

  const placedRate = data.totalCandidates > 0 ? Math.round((data.placedCount / data.totalCandidates) * 100) : 0

  const columns: DataTableColumn<PlacementCandidateRow>[] = [
    {
      key: 'candidate',
      header: 'Candidate',
      sortable: true,
      sortValue: (c) => c.name,
      render: (c) => (
        <div>
          <strong style={{ display: 'block', color: 'var(--text)' }}>{c.name}</strong>
          <small style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
            {c.student_id} · {c.department} (Y{c.year})
          </small>
        </div>
      ),
    },
    { key: 'aptitude', header: 'Aptitude', sortable: true, sortValue: (c) => c.aptitude_score, render: (c) => c.aptitude_score },
    { key: 'resume', header: 'Resume', sortable: true, sortValue: (c) => c.resume_score, render: (c) => c.resume_score },
    { key: 'interview', header: 'Interview', sortable: true, sortValue: (c) => c.interview_readiness, render: (c) => c.interview_readiness },
    { key: 'coding', header: 'Coding', sortable: true, sortValue: (c) => c.coding_score, render: (c) => c.coding_score },
    {
      key: 'employability',
      header: 'Employability',
      sortable: true,
      sortValue: (c) => c.employability_score,
      render: (c) => <strong>{c.employability_score.toFixed(1)}</strong>,
    },
    {
      key: 'probability',
      header: 'Probability',
      sortable: true,
      sortValue: (c) => c.placement_probability,
      render: (c) => <StatusBadge tone={probTone(c.placement_probability)}>{c.placement_probability}</StatusBadge>,
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (c) => (c.placed ? 1 : 0),
      render: (c) => (
        <StatusBadge tone={c.placed ? 'success' : 'neutral'} dot>
          {c.placed ? 'Placed' : 'Pending'}
        </StatusBadge>
      ),
    },
    {
      key: 'package',
      header: 'Package',
      sortable: true,
      sortValue: (c) => c.package_lpa,
      render: (c) => (c.placed && c.package_lpa > 0 ? `${c.package_lpa.toFixed(1)} LPA` : '—'),
    },
  ]

  return (
    <div className="ds-stack">
      <PageHeader
        eyebrow="Placement Cell Workspace"
        title="Candidate Pipeline & Readiness"
        subtitle="Rank graduating cohorts, inspect employability score bands, and export placement-ready shortlists."
        actions={
          <button
            type="button"
            className="ds-btn ds-btn-secondary"
            onClick={() => exportCandidatesCsv(filteredCandidates)}
            disabled={filteredCandidates.length === 0}
          >
            <Download size={15} />
            Export shortlist CSV
          </button>
        }
      />

      <section className="ds-grid-4" aria-label="Placement metrics">
        <MetricCard
          label="Total Candidates"
          value={data.totalCandidates.toLocaleString()}
          delta="Eligible pipeline"
          accent="var(--tempered)"
          icon={<Users size={16} />}
        />
        <MetricCard
          label="Placed Students"
          value={data.placedCount.toLocaleString()}
          delta={`${placedRate}% placement rate`}
          deltaTone="up"
          accent="var(--patina)"
          icon={<CheckCircle2 size={16} />}
        />
        <MetricCard
          label="Avg Employability"
          value={data.avgEmployability.toFixed(1)}
          unit="/100"
          delta="Cohort readiness index"
          accent="var(--amber)"
          icon={<TrendingUp size={16} />}
        />
        <MetricCard
          label="Average Package"
          value={data.avgPackage > 0 ? `${data.avgPackage.toFixed(1)}` : '—'}
          unit={data.avgPackage > 0 ? ' LPA' : undefined}
          delta="Across placed offers"
          accent="var(--ember)"
          icon={<BriefcaseBusiness size={16} />}
        />
      </section>

      <section className="ds-grid-2">
        <ChartCard title="Placement Probability Distribution" subtitle="Candidate split by predicted placement tier">
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={data.probabilityDistribution}
                dataKey="students"
                nameKey="level"
                cx="50%"
                cy="50%"
                innerRadius={52}
                outerRadius={88}
                paddingAngle={3}
                label
              >
                {data.probabilityDistribution.map((entry) => (
                  <Cell key={entry.level} fill={probColor[entry.level] ?? '#5FA8C4'} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }}
              />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Employability Score Bands" subtitle="Distribution of candidates across readiness brackets">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={data.scoreBands} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="band" stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 12 }} />
              <YAxis stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 12 }} allowDecimals={false} />
              <Tooltip
                contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }}
              />
              <Bar dataKey="count" fill="#5FA8C4" radius={[6, 6, 0, 0]} name="Students" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      <SectionCard title="Candidate Ranking" subtitle="Click any column header to sort candidates across readiness dimensions.">
        <FilterBar meta={<span>{filteredCandidates.length} of {data.candidates.length} candidates</span>}>
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search by name or ID..."
            ariaLabel="Search candidates"
          />
          <select aria-label="Filter by branch" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
            {branches.map((b) => (
              <option key={b} value={b}>{b === 'all' ? 'All branches' : b}</option>
            ))}
          </select>
          <select aria-label="Filter by year" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
            <option value="all">All years</option>
            <option value="1">Year 1</option>
            <option value="2">Year 2</option>
            <option value="3">Year 3</option>
            <option value="4">Year 4</option>
          </select>
          <select aria-label="Filter by probability" value={probFilter} onChange={(e) => setProbFilter(e.target.value)}>
            <option value="all">All probabilities</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
          </select>
          <select aria-label="Filter by placement status" value={placedFilter} onChange={(e) => setPlacedFilter(e.target.value)}>
            <option value="all">All status</option>
            <option value="placed">Placed</option>
            <option value="not_placed">Not placed</option>
          </select>
        </FilterBar>

        <DataTable
          rows={filteredCandidates}
          columns={columns}
          rowKey={(c) => c.student_id}
          ariaLabel="Placement candidate ranking"
          initialSortKey="employability"
          initialSortDirection="desc"
          pageSize={15}
        />
      </SectionCard>
    </div>
  )
}
