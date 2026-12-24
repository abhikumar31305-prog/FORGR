import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { getAdminDashboardData } from '../../services/dashboardApi'
import { getStudents } from '../../services/studentsApi'
import { getStudentProfile, updateStudentProfile } from '../../services/profileApi'
import { useAuth } from '../../context/useAuth'
import { ChartCard, EmptyState, ErrorState, SkeletonLoader, StatusBadge, riskToTone } from '../../components/ui'
import type { AdminDashboardData, Student, StudentProfile, StudentTableRow } from '../../types/domain'

function marksToText(marks: StudentProfile['marks']) {
  return Object.entries(marks).map(([s, v]) => `${s}: ${v}`).join('\n')
}
function textToMarks(value: string) {
  return value.split('\n').map((i) => i.trim()).filter(Boolean).reduce<Record<string, number>>((a, i) => {
    const [s, v] = i.split(':')
    if (s?.trim()) a[s.trim()] = Number(v?.trim()) || 0
    return a
  }, {})
}
function getInitials(name: string) {
  return name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
}
function riskBadgeClass(risk: string) {
  const r = risk.toLowerCase()
  if (r === 'high') return 'risk-high'
  if (r === 'medium') return 'risk-med'
  return 'ok'
}

function downloadStudentRows(rows: StudentTableRow[]) {
  const headers = ['Student ID', 'Name', 'Department', 'Year', 'Risk', 'Attendance', 'Employability']
  const values = rows.map((row) => [
    row.student_id,
    row.name,
    row.department,
    row.year,
    row.overall_risk,
    row.attendance_percentage ?? '',
    row.employability_score ?? '',
  ])
  const csv = [headers, ...values]
    .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(','))
    .join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'forgr-institution-report.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function AdminDashboardPage() {
  const { session } = useAuth()
  const [students, setStudents] = useState<Student[]>([])
  const [data, setData] = useState<AdminDashboardData | null>(null)
  const [branchFilter, setBranchFilter] = useState('all')
  const [yearFilter, setYearFilter] = useState('all')
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [profile, setProfile] = useState<StudentProfile | null>(null)
  const [attendanceText, setAttendanceText] = useState('')
  const [marksText, setMarksText] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [profileLoading, setProfileLoading] = useState(false)
  const [error, setError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')
  const [directoryPage, setDirectoryPage] = useState(1)
  const directoryPageSize = 12
  useEffect(() => {
    async function load() {
      setIsLoading(true); setError(''); setSaveMessage('')
      try {
        const [loaded, dashboard] = await Promise.all([getStudents(), getAdminDashboardData()])
        setStudents(loaded); setData(dashboard)
        setSelectedStudentId((c) => c || loaded[0]?.student_id || '')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load.')
      } finally { setIsLoading(false) }
    }
    void load()
  }, [])

  const [searchQuery, setSearchQuery] = useState('')

  const branches = useMemo(() => ['all', ...new Set(students.map((s) => s.department))], [students])

  const filteredRows = useMemo(() => {
    if (!data) return []
    return data.studentRows.filter((r) => {
      const b = branchFilter === 'all' || r.department === branchFilter
      const y = yearFilter === 'all' || String(r.year) === yearFilter
      const q = !searchQuery.trim() || r.name.toLowerCase().includes(searchQuery.toLowerCase()) || r.student_id.toLowerCase().includes(searchQuery.toLowerCase()) || r.department.toLowerCase().includes(searchQuery.toLowerCase())
      return b && y && q
    })
  }, [branchFilter, data, searchQuery, yearFilter])

  const effectiveSelectedStudentId = filteredRows.some((row) => row.student_id === selectedStudentId)
    ? selectedStudentId
    : filteredRows[0]?.student_id ?? ''

  useEffect(() => {
    let isCurrentRequest = true

    async function loadProfile() {
      if (!effectiveSelectedStudentId) {
        setProfile(null)
        setAttendanceText('')
        setMarksText('')
        setProfileLoading(false)
        return
      }
      setProfile(null)
      setProfileLoading(true)
      setError('')
      try {
        const nextProfile = await getStudentProfile(effectiveSelectedStudentId)
        if (isCurrentRequest) {
          setProfile(nextProfile)
          setAttendanceText(String(nextProfile.attendancePercent))
          setMarksText(marksToText(nextProfile.marks))
        }
      } catch (err) {
        if (isCurrentRequest) {
          setError(err instanceof Error ? err.message : 'Failed to load profile.')
        }
      } finally {
        if (isCurrentRequest) setProfileLoading(false)
      }
    }
    void loadProfile()

    return () => {
      isCurrentRequest = false
    }
  }, [effectiveSelectedStudentId])

  const selectedStudent = useMemo(() => students.find((s) => s.student_id === effectiveSelectedStudentId) ?? null, [effectiveSelectedStudentId, students])

  const onSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!effectiveSelectedStudentId) { setError('Select a student.'); return }
    setIsSaving(true); setError(''); setSaveMessage('')
    try {
      const u = await updateStudentProfile(effectiveSelectedStudentId, { attendancePercent: Number(attendanceText) || 0, marks: textToMarks(marksText) })
      setProfile(u); setAttendanceText(String(u.attendancePercent)); setMarksText(marksToText(u.marks))
      setSaveMessage('Student profile updated successfully.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update.')
    } finally { setIsSaving(false) }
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
        <SkeletonLoader type="table" rows={6} />
      </div>
    )
  }
  if (error && !data) return <ErrorState title="Unable to load admin dashboard" message={error} />
  if (!data) return <ErrorState title="Dashboard unavailable" message="Unknown dashboard error." />

  const placementRate = data.totalStudents > 0
    ? Math.round((data.placementReadyStudents / data.totalStudents) * 100)
    : null
  const firstName = session?.name.trim().split(/\s+/)[0]
  const timeOfDay = new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'
  const today = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(new Date())
  const riskRows = filteredRows.filter((row) => row.overall_risk !== 'Low').slice(0, 8)
  const totalDirectoryPages = Math.max(1, Math.ceil(filteredRows.length / directoryPageSize))
  const safeDirectoryPage = Math.min(directoryPage, totalDirectoryPages)
  const pagedDirectoryRows = filteredRows.slice(
    (safeDirectoryPage - 1) * directoryPageSize,
    safeDirectoryPage * directoryPageSize,
  )

  const departmentCounts = Object.entries(
    data.studentRows.reduce<Record<string, number>>((acc, row) => {
      acc[row.department] = (acc[row.department] || 0) + 1
      return acc
    }, {}),
  )
    .map(([department, count]) => ({ department, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)

  const riskColorMap: Record<string, string> = {
    Low: '#10b981',
    Medium: '#f59e0b',
    High: '#ef4444',
  }

  return (
    <div className="fg-panel-enter admin-dashboard">
      <section className="institution-welcome admin-welcome">
        <div className="admin-welcome-copy">
          <p className="institution-welcome-eyebrow">INSTITUTION WORKSPACE</p>
          <h2>Good {timeOfDay}{firstName ? `, ${firstName}` : ''}.</h2>
          <p>Your student outcomes and intervention priorities, in one place.</p>
          <time className="admin-date" dateTime={new Date().toISOString().slice(0, 10)}>{today}</time>
        </div>
        <div className="institution-welcome-actions">
          <button type="button" className="institution-action-secondary" onClick={() => downloadStudentRows(data.studentRows)}>Export report</button>
          <Link to="/admin/audit-logs" className="institution-action-secondary">Audit logs</Link>
          <Link to="/admin/bulk-import" className="institution-action-primary">Import students</Link>
        </div>
      </section>
      <div className="fg-row fg-grid fg-g4 admin-stat-grid" role="group" aria-label="Institution metrics">
        <div className="fg-stat-card" style={{ '--accent': 'var(--tempered)' } as React.CSSProperties}>
          <div className="fg-lbl">Students tracked</div>
          <div className="fg-val">{data.totalStudents.toLocaleString()}</div>
          <div className="fg-delta flat">Across all departments</div>
        </div>
        <div className="fg-stat-card" style={{ '--accent': 'var(--patina)' } as React.CSSProperties}>
          <div className="fg-lbl">Avg. employability</div>
          <div className="fg-val">{data.avgEmployability == null ? '—' : <>{Math.round(data.avgEmployability)}<span className="fg-u">/100</span></>}</div>
          <div className="fg-delta flat">Institution-wide average</div>
        </div>
        <div className="fg-stat-card" style={{ '--accent': 'var(--ember)' } as React.CSSProperties}>
          <div className="fg-lbl">High-risk students</div>
          <div className="fg-val">{data.highRiskStudents.toLocaleString()}</div>
          <div className="fg-delta down">{data.lowAttendanceStudents.toLocaleString()} with low attendance</div>
        </div>
        <div className="fg-stat-card" style={{ '--accent': 'var(--amber)' } as React.CSSProperties}>
          <div className="fg-lbl">Placement ready</div>
          <div className="fg-val">{placementRate == null ? '—' : <>{placementRate}<span className="fg-u">%</span></>}</div>
          <div className="fg-delta flat">{data.placementReadyStudents.toLocaleString()} of {data.totalStudents.toLocaleString()} students</div>
        </div>
      </div>

      {(data.riskDistribution.length > 0 || departmentCounts.length > 0) && (
        <div className="fg-row ds-grid-2">
          <ChartCard title="Risk distribution" subtitle="Student risk tiers across the institution">
            {data.riskDistribution.length === 0 ? (
              <EmptyState title="No risk distribution data" description="Risk analytics will appear once student records are scored." />
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.riskDistribution} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="level" stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 12 }} />
                  <YAxis stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 12 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }}
                  />
                  <Bar dataKey="students" name="Students" radius={[6, 6, 0, 0]}>
                    {data.riskDistribution.map((entry) => (
                      <Cell key={entry.level} fill={riskColorMap[entry.level] ?? '#5FA8C4'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>

          <ChartCard title="Department cohorts" subtitle="Student headcount by department">
            {departmentCounts.length === 0 ? (
              <EmptyState title="No department data" description="Department counts appear once students are enrolled." />
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={departmentCounts} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="department" stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 11 }} />
                  <YAxis stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 12 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }}
                  />
                  <Bar dataKey="count" name="Students" fill="#5FA8C4" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </div>
      )}

      <section className="fg-row fg-card admin-card" aria-labelledby="risk-queue-title">
        <div className="admin-section-header">
          <div>
            <h2 id="risk-queue-title">Risk queue</h2>
            <p className="fg-cap">Students who may benefit from timely support.</p>
          </div>
          <span className="admin-count">{data.highRiskStudents.toLocaleString()} high risk</span>
        </div>

        {data.alerts.length > 0 && (
          <div className="fg-alert-banner" style={{ marginBottom: 16 }}>
            <div className="fg-ic">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                <path d="M12 3 2 20h20L12 3Z" /><path d="M12 9v5" />
                <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <div>
              <div className="fg-t">{data.alerts[0]}</div>
              {data.alerts.slice(1, 3).map((a, i) => <div className="fg-d" key={i}>{a}</div>)}
            </div>
          </div>
        )}

        <div className="admin-table-wrap">
          <table className="fg-table" aria-label="Students requiring attention">
            <thead>
              <tr><th>Student</th><th>Risk</th><th>Attendance</th><th>Employability</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {riskRows.map((row) => (
                <tr key={row.student_id} className={row.student_id === effectiveSelectedStudentId ? 'selected-row' : undefined}>
                  <td>
                    <div className="fg-name-cell">
                      <div className="fg-init" aria-hidden="true">{getInitials(row.name)}</div>
                      <div><strong>{row.name}</strong><span>{row.department} · Year {row.year}</span></div>
                    </div>
                  </td>
                  <td><span className={`fg-badge ${riskBadgeClass(row.overall_risk)}`}>{row.overall_risk}</span></td>
                  <td>{row.attendance_percentage != null ? `${Math.round(row.attendance_percentage)}%` : '—'}</td>
                  <td>{row.employability_score != null ? `${Math.round(row.employability_score)}/100` : '—'}</td>
                  <td><button className="fg-mini-btn" type="button" onClick={() => setSelectedStudentId(row.student_id)} aria-label={`Review ${row.name}`}>Review</button></td>
                </tr>
              ))}
              {riskRows.length === 0 && (
                <tr><td colSpan={5} className="admin-table-empty">
                  {filteredRows.length === 0 ? 'No students match these filters.' : 'No at-risk students in this view.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="fg-row fg-card admin-card" aria-labelledby="student-directory-title">
          <div className="admin-section-header admin-directory-header">
            <div>
              <h2 id="student-directory-title">Student directory</h2>
              <p className="fg-cap">{filteredRows.length.toLocaleString()} students in the current view</p>
            </div>
            <label className="admin-search-field">
              <span className="sr-only">Search students</span>
              <input
              type="text"
              placeholder="Search name, ID, department"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setDirectoryPage(1) }}
              />
            </label>
          </div>
          <div className="admin-filter-groups">
            <div className="admin-filter-group" role="group" aria-label="Filter by department">
              <span className="admin-filter-label">Department</span>
              <div className="fg-filter-row">
                {branches.map((branch) => (
                  <button type="button" key={branch} aria-pressed={branchFilter === branch} className={`fg-filter-chip ${branchFilter === branch ? 'active' : ''}`} onClick={() => { setBranchFilter(branch); setDirectoryPage(1) }}>
                    {branch === 'all' ? 'All' : branch}
                  </button>
                ))}
              </div>
            </div>
            <div className="admin-filter-group" role="group" aria-label="Filter by cohort year">
              <span className="admin-filter-label">Cohort year</span>
              <div className="fg-filter-row">
                {['all', '1', '2', '3', '4'].map((year) => (
                  <button type="button" key={year} aria-pressed={yearFilter === year} className={`fg-filter-chip ${yearFilter === year ? 'active' : ''}`} onClick={() => { setYearFilter(year); setDirectoryPage(1) }}>
                    {year === 'all' ? 'All' : `Year ${year}`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="admin-table-wrap">
            <table className="fg-table" aria-label="Student directory">
              <thead><tr><th>#</th><th>Student</th><th>Department</th><th>Year</th><th>CGPA</th><th>Risk</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {pagedDirectoryRows.map((row, index) => (
                  <tr key={row.student_id} className={row.student_id === effectiveSelectedStudentId ? 'selected-row' : undefined}>
                    <td>{(safeDirectoryPage - 1) * directoryPageSize + index + 1}</td>
                    <td><strong>{row.name}</strong><span className="admin-student-id">{row.student_id}</span></td>
                    <td>{row.department}</td>
                    <td>{row.year}</td>
                    <td>{row.cgpa?.toFixed(2) ?? '—'}</td>
                    <td><StatusBadge tone={riskToTone(row.overall_risk)} dot>{row.overall_risk}</StatusBadge></td>
                    <td><button className="fg-mini-btn" type="button" onClick={() => setSelectedStudentId(row.student_id)} aria-label={`Edit ${row.name}`}>Edit</button></td>
                  </tr>
                ))}
                {filteredRows.length === 0 && (
                  <tr><td colSpan={7} className="admin-table-empty">No students match your search and filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {totalDirectoryPages > 1 && (
            <div className="ds-table-pagination" style={{ marginTop: 12, borderRadius: 9, border: '1px solid var(--border)' }}>
              <span className="ds-pagination-info">
                Showing {(safeDirectoryPage - 1) * directoryPageSize + 1}–{Math.min(safeDirectoryPage * directoryPageSize, filteredRows.length)} of {filteredRows.length.toLocaleString()}
              </span>
              <div className="ds-pagination-controls">
                <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => setDirectoryPage((p) => Math.max(1, p - 1))} disabled={safeDirectoryPage <= 1}>Prev</button>
                <span className="ds-pagination-page">Page {safeDirectoryPage} of {totalDirectoryPages}</span>
                <button type="button" className="ds-btn ds-btn-secondary ds-btn-sm" onClick={() => setDirectoryPage((p) => Math.min(totalDirectoryPages, p + 1))} disabled={safeDirectoryPage >= totalDirectoryPages}>Next</button>
              </div>
            </div>
          )}
      </section>

      <section className="fg-card admin-card admin-editor-card" aria-labelledby="student-editor-title">
        <div className="admin-section-header">
          <div>
            <h2 id="student-editor-title">Student profile</h2>
            <p className="fg-cap">Update attendance and academic marks for the selected student.</p>
          </div>
        </div>
        {!selectedStudent ? (
          <div className="fg-empty">Select a student from the directory to review their profile.</div>
        ) : profileLoading ? (
          <div className="fg-loading">Loading student profile...</div>
        ) : (
          <form onSubmit={onSave} style={{ display: 'grid', gap: 16 }}>
            <div className="admin-selected-student">
              <span className="fg-init" aria-hidden="true">{getInitials(selectedStudent.name)}</span>
              <span><strong>{selectedStudent.name}</strong><small>{selectedStudent.student_id} · {selectedStudent.department} · Year {selectedStudent.year}</small></span>
            </div>
            <div className="fg-form-grid narrow">
              <div className="fg-field">
                <label htmlFor="student-attendance">Attendance %</label>
                <input id="student-attendance" type="number" min="0" max="100" value={attendanceText} onChange={(e) => setAttendanceText(e.target.value)} />
              </div>
              <div className="fg-field wide">
                <label htmlFor="student-marks">Marks by subject</label>
                <textarea id="student-marks" rows={5} value={marksText} onChange={(e) => setMarksText(e.target.value)} placeholder={'Mathematics: 78\nDSA: 84'} />
              </div>
            </div>
            {profile && <div className="fg-report"><strong>Report: </strong>{profile.reportSummary}</div>}
            {error && data && <div className="fg-error" role="alert">{error}</div>}
            {saveMessage && <div className="fg-success" role="status">{saveMessage}</div>}
            <button className="fg-btn-primary" type="submit" disabled={isSaving}>{isSaving ? 'Saving...' : 'Save student profile'}</button>
          </form>
        )}
      </section>

    </div>
  )
}
