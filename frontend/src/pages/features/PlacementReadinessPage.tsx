import { useEffect, useState, type FormEvent } from 'react'
import { BriefcaseBusiness, CheckCircle2, FileCheck2, Target, TrendingUp } from 'lucide-react'
import {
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
import { getPlacement, updatePlacement } from '../../services/featureApi'
import type { PlacementRecord } from '../../types/domain'

export function PlacementReadinessPage() {
  const { session } = useAuth()
  const [placement, setPlacement] = useState<PlacementRecord | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')

  const [aptitude, setAptitude] = useState('')
  const [resume, setResume] = useState('')
  const [comm, setComm] = useState('')
  const [interview, setInterview] = useState('')
  const [employability, setEmployability] = useState('')
  const [probability, setProbability] = useState('')
  const [placed, setPlaced] = useState<boolean | ''>('')
  const [packageLpa, setPackageLpa] = useState('')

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
        const data = await getPlacement(sid)
        setPlacement(data)
        if (data) {
          setAptitude(String(data.aptitude_score))
          setResume(String(data.resume_score))
          setComm(String(data.communication_score))
          setInterview(String(data.interview_readiness))
          setEmployability(String(data.employability_score))
          setProbability(data.placement_probability)
          setPlaced(data.placed)
          setPackageLpa(String(data.package_lpa))
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load placement data.')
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
    if (probability === '' || placed === '') {
      setError('Select a placement probability and status before saving.')
      return
    }
    setIsSaving(true)
    setError('')
    setSaveMessage('')

    try {
      await updatePlacement(sid, {
        aptitude_score: Number(aptitude),
        resume_score: Number(resume),
        communication_score: Number(comm),
        interview_readiness: Number(interview),
        employability_score: Number(employability),
        placement_probability: probability,
        placed,
        package_lpa: Number(packageLpa),
      })
      const refreshed = await getPlacement(sid)
      setPlacement(refreshed)
      setSaveMessage('Placement details updated successfully.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update placement details.')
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
        <SkeletonLoader type="card" />
      </div>
    )
  }

  const empScore = placement?.employability_score
  const prob = placement?.placement_probability
  const isPlaced = placement?.placed

  return (
    <div className="ds-stack">
      <PageHeader
        eyebrow="Placement Cell Intelligence"
        title="Placement Readiness & Employability"
        subtitle="Evaluate aptitude benchmarks, resume ATS strength, interview readiness, and active drive status."
      />

      {error && !placement ? <ErrorState message={error} /> : null}

      <section className="ds-grid-4" aria-label="Placement readiness metrics">
        <MetricCard
          label="Employability Score"
          value={empScore == null ? '—' : empScore.toFixed(1)}
          unit={empScore != null ? '/100' : undefined}
          delta={placement ? 'Composite readiness' : 'No placement record'}
          accent="var(--tempered)"
          icon={<TrendingUp size={16} />}
        />
        <MetricCard
          label="Placement Probability"
          value={prob ?? '—'}
          delta={prob ? (prob === 'High' ? 'Tier 1 ready' : prob === 'Medium' ? 'Tier 2 candidate' : 'Needs preparation') : 'Not assessed'}
          deltaTone={prob === 'High' ? 'up' : prob === 'Low' ? 'down' : 'flat'}
          accent="var(--patina)"
          icon={<Target size={16} />}
        />
        <MetricCard
          label="Interview Readiness"
          value={placement ? `${placement.interview_readiness}%` : '—'}
          delta={placement ? 'Mock interview score' : 'Not assessed'}
          accent="var(--amber)"
          icon={<FileCheck2 size={16} />}
        />
        <MetricCard
          label="Placement Status"
          value={isPlaced == null ? '—' : isPlaced ? 'Placed' : 'In Pipeline'}
          delta={isPlaced == null ? 'Not reported' : isPlaced ? `${placement?.package_lpa ?? 0} LPA package` : 'Active drive'}
          deltaTone={isPlaced ? 'up' : 'flat'}
          accent="var(--ember)"
          icon={<CheckCircle2 size={16} />}
        />
      </section>

      <SectionCard title="Employability Breakdown" subtitle="Component scores contributing to overall placement readiness.">
        {placement ? (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            <ProgressBar label="Aptitude & Problem Solving" value={placement.aptitude_score} color="#5FA8C4" />
            <ProgressBar label="Resume ATS Score" value={placement.resume_score} color="#5FA37F" />
            <ProgressBar label="Communication & Behavioral" value={placement.communication_score} color="#5FA8C4" />
            <ProgressBar label="Interview Technical Readiness" value={placement.interview_readiness} color="#5FA37F" />
            <ProgressBar
              label="Overall Employability Rating"
              value={empScore ?? 0}
              color={(empScore ?? 0) >= 70 ? '#10b981' : (empScore ?? 0) >= 50 ? '#f59e0b' : '#ef4444'}
            />
          </div>
        ) : (
          <EmptyState title="No placement assessment" description="Placement assessments will appear here when available." />
        )}
      </SectionCard>

      {session?.role === 'placement_cell' || session?.role === 'faculty' || session?.role === 'admin' ? (
        <SectionCard title="Official Placement Assessment" subtitle="Placement Cell, Faculty & Admin write access.">
          <form className="edit-form" onSubmit={onSave} style={{ display: 'grid', gap: 14 }}>
            <div className="ds-grid-4">
              <FormField label="Aptitude Score" htmlFor="pl-apt"><input id="pl-apt" type="number" min="0" max="100" value={aptitude} onChange={(e) => setAptitude(e.target.value)} required /></FormField>
              <FormField label="Resume Score" htmlFor="pl-res"><input id="pl-res" type="number" min="0" max="100" value={resume} onChange={(e) => setResume(e.target.value)} required /></FormField>
              <FormField label="Communication Score" htmlFor="pl-comm"><input id="pl-comm" type="number" min="0" max="100" value={comm} onChange={(e) => setComm(e.target.value)} required /></FormField>
              <FormField label="Interview Readiness" htmlFor="pl-int"><input id="pl-int" type="number" min="0" max="100" value={interview} onChange={(e) => setInterview(e.target.value)} required /></FormField>
              <FormField label="Employability Score" htmlFor="pl-emp"><input id="pl-emp" type="number" step="0.1" min="0" max="100" value={employability} onChange={(e) => setEmployability(e.target.value)} required /></FormField>
              <FormField label="Placement Probability" htmlFor="pl-prob">
                <select id="pl-prob" value={probability} onChange={(e) => setProbability(e.target.value)} required>
                  <option value="">Select assessment</option>
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                </select>
              </FormField>
              <FormField label="Placed Status" htmlFor="pl-status">
                <select id="pl-status" value={placed === '' ? '' : String(placed)} onChange={(e) => setPlaced(e.target.value === '' ? '' : e.target.value === 'true')} required>
                  <option value="">Select status</option>
                  <option value="false">In Pipeline (Not Placed)</option>
                  <option value="true">Placed</option>
                </select>
              </FormField>
              <FormField label="Package (LPA)" htmlFor="pl-pkg"><input id="pl-pkg" type="number" step="0.1" min="0" value={packageLpa} onChange={(e) => setPackageLpa(e.target.value)} required /></FormField>
            </div>
            {error ? <div className="fg-error" role="alert">{error}</div> : null}
            {saveMessage ? <div className="fg-success" role="status">{saveMessage}</div> : null}
            <button className="ds-btn ds-btn-primary" type="submit" disabled={isSaving} style={{ width: 'fit-content' }}>
              {isSaving ? 'Saving...' : 'Save Official Placement Record'}
            </button>
          </form>
        </SectionCard>
      ) : (
        <SectionCard title="Placement Readiness Status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="ds-empty-icon" style={{ marginBottom: 0 }}>
              <BriefcaseBusiness size={18} />
            </div>
            <div>
              <strong style={{ display: 'block', color: 'var(--text)' }}>Corporate Placement Evaluation</strong>
              <p className="fg-cap" style={{ margin: '2px 0 0' }}>
                Aptitude benchmarking, resume ATS scores, and company drive shortlists are evaluated by the Corporate Relations & Placement Cell.
              </p>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  )
}
