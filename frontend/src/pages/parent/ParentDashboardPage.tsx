import { useEffect, useState } from 'react'
import { Download, Lock } from 'lucide-react'
import { useAuth } from '../../context/useAuth'
import { getParentDashboardData } from '../../services/dashboardApi'
import { getStudentReportCard } from '../../services/profileApi'
import { ErrorState, PageHeader, SkeletonLoader, StatusBadge, riskToTone } from '../../components/ui'
import type { ParentDashboardData, StudentProfile } from '../../types/domain'
import { generateReportCardPdf } from '../../utils/pdfGenerator'

export function ParentDashboardPage() {
  const { session } = useAuth()
  const [data, setData] = useState<ParentDashboardData | null>(null)
  const [profile, setProfile] = useState<StudentProfile | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function load() {
      setIsLoading(true)
      setError('')
      if (!session?.studentId) {
        setError('Unable to determine linked student.')
        setIsLoading(false)
        return
      }
      try {
        const [response, reportCard] = await Promise.all([
          getParentDashboardData(session.studentId),
          getStudentReportCard(session.studentId),
        ])
        setData(response)
        setProfile(reportCard)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load parent dashboard.')
      } finally {
        setIsLoading(false)
      }
    }
    void load()
  }, [session?.studentId])

  if (isLoading) {
    return (
      <div className="ds-stack">
        <SkeletonLoader type="card" />
        <div className="ds-grid-2">
          <SkeletonLoader type="card" />
          <SkeletonLoader type="card" />
        </div>
      </div>
    )
  }

  if (error || !data) {
    return <ErrorState title="Unable to load parent portal" message={error || 'Unknown dashboard error.'} />
  }

  const empScore = profile?.skills.length
    ? Math.round(profile.skills.reduce((total, skill) => total + skill.score, 0) / profile.skills.length)
    : null
  const attendanceIsLow = data.attendancePercent < 80

  const handleDownloadPdf = () => {
    generateReportCardPdf(data, profile)
  }

  return (
    <div className="ds-stack fg-panel-enter">
      <PageHeader
        eyebrow="Parent Portal · Read-Only"
        title={`${data.childName} — ${data.branch} Year ${data.year}`}
        subtitle="Track your ward's attendance, semester CGPA progression, and verified skill readiness."
        actions={
          <>
            <StatusBadge tone="neutral">
              <Lock size={12} /> Read-only report
            </StatusBadge>
            <button type="button" onClick={handleDownloadPdf} className="ds-btn ds-btn-primary">
              <Download size={15} />
              Download Report Card (PDF)
            </button>
          </>
        }
      />

      {attendanceIsLow && (
        <div className="fg-alert-banner" role="alert">
          <div className="fg-ic">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
              <path d="M12 3 2 20h20L12 3Z" /><path d="M12 9v5" />
              <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <div>
            <div className="fg-t">Attendance is trending below the safe threshold</div>
            <div className="fg-d">
              {data.childName}'s attendance is currently {Math.round(data.attendancePercent)}%. Checking in early helps avoid exam eligibility issues.
            </div>
          </div>
        </div>
      )}

      <div className="ds-grid-2">
        <div className="fg-card">
          <h3>Employability score</h3>
          <div className="fg-cap">Generated from {data.childName}'s academic, skill and activity record.</div>
          <div className="fg-gauge-wrap">
            <div className="fg-gauge" style={{ '--pct': empScore ?? 0 } as React.CSSProperties}>
              <div className="fg-gauge-inner">
                <div className="fg-n ds-tabular">{empScore ?? '—'}</div>
                <div className="fg-n2">/ 100</div>
              </div>
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-subtle)', lineHeight: 1.6 }}>
              {empScore === null
                ? 'An employability score will appear when skill records are available.'
                : `Current score based on ${data.childName}'s recorded skills.`}
              {profile && profile.skills.length > 0 && (
                <>
                  {' '}Strongest area: <strong style={{ color: 'var(--text)' }}>
                    {[...profile.skills].sort((a, b) => b.score - a.score)[0]?.name}
                  </strong>.
                  {profile.skills.length > 1 && (
                    <>
                      {' '}Growth area: <strong style={{ color: 'var(--text)' }}>
                        {[...profile.skills].sort((a, b) => a.score - b.score)[0]?.name}
                      </strong>.
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="fg-card">
          <h3>Academic standing</h3>
          <div className="fg-cap">CGPA trend across semesters.</div>
          <div className="fg-spark-wrap">
            <div>
              <div className="fg-spark-num ds-tabular">
                {data.currentCgpa.toFixed(1)}
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>/10</span>
              </div>
              <div className="fg-delta up" style={{ marginTop: 4 }}>cumulative CGPA</div>
            </div>
            <svg width="180" height="54" viewBox="0 0 180 54" style={{ marginLeft: 'auto' }} aria-label="CGPA trend sparkline">
              <polyline
                points={data.academicsTrend.map((a, i) => `${i * (180 / Math.max(data.academicsTrend.length - 1, 1))},${54 - (a.cgpa / 10) * 54}`).join(' ')}
                fill="none"
                stroke="#5FA37F"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div style={{ marginTop: 16 }}>
            <div className="fg-skill-row">
              <span className="fg-lbl">Attendance</span>
              <div className="fg-skill-bar">
                <div className={`fg-skill-fill ${data.attendancePercent >= 75 ? 'strong' : 'gap'}`} style={{ width: `${data.attendancePercent}%` }} />
              </div>
              <span className={`fg-tag ${data.attendancePercent >= 75 ? 'strong' : 'gap'}`}>{Math.round(data.attendancePercent)}%</span>
            </div>
            <div className="fg-skill-row">
              <span className="fg-lbl">Backlogs</span>
              <div className="fg-skill-bar">
                {profile && <div className="fg-skill-fill strong" style={{ width: `${Math.max(0, 100 - profile.backlogs * 25)}%` }} />}
              </div>
              <span className={`fg-tag ${profile ? 'strong' : ''}`}>{profile?.backlogs ?? '—'}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="fg-card">
        <h3>Placement & Risk Summary</h3>
        <div className="fg-cap">Key advisories and standing for {data.childName}.</div>
        <div className="fg-chip-row" style={{ alignItems: 'center' }}>
          <StatusBadge tone={riskToTone(data.riskLevel)} dot>Risk level: {data.riskLevel}</StatusBadge>
          {data.recommendations.slice(0, 3).map((r, i) => (
            <span className="fg-chip" key={i}>{r}</span>
          ))}
        </div>
      </div>

      {profile && (
        <div className="fg-card">
          <div className="ds-card-header">
            <div>
              <h3 className="ds-card-title">Full report card</h3>
              <p className="ds-card-subtitle">Complete academic and skill profile for {data.childName}.</p>
            </div>
            <button type="button" onClick={handleDownloadPdf} className="ds-btn ds-btn-secondary ds-btn-sm">
              <Download size={14} /> Export PDF
            </button>
          </div>

          <div className="ds-grid-2" style={{ marginBottom: 16 }}>
            <div>
              <div className="fg-cap" style={{ marginBottom: 8, fontWeight: 600, color: 'var(--text)' }}>Marks</div>
              <table className="fg-table">
                <tbody>
                  {Object.entries(profile.marks).map(([subject, score]) => (
                    <tr key={subject}><td>{subject}</td><td className="ds-tabular">{score}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <div className="fg-cap" style={{ marginBottom: 8, fontWeight: 600, color: 'var(--text)' }}>Skills</div>
              {profile.skills.map((s) => (
                <div className="fg-skill-row" key={s.name}>
                  <span className="fg-lbl">{s.name}</span>
                  <div className="fg-skill-bar">
                    <div className={`fg-skill-fill ${s.score >= 60 ? 'strong' : 'gap'}`} style={{ width: `${s.score}%` }} />
                  </div>
                  <span className={`fg-tag ${s.score >= 60 ? 'strong' : 'gap'}`}>{s.score}</span>
                </div>
              ))}
            </div>
          </div>

          {profile.reportSummary && (
            <div className="fg-report"><strong>Summary: </strong>{profile.reportSummary}</div>
          )}

          {data.announcements.length > 0 && (
            <div style={{ marginTop: 16 }}>
              <div className="fg-cap" style={{ marginBottom: 8, fontWeight: 600, color: 'var(--text)' }}>Announcements</div>
              <div className="fg-chip-row">
                {data.announcements.map((a, i) => <span className="fg-chip" key={i}>{a}</span>)}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
