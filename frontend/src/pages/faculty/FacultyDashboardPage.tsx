import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Award, Clock3, Download, Users } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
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
  ErrorState,
  FilterBar,
  MetricCard,
  PageHeader,
  SearchInput,
  SectionCard,
  SkeletonLoader,
  StatusBadge,
  riskToTone,
  type DataTableColumn,
} from '../../components/ui'
import { getFacultyDashboardData } from '../../services/dashboardApi'
import { getStudents } from '../../services/studentsApi'
import type { FacultyDashboardData, FacultyStudentRow, Student } from '../../types/domain'

function getInitials(name: string) {
  return name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
}

function exportFacultyCsv(rows: FacultyStudentRow[]) {
  const headers = ['Student ID', 'Name', 'Department', 'Year', 'Section', 'CGPA', 'Attendance %', 'Backlogs', 'Risk']
  const csv = [
    headers,
    ...rows.map((r) => [
      r.student_id,
      r.name,
      r.department,
      r.year,
      r.section ?? '',
      r.cgpa?.toFixed(2) ?? '',
      r.attendance_percentage != null ? Math.round(r.attendance_percentage) : '',
      r.backlogs,
      r.overall_risk,
    ]),
  ]
    .map((line) => line.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\n')

  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'forgr-faculty-cohort.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function FacultyDashboardPage() {
  const [allStudents, setAllStudents] = useState<Student[]>([])
  const [data, setData] = useState<FacultyDashboardData | null>(null)
  const [branchFilter, setBranchFilter] = useState('all')
  const [yearFilter, setYearFilter] = useState('all')
  const [riskFilter, setRiskFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStudent, setSelectedStudent] = useState<FacultyStudentRow | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      setError('')

      try {
        const [loadedStudents, dashboardData] = await Promise.all([
          getStudents(),
          getFacultyDashboardData(),
        ])
        setAllStudents(loadedStudents)
        setData(dashboardData)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load faculty dashboard.')
      } finally {
        setIsLoading(false)
      }
    }

    void load()
  }, [])

  const branches = useMemo(() => {
    return ['all', ...new Set(allStudents.map((s) => s.department))]
  }, [allStudents])

  const filteredStudents = useMemo(() => {
    if (!data) return []
    const q = searchQuery.trim().toLowerCase()
    return data.students.filter((s) => {
      const branchMatch = branchFilter === 'all' || s.department === branchFilter
      const yearMatch = yearFilter === 'all' || String(s.year) === yearFilter
      const riskMatch = riskFilter === 'all' || s.overall_risk === riskFilter
      const searchMatch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.student_id.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
      return branchMatch && yearMatch && riskMatch && searchMatch
    })
  }, [branchFilter, data, riskFilter, searchQuery, yearFilter])

  const skillChartData = useMemo(() => {
    if (!data) return []
    return Object.entries(data.skillAverages).map(([name, avg]) => ({ name, avg }))
  }, [data])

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
    return <ErrorState title="Unable to load faculty dashboard" message={error || 'Unknown dashboard error.'} />
  }

  const columns: DataTableColumn<FacultyStudentRow>[] = [
    {
      key: 'student',
      header: 'Student',
      sortable: true,
      sortValue: (s) => s.name,
      render: (s) => (
        <div className="fg-name-cell">
          <div className="fg-init" aria-hidden="true">{getInitials(s.name)}</div>
          <div>
            <strong style={{ display: 'block', color: 'var(--text)' }}>{s.name}</strong>
            <small style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              {s.student_id} · {s.department}
            </small>
          </div>
        </div>
      ),
    },
    {
      key: 'cohort',
      header: 'Year / Sec',
      sortable: true,
      sortValue: (s) => s.year,
      render: (s) => `Year ${s.year} · ${s.section ?? '—'}`,
    },
    {
      key: 'cgpa',
      header: 'CGPA',
      sortable: true,
      sortValue: (s) => s.cgpa ?? -1,
      render: (s) => (s.cgpa != null ? s.cgpa.toFixed(2) : '—'),
    },
    {
      key: 'attendance',
      header: 'Attendance',
      sortable: true,
      sortValue: (s) => s.attendance_percentage ?? -1,
      render: (s) => (s.attendance_percentage != null ? `${Math.round(s.attendance_percentage)}%` : '—'),
    },
    {
      key: 'backlogs',
      header: 'Backlogs',
      sortable: true,
      sortValue: (s) => s.backlogs,
      render: (s) => s.backlogs,
    },
    {
      key: 'risk',
      header: 'Risk',
      sortable: true,
      sortValue: (s) => s.overall_risk,
      render: (s) => <StatusBadge tone={riskToTone(s.overall_risk)} dot>{s.overall_risk}</StatusBadge>,
    },
  ]

  return (
    <div className="ds-stack">
      <PageHeader
        eyebrow="Faculty Workspace"
        title="Cohort Academic Intelligence"
        subtitle="Monitor assigned students, track semester attendance trends, and intervene early on academic risk."
        actions={
          <button
            type="button"
            className="ds-btn ds-btn-secondary"
            onClick={() => exportFacultyCsv(filteredStudents)}
            disabled={filteredStudents.length === 0}
          >
            <Download size={15} />
            Export cohort CSV
          </button>
        }
      />

      <section className="ds-grid-4" aria-label="Faculty cohort metrics">
        <MetricCard
          label="Total Students"
          value={data.totalStudents.toLocaleString()}
          delta="Assigned cohort"
          accent="var(--tempered)"
          icon={<Users size={16} />}
        />
        <MetricCard
          label="Average CGPA"
          value={data.avgCgpa.toFixed(2)}
          unit="/10"
          delta="Cohort standing"
          deltaTone="up"
          accent="var(--patina)"
          icon={<Award size={16} />}
        />
        <MetricCard
          label="Low Attendance"
          value={data.lowAttendanceCount.toLocaleString()}
          delta="Below 75% threshold"
          deltaTone={data.lowAttendanceCount > 0 ? 'down' : 'flat'}
          accent="var(--amber)"
          icon={<Clock3 size={16} />}
        />
        <MetricCard
          label="High Risk"
          value={data.highRiskCount.toLocaleString()}
          delta="Requires academic intervention"
          deltaTone={data.highRiskCount > 0 ? 'down' : 'flat'}
          accent="var(--ember)"
          icon={<AlertTriangle size={16} />}
        />
      </section>

      <section className="ds-grid-2">
        <ChartCard title="Attendance Trend by Semester" subtitle="Cohort average attendance over time">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={data.attendanceTrend} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="semester" stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 11 }} />
              <YAxis domain={[50, 100]} stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 11 }} />
              <Tooltip
                contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }}
              />
              <Line type="monotone" dataKey="avg_attendance" stroke="#5FA8C4" strokeWidth={2.5} dot={{ fill: '#5FA8C4', r: 4 }} name="Avg Attendance %" />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Skill Averages" subtitle="Mean competency scores across tracked domains">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={skillChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="name" stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 10 }} />
              <YAxis domain={[0, 100]} stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 11 }} />
              <Tooltip
                contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }}
              />
              <Bar dataKey="avg" fill="#5FA37F" radius={[5, 5, 0, 0]} name="Average Score" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      <SectionCard
        title="Student Performance Roster"
        subtitle="Click any student row to inspect their standing and backlog details."
      >
        <FilterBar meta={<span>{filteredStudents.length} of {data.students.length} students</span>}>
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search by name, ID, or branch..."
            ariaLabel="Search cohort students"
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
          <select aria-label="Filter by risk" value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)}>
            <option value="all">All risk levels</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
          </select>
        </FilterBar>

        <DataTable
          rows={filteredStudents}
          columns={columns}
          rowKey={(s) => s.student_id}
          ariaLabel="Faculty student performance table"
          selectedRowKey={selectedStudent?.student_id}
          onRowClick={(s) => setSelectedStudent(selectedStudent?.student_id === s.student_id ? null : s)}
          pageSize={15}
        />
      </SectionCard>

      {selectedStudent && (
        <SectionCard
          title={`Selected Student: ${selectedStudent.name}`}
          subtitle={`${selectedStudent.student_id} · ${selectedStudent.department} · Year ${selectedStudent.year}`}
          action={
            <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setSelectedStudent(null)}>
              Close
            </button>
          }
        >
          <div className="ds-grid-4">
            <MetricCard label="Current CGPA" value={selectedStudent.cgpa?.toFixed(2) ?? '—'} accent="var(--tempered)" />
            <MetricCard
              label="Attendance"
              value={selectedStudent.attendance_percentage != null ? `${Math.round(selectedStudent.attendance_percentage)}%` : '—'}
              accent="var(--amber)"
            />
            <MetricCard label="Active Backlogs" value={selectedStudent.backlogs} accent="var(--ember)" />
            <MetricCard label="Overall Risk" value={selectedStudent.overall_risk} accent="var(--patina)" />
          </div>
        </SectionCard>
      )}
    </div>
  )
}
