import { useEffect, useMemo, useState } from 'react'
import { Award, BookmarkCheck, Code2, Download, Users } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ChartCard,
  EmptyState,
  ErrorState,
  FormField,
  MetricCard,
  PageHeader,
  SearchInput,
  SectionCard,
  SkeletonLoader,
  StatusBadge,
} from '../../components/ui'
import { getRecruiterDashboardData } from '../../services/dashboardApi'
import { getStudents } from '../../services/studentsApi'
import type { RecruiterCandidateRow, RecruiterDashboardData, Student } from '../../types/domain'

function probTone(prob: string) {
  const p = prob.toLowerCase()
  if (p === 'high') return 'success'
  if (p === 'medium') return 'warning'
  return 'danger'
}

function exportShortlistCsv(candidates: RecruiterCandidateRow[], shortlist: Set<string>) {
  const rows = shortlist.size > 0 ? candidates.filter((c) => shortlist.has(c.student_id)) : candidates
  const headers = ['Student ID', 'Name', 'Department', 'Year', 'CGPA', 'Employability', 'Coding Score', 'Projects', 'Certifications', 'GitHub Score', 'Placement Probability']
  const csv = [
    headers,
    ...rows.map((c) => [
      c.student_id,
      c.name,
      c.department,
      c.year,
      c.cgpa?.toFixed(2) ?? '',
      c.employability_score.toFixed(1),
      c.coding_score,
      c.projects,
      c.certifications,
      c.github_score,
      c.placement_probability,
    ]),
  ]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\n')

  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = shortlist.size > 0 ? 'forgr-recruiter-shortlist.csv' : 'forgr-recruiter-candidates.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function RecruiterDashboardPage() {
  const [allStudents, setAllStudents] = useState<Student[]>([])
  const [data, setData] = useState<RecruiterDashboardData | null>(null)
  const [branchFilter, setBranchFilter] = useState('all')
  const [minCgpa, setMinCgpa] = useState('')
  const [minEmployability, setMinEmployability] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCandidate, setSelectedCandidate] = useState<RecruiterCandidateRow | null>(null)
  const [shortlist, setShortlist] = useState<Set<string>>(new Set())
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      setError('')

      try {
        const [loadedStudents, dashboardData] = await Promise.all([
          getStudents(),
          getRecruiterDashboardData(),
        ])
        setAllStudents(loadedStudents)
        setData(dashboardData)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load recruiter dashboard.')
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
      const cgpaMatch = !minCgpa || (c.cgpa ?? 0) >= Number(minCgpa)
      const empMatch = !minEmployability || c.employability_score >= Number(minEmployability)
      const searchMatch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.student_id.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q)
      return branchMatch && cgpaMatch && empMatch && searchMatch
    })
  }, [branchFilter, data, minCgpa, minEmployability, searchQuery])

  const topSkillsChart = useMemo(() => {
    if (!data) return []
    return Object.entries(data.topSkills).map(([name, avg]) => ({ name, avg }))
  }, [data])

  const toggleShortlist = (studentId: string) => {
    setShortlist((prev) => {
      const next = new Set(prev)
      if (next.has(studentId)) {
        next.delete(studentId)
      } else {
        next.add(studentId)
      }
      return next
    })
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
        <SkeletonLoader type="card" />
      </div>
    )
  }

  if (error || !data) {
    return <ErrorState title="Unable to load recruiter dashboard" message={error || 'Unknown dashboard error.'} />
  }

  return (
    <div className="ds-stack">
      <PageHeader
        eyebrow="Recruiter Talent Workspace"
        title="Verified Candidate Browser"
        subtitle="Evaluate verified technical skills, GitHub proof, and academic standing to build your hiring shortlist."
        actions={
          <button
            type="button"
            className="ds-btn ds-btn-secondary"
            onClick={() => exportShortlistCsv(filteredCandidates, shortlist)}
            disabled={filteredCandidates.length === 0}
          >
            <Download size={15} />
            {shortlist.size > 0 ? `Export shortlist (${shortlist.size})` : 'Export candidates CSV'}
          </button>
        }
      />

      <section className="ds-grid-4" aria-label="Talent pool metrics">
        <MetricCard
          label="Total Candidates"
          value={data.totalCandidates.toLocaleString()}
          delta="Available talent pool"
          accent="var(--tempered)"
          icon={<Users size={16} />}
        />
        <MetricCard
          label="Average CGPA"
          value={data.avgCgpa.toFixed(2)}
          unit="/10"
          delta="Academic baseline"
          accent="var(--patina)"
          icon={<Award size={16} />}
        />
        <MetricCard
          label="Avg Employability"
          value={data.avgEmployability.toFixed(1)}
          unit="/100"
          delta="Readiness index"
          accent="var(--amber)"
          icon={<Code2 size={16} />}
        />
        <MetricCard
          label="Shortlisted"
          value={shortlist.size}
          delta="Selected for review"
          deltaTone={shortlist.size > 0 ? 'up' : 'flat'}
          accent="var(--ember)"
          icon={<BookmarkCheck size={16} />}
        />
      </section>

      <section className="ds-grid-2">
        <ChartCard title="Top Skills (Cohort Averages)" subtitle="Mean verified technical proficiency across the talent pool">
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={topSkillsChart} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="name" stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 10 }} />
              <YAxis domain={[0, 100]} stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 11 }} />
              <Tooltip
                contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }}
              />
              <Bar dataKey="avg" fill="#5FA8C4" radius={[5, 5, 0, 0]} name="Avg Score" />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <SectionCard title="Talent Filters" subtitle="Narrow candidates by department, CGPA floor, or readiness score.">
          <div style={{ display: 'grid', gap: 14 }}>
            <FormField label="Search" htmlFor="recruiter-search">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Name, student ID, or branch..."
                ariaLabel="Search candidates"
              />
            </FormField>
            <div className="ds-grid-3">
              <FormField label="Branch" htmlFor="recruiter-branch">
                <select id="recruiter-branch" value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
                  {branches.map((b) => (
                    <option key={b} value={b}>{b === 'all' ? 'All branches' : b}</option>
                  ))}
                </select>
              </FormField>
              <FormField label="Min CGPA" htmlFor="recruiter-cgpa">
                <input
                  id="recruiter-cgpa"
                  type="number"
                  min="0"
                  max="10"
                  step="0.1"
                  placeholder="e.g. 7.0"
                  value={minCgpa}
                  onChange={(e) => setMinCgpa(e.target.value)}
                />
              </FormField>
              <FormField label="Min Employability" htmlFor="recruiter-emp">
                <input
                  id="recruiter-emp"
                  type="number"
                  min="0"
                  max="100"
                  placeholder="e.g. 50"
                  value={minEmployability}
                  onChange={(e) => setMinEmployability(e.target.value)}
                />
              </FormField>
            </div>
            <p className="fg-cap" style={{ margin: 0 }}>
              {filteredCandidates.length.toLocaleString()} candidates match your criteria
            </p>
          </div>
        </SectionCard>
      </section>

      <SectionCard
        title={`Candidates (${filteredCandidates.length})`}
        subtitle="Click a candidate card to inspect their verified skill breakdown and portfolio."
      >
        {!filteredCandidates.length ? (
          <EmptyState
            title="No matching candidates"
            description="Adjust your CGPA, employability, or branch filters to view more candidates."
          />
        ) : (
          <div className="candidate-grid">
            {filteredCandidates.slice(0, 30).map((c) => {
              const isShortlisted = shortlist.has(c.student_id)
              const isSelected = selectedCandidate?.student_id === c.student_id
              return (
                <article
                  key={c.student_id}
                  className={`candidate-card card ${isShortlisted ? 'shortlisted' : ''}`}
                  style={isSelected ? { borderColor: 'var(--accent)' } : undefined}
                  onClick={() => setSelectedCandidate(isSelected ? null : c)}
                >
                  <div className="candidate-header">
                    <div>
                      <h4 className="candidate-name">{c.name}</h4>
                      <p className="subtle" style={{ margin: 0, fontSize: '0.82rem' }}>
                        {c.department} · Year {c.year}
                      </p>
                    </div>
                    <button
                      className={`ds-btn ds-btn-sm ${isShortlisted ? 'ds-btn-primary' : 'ds-btn-secondary'}`}
                      onClick={(e) => { e.stopPropagation(); toggleShortlist(c.student_id) }}
                      type="button"
                    >
                      {isShortlisted ? '★ Shortlisted' : '☆ Shortlist'}
                    </button>
                  </div>

                  <div className="candidate-stats ds-tabular">
                    <div className="candidate-stat">
                      <span className="stat-title">CGPA</span>
                      <span className="stat-value-sm">{c.cgpa?.toFixed(2) ?? '—'}</span>
                    </div>
                    <div className="candidate-stat">
                      <span className="stat-title">Employability</span>
                      <span className="stat-value-sm">{c.employability_score.toFixed(1)}</span>
                    </div>
                    <div className="candidate-stat">
                      <span className="stat-title">Coding</span>
                      <span className="stat-value-sm">{c.coding_score}</span>
                    </div>
                    <div className="candidate-stat">
                      <span className="stat-title">Projects</span>
                      <span className="stat-value-sm">{c.projects}</span>
                    </div>
                  </div>

                  <div className="candidate-footer">
                    <StatusBadge tone="neutral">{c.certifications} certs</StatusBadge>
                    <StatusBadge tone="info">GitHub: {c.github_score}</StatusBadge>
                    <StatusBadge tone={probTone(c.placement_probability)}>{c.placement_probability}</StatusBadge>
                  </div>
                </article>
              )
            })}
          </div>
        )}
        {filteredCandidates.length > 30 && (
          <p className="fg-cap" style={{ textAlign: 'center', marginTop: 12 }}>
            Showing 30 of {filteredCandidates.length} candidates
          </p>
        )}
      </SectionCard>

      {selectedCandidate && (
        <SectionCard
          title={`Candidate Profile: ${selectedCandidate.name}`}
          subtitle={`${selectedCandidate.student_id} · ${selectedCandidate.department} · Year ${selectedCandidate.year}`}
          action={
            <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={() => setSelectedCandidate(null)}>
              Close
            </button>
          }
        >
          <div className="detail-panel" style={{ display: 'grid', gap: 18 }}>
            <div className="ds-grid-4">
              <MetricCard label="CGPA" value={selectedCandidate.cgpa?.toFixed(2) ?? '—'} accent="var(--tempered)" />
              <MetricCard label="Employability" value={selectedCandidate.employability_score.toFixed(1)} unit="/100" accent="var(--patina)" />
              <MetricCard label="Coding Score" value={selectedCandidate.coding_score} accent="var(--amber)" />
              <MetricCard label="GitHub Score" value={selectedCandidate.github_score} accent="var(--ember)" />
            </div>

            <div className="ds-grid-2">
              <div>
                <h4 style={{ margin: '0 0 10px' }}>Verified Skill Profile</h4>
                {Object.keys(selectedCandidate.skills).length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={Object.entries(selectedCandidate.skills).map(([name, score]) => ({ name, score }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="name" stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 10 }} />
                      <YAxis domain={[0, 100]} stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }}
                      />
                      <Bar dataKey="score" fill="#5FA37F" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyState title="No skill breakdown" description="No skill data available for this candidate." />
                )}
              </div>

              <div>
                <h4 style={{ margin: '0 0 10px' }}>Verified Portfolio & Credentials</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                  <StatusBadge tone="success">{selectedCandidate.projects} Verified Projects</StatusBadge>
                  <StatusBadge tone="success">{selectedCandidate.certifications} Proof Certs</StatusBadge>
                  <StatusBadge tone="info">GitHub Score: {selectedCandidate.github_score}</StatusBadge>
                  <StatusBadge tone={probTone(selectedCandidate.placement_probability)}>
                    Placement: {selectedCandidate.placement_probability}
                  </StatusBadge>
                </div>
                <p className="fg-cap">
                  Department: {selectedCandidate.department} · Cohort Year {selectedCandidate.year}
                </p>
              </div>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  )
}
