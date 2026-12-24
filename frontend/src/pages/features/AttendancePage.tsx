import { useEffect, useState, type FormEvent } from 'react'
import { CalendarCheck2, CheckCircle2, Clock3, ShieldCheck } from 'lucide-react'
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
  EmptyState,
  ErrorState,
  FormField,
  MetricCard,
  PageHeader,
  ProgressBar,
  SectionCard,
  SkeletonLoader,
} from '../../components/ui'
import { useAuth } from '../../context/useAuth'
import { getAttendance, updateAttendance } from '../../services/featureApi'
import type { AttendanceRecord } from '../../types/domain'

export function AttendancePage() {
  const { session } = useAuth()
  const [attendanceList, setAttendanceList] = useState<AttendanceRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')

  const [semester, setSemester] = useState('')
  const [percentage, setPercentage] = useState('')
  const [attended, setAttended] = useState('')
  const [conducted, setConducted] = useState('')

  useEffect(() => {
    async function load() {
      const sid = session?.studentId
      if (!sid) {
        setError('A linked student profile is required.')
        setIsLoading(false)
        return
      }
      setIsLoading(true)
      setError('')

      try {
        const data = await getAttendance(sid)
        setAttendanceList(data)
        if (data.length) {
          const latest = data[data.length - 1]
          setSemester(String(latest.semester))
          setPercentage(String(Math.round(latest.attendance_percentage)))
          setAttended(String(latest.classes_attended ?? ''))
          setConducted(String(latest.classes_conducted ?? ''))
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load attendance records.')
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
      const pct = Number(percentage)
      await updateAttendance(sid, {
        semester: Number(semester),
        attendance_percentage: pct,
        classes_attended: Number(attended),
        classes_conducted: Number(conducted),
      })
      const refreshed = await getAttendance(sid)
      setAttendanceList(refreshed)
      setSaveMessage('Attendance updated successfully.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update attendance.')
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
        <SkeletonLoader type="chart" />
      </div>
    )
  }

  const latest = attendanceList.length ? attendanceList[attendanceList.length - 1] : null
  const latestPct = latest ? Math.round(latest.attendance_percentage) : null
  const isLow = latestPct !== null && latestPct < 75

  const chartData = attendanceList.map((a) => ({
    label: `Sem ${a.semester}`,
    Percentage: Math.round(a.attendance_percentage),
    Attended: a.classes_attended ?? 0,
    Conducted: a.classes_conducted ?? 0,
  }))

  return (
    <div className="ds-stack">
      <PageHeader
        eyebrow="Attendance Tracker"
        title="Attendance & Class Participation"
        subtitle="Monitor semester attendance percentages and maintain the institutional eligibility threshold (≥75%)."
      />

      {error && !attendanceList.length ? <ErrorState message={error} /> : null}

      <section className="ds-grid-4" aria-label="Attendance metrics">
        <MetricCard
          label="Current Attendance"
          value={latestPct === null ? '—' : `${latestPct}`}
          unit={latestPct !== null ? '%' : undefined}
          delta={latestPct === null ? 'No attendance record' : isLow ? 'Below 75% threshold' : 'Eligible for exams'}
          deltaTone={latestPct === null ? 'flat' : isLow ? 'down' : 'up'}
          accent={isLow ? 'var(--ember)' : 'var(--patina)'}
          icon={<Clock3 size={16} />}
        />
        <MetricCard
          label="Classes Attended"
          value={latest?.classes_attended ?? '—'}
          delta="Total attended"
          accent="var(--tempered)"
          icon={<CheckCircle2 size={16} />}
        />
        <MetricCard
          label="Classes Conducted"
          value={latest?.classes_conducted ?? '—'}
          delta="Total held"
          accent="var(--amber)"
          icon={<CalendarCheck2 size={16} />}
        />
        <MetricCard
          label="Attendance Status"
          value={latestPct === null ? '—' : isLow ? 'At Risk' : 'Satisfactory'}
          delta={latestPct === null ? 'No current status' : isLow ? 'De-barment risk' : 'Clear standing'}
          deltaTone={isLow ? 'down' : 'up'}
          accent={isLow ? 'var(--ember)' : 'var(--patina)'}
          icon={<ShieldCheck size={16} />}
        />
      </section>

      <SectionCard title="Attendance Meter" subtitle="Real-time standing against the 75% institutional eligibility cutoff.">
        {latestPct === null ? (
          <EmptyState title="No attendance record" description="An attendance meter will appear when a semester record is available." />
        ) : (
          <>
            <ProgressBar
              value={latestPct}
              label="Overall Semester Attendance"
              color={isLow ? '#ef4444' : latestPct < 85 ? '#f59e0b' : '#10b981'}
            />
            <p className="fg-cap" style={{ marginTop: 10, marginBottom: 0 }}>
              {isLow
                ? 'Attendance is below the 75% threshold. Check with your faculty advisor about next steps.'
                : 'Attendance is currently above the 75% threshold.'}
            </p>
          </>
        )}
      </SectionCard>

      <section className="ds-grid-2">
        <ChartCard title="Attendance Percentage Trend" subtitle="Semester-over-semester participation percentage">
          {chartData.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 12 }} />
                <YAxis domain={[50, 100]} stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 12 }} />
                <Tooltip contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }} />
                <Line type="monotone" dataKey="Percentage" stroke="#5FA37F" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState title="No attendance history" description="Attendance history will appear here when available." />
          )}
        </ChartCard>

        <ChartCard title="Attended vs Conducted Classes" subtitle="Class volume breakdown per semester">
          {chartData.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 11 }} />
                <YAxis stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 12 }} />
                <Tooltip contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }} />
                <Legend />
                <Bar dataKey="Attended" fill="#5FA37F" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Conducted" fill="#5FA8C4" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState title="No class totals" description="Class totals will appear here when available." />
          )}
        </ChartCard>
      </section>

      {session?.role === 'faculty' || session?.role === 'admin' ? (
        <SectionCard title="Official Attendance Record Entry" subtitle="Faculty & Admin write access for semester attendance.">
          <form className="edit-form" onSubmit={onSave} style={{ display: 'grid', gap: 14 }}>
            <div className="ds-grid-4">
              <FormField label="Semester" htmlFor="att-sem">
                <input id="att-sem" type="number" min="1" max="8" value={semester} onChange={(e) => setSemester(e.target.value)} required />
              </FormField>
              <FormField label="Attendance %" htmlFor="att-pct">
                <input id="att-pct" type="number" min="0" max="100" value={percentage} onChange={(e) => setPercentage(e.target.value)} required />
              </FormField>
              <FormField label="Attended Classes" htmlFor="att-att">
                <input id="att-att" type="number" min="0" value={attended} onChange={(e) => setAttended(e.target.value)} required />
              </FormField>
              <FormField label="Conducted Classes" htmlFor="att-cond">
                <input id="att-cond" type="number" min="0" value={conducted} onChange={(e) => setConducted(e.target.value)} required />
              </FormField>
            </div>
            {error ? <div className="fg-error" role="alert">{error}</div> : null}
            {saveMessage ? <div className="fg-success" role="status">{saveMessage}</div> : null}
            <button className="ds-btn ds-btn-primary" type="submit" disabled={isSaving} style={{ width: 'fit-content' }}>
              {isSaving ? 'Updating...' : 'Save Official Attendance Record'}
            </button>
          </form>
        </SectionCard>
      ) : (
        <SectionCard title="Institutional Attendance Record">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="ds-empty-icon" style={{ marginBottom: 0 }}>
              <ShieldCheck size={18} />
            </div>
            <div>
              <strong style={{ display: 'block', color: 'var(--text)' }}>Biometric / ERP Attendance Record</strong>
              <p className="fg-cap" style={{ margin: '2px 0 0' }}>
                Attendance is synchronized directly from departmental biometric/ERP logs and faculty registers.
              </p>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  )
}
