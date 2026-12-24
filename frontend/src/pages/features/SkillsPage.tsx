import { useEffect, useState, type FormEvent } from 'react'
import { Award, Code2, FolderGit2, GitBranch, ShieldCheck } from 'lucide-react'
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
  ProgressBar,
  SectionCard,
  SkeletonLoader,
} from '../../components/ui'
import { useAuth } from '../../context/useAuth'
import { getPortfolio, getSkills, updatePortfolio, updateSkills } from '../../services/featureApi'
import type { PortfolioRecord, SkillRecord } from '../../types/domain'

export function SkillsPage() {
  const { session } = useAuth()
  const [skills, setSkills] = useState<SkillRecord | null>(null)
  const [portfolio, setPortfolio] = useState<PortfolioRecord | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')

  const [python, setPython] = useState('')
  const [java, setJava] = useState('')
  const [sql, setSql] = useState('')
  const [ml, setMl] = useState('')
  const [ds, setDs] = useState('')
  const [comm, setComm] = useState('')
  const [codingScore, setCodingScore] = useState('')

  const [projects, setProjects] = useState('')
  const [certs, setCerts] = useState('')
  const [githubRepos, setGithubRepos] = useState('')
  const [githubScore, setGithubScore] = useState('')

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
        const [sk, po] = await Promise.all([getSkills(sid), getPortfolio(sid)])
        setSkills(sk)
        setPortfolio(po)

        if (sk) {
          setPython(String(sk.python))
          setJava(String(sk.java))
          setSql(String(sk.sql))
          setMl(String(sk.machine_learning))
          setDs(String(sk.data_science))
          setComm(String(sk.communication))
          setCodingScore(String(sk.coding_score))
        }

        if (po) {
          setProjects(String(po.projects))
          setCerts(String(po.certifications))
          setGithubRepos(String(po.github_repositories))
          setGithubScore(String(po.github_score))
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load skills & portfolio.')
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
      await Promise.all([
        updateSkills(sid, {
          python: Number(python),
          java: Number(java),
          sql: Number(sql),
          machine_learning: Number(ml),
          data_science: Number(ds),
          communication: Number(comm),
          coding_score: Number(codingScore),
        }),
        updatePortfolio(sid, {
          projects: Number(projects),
          certifications: Number(certs),
          github_repositories: Number(githubRepos),
          github_score: Number(githubScore),
        }),
      ])

      const [refSk, refPo] = await Promise.all([getSkills(sid), getPortfolio(sid)])
      setSkills(refSk)
      setPortfolio(refPo)
      setSaveMessage('Skills & portfolio updated successfully.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update skills.')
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

  const skillItems = skills ? [
    { name: 'Python', score: skills.python },
    { name: 'Java', score: skills.java },
    { name: 'SQL', score: skills.sql },
    { name: 'Machine Learning', score: skills.machine_learning },
    { name: 'Data Science', score: skills.data_science },
    { name: 'Communication', score: skills.communication },
  ] : []

  return (
    <div className="ds-stack">
      <PageHeader
        eyebrow="Skills & Portfolio"
        title="Technical Proficiency & Project Evidence"
        subtitle="Track technical skill scores, GitHub contributions, verified projects, and industry certifications."
      />

      {error && !skills ? <ErrorState message={error} /> : null}

      <section className="ds-grid-4" aria-label="Skill & portfolio metrics">
        <MetricCard
          label="Coding Score"
          value={skills?.coding_score ?? '—'}
          delta={skills ? 'Platform assessment' : 'No assessment record'}
          accent="var(--tempered)"
          icon={<Code2 size={16} />}
        />
        <MetricCard
          label="GitHub Score"
          value={portfolio?.github_score ?? '—'}
          delta={portfolio ? `${portfolio.github_repositories} repositories` : 'No portfolio record'}
          accent="var(--patina)"
          icon={<GitBranch size={16} />}
        />
        <MetricCard
          label="Projects Completed"
          value={portfolio?.projects ?? '—'}
          delta={portfolio ? 'Capstone & coursework' : 'No portfolio record'}
          accent="var(--amber)"
          icon={<FolderGit2 size={16} />}
        />
        <MetricCard
          label="Certifications"
          value={portfolio?.certifications ?? '—'}
          delta={portfolio ? 'Verified credentials' : 'No portfolio record'}
          accent="var(--ember)"
          icon={<Award size={16} />}
        />
      </section>

      <section className="ds-grid-2">
        <SectionCard title="Skill Breakdown" subtitle="Domain competency progress bars.">
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            {skillItems.length ? skillItems.map((item) => (
              <ProgressBar
                key={item.name}
                label={item.name}
                value={item.score}
                color={item.score >= 75 ? '#10b981' : item.score >= 60 ? '#5FA8C4' : '#f59e0b'}
              />
            )) : (
              <EmptyState title="No skill assessments" description="Skill assessments will appear here when available." />
            )}
          </div>
        </SectionCard>

        <ChartCard title="Skill Comparison Chart" subtitle="Visual comparison across core technical and soft skills">
          {skillItems.length ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={skillItems} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 10 }} />
                <YAxis domain={[0, 100]} stroke="var(--text-muted)" tick={{ fill: 'var(--text-subtle)', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: 'var(--paper)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' }} />
                <Bar dataKey="score" fill="#5FA8C4" radius={[5, 5, 0, 0]} name="Score" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState title="No skill data to chart" description="Assessments will appear here once recorded." />
          )}
        </ChartCard>
      </section>

      {session?.role === 'student' || session?.role === 'faculty' || session?.role === 'admin' ? (
        <SectionCard title="Update Skills & Portfolio Evidence" subtitle="Keep your technical scores and portfolio metrics up to date.">
          <form className="edit-form" onSubmit={onSave} style={{ display: 'grid', gap: 16 }}>
            <div>
              <h4 style={{ margin: '0 0 10px', fontSize: 13.5 }}>Technical & Soft Skills (0–100)</h4>
              <div className="ds-grid-4">
                <FormField label="Python" htmlFor="sk-py"><input id="sk-py" type="number" min="0" max="100" value={python} onChange={(e) => setPython(e.target.value)} required /></FormField>
                <FormField label="Java" htmlFor="sk-java"><input id="sk-java" type="number" min="0" max="100" value={java} onChange={(e) => setJava(e.target.value)} required /></FormField>
                <FormField label="SQL" htmlFor="sk-sql"><input id="sk-sql" type="number" min="0" max="100" value={sql} onChange={(e) => setSql(e.target.value)} required /></FormField>
                <FormField label="Machine Learning" htmlFor="sk-ml"><input id="sk-ml" type="number" min="0" max="100" value={ml} onChange={(e) => setMl(e.target.value)} required /></FormField>
                <FormField label="Data Science" htmlFor="sk-ds"><input id="sk-ds" type="number" min="0" max="100" value={ds} onChange={(e) => setDs(e.target.value)} required /></FormField>
                <FormField label="Communication" htmlFor="sk-comm"><input id="sk-comm" type="number" min="0" max="100" value={comm} onChange={(e) => setComm(e.target.value)} required /></FormField>
                <FormField label="Coding Score" htmlFor="sk-code"><input id="sk-code" type="number" min="0" value={codingScore} onChange={(e) => setCodingScore(e.target.value)} required /></FormField>
              </div>
            </div>

            <div>
              <h4 style={{ margin: '0 0 10px', fontSize: 13.5 }}>Portfolio Evidence</h4>
              <div className="ds-grid-4">
                <FormField label="Projects" htmlFor="po-proj"><input id="po-proj" type="number" min="0" value={projects} onChange={(e) => setProjects(e.target.value)} required /></FormField>
                <FormField label="Certifications" htmlFor="po-cert"><input id="po-cert" type="number" min="0" value={certs} onChange={(e) => setCerts(e.target.value)} required /></FormField>
                <FormField label="GitHub Repos" htmlFor="po-repo"><input id="po-repo" type="number" min="0" value={githubRepos} onChange={(e) => setGithubRepos(e.target.value)} required /></FormField>
                <FormField label="GitHub Score" htmlFor="po-gh"><input id="po-gh" type="number" min="0" value={githubScore} onChange={(e) => setGithubScore(e.target.value)} required /></FormField>
              </div>
            </div>

            {error ? <div className="fg-error" role="alert">{error}</div> : null}
            {saveMessage ? <div className="fg-success" role="status">{saveMessage}</div> : null}
            <button className="ds-btn ds-btn-primary" type="submit" disabled={isSaving} style={{ width: 'fit-content' }}>
              {isSaving ? 'Saving...' : 'Save Skills & Portfolio'}
            </button>
          </form>
        </SectionCard>
      ) : (
        <SectionCard title="Skill Profile Status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="ds-empty-icon" style={{ marginBottom: 0 }}>
              <ShieldCheck size={18} />
            </div>
            <div>
              <strong style={{ display: 'block', color: 'var(--text)' }}>Verified Competency Record</strong>
              <p className="fg-cap" style={{ margin: '2px 0 0' }}>
                Skill scores and GitHub portfolio links are submitted by students and validated through platform assessments and faculty mentor reviews.
              </p>
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  )
}
