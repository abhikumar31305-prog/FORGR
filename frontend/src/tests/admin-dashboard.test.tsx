import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage'
import { getAdminDashboardData } from '../services/dashboardApi'
import { getStudentProfile } from '../services/profileApi'
import { getStudents } from '../services/studentsApi'
import type { AuthContextValue } from '../context/auth-context'
import type { UserSession } from '../types/auth'
import type { AdminDashboardData, Student, StudentProfile } from '../types/domain'
import { renderWithProviders, screen, userEvent, waitFor } from './test-utils'

vi.mock('../services/dashboardApi', () => ({ getAdminDashboardData: vi.fn() }))
vi.mock('../services/profileApi', () => ({
  getStudentProfile: vi.fn(),
  updateStudentProfile: vi.fn(),
}))
vi.mock('../services/studentsApi', () => ({ getStudents: vi.fn() }))

const admin: UserSession = {
  id: 1,
  name: 'Avery Admin',
  email: 'avery@example.test',
  role: 'admin',
  accessToken: 'test-access-token',
  refreshToken: 'test-refresh-token',
  tokenType: 'bearer',
  expiresAt: Date.now() + 60_000,
}

const students: Student[] = [
  { id: 1, student_id: 'S-01', name: 'Student One', email: 'one@example.test', department: 'Biology', year: 1 },
  { id: 2, student_id: 'S-02', name: 'Student Two', email: 'two@example.test', department: 'Computer Science', year: 2 },
]

const dashboard: AdminDashboardData = {
  totalStudents: 2,
  highRiskStudents: 1,
  lowAttendanceStudents: 1,
  placementReadyStudents: 1,
  avgEmployability: 72,
  avgAttendance: 81,
  avgCgpa: 7.4,
  riskDistribution: [],
  alerts: [],
  studentRows: [
    {
      student_id: 'S-01',
      name: 'Student One',
      department: 'Biology',
      year: 1,
      overall_risk: 'Low',
      attendance_percentage: 88,
      cgpa: 8.1,
      employability_score: 80,
    },
    {
      student_id: 'S-02',
      name: 'Student Two',
      department: 'Computer Science',
      year: 2,
      overall_risk: 'High',
      attendance_percentage: 62,
      cgpa: 6.7,
      employability_score: 61,
    },
  ],
}

function profile(studentId: string): StudentProfile {
  return {
    studentId,
    studentName: studentId === 'S-01' ? 'Student One' : 'Student Two',
    email: `${studentId}@example.test`,
    department: studentId === 'S-01' ? 'Biology' : 'Computer Science',
    year: studentId === 'S-01' ? 1 : 2,
    reportSummary: 'Profile report',
    attendancePercent: 80,
    marks: { Mathematics: 78 },
    skills: [],
    resumeSummary: '',
    resumeLink: '',
    leetcodeProgress: '',
    leetcodeSolved: 0,
    leetcodeRating: 0,
    projectHighlights: [],
    mentorNotes: [],
    parentNotes: [],
    cgpa: 7,
    backlogs: 0,
    overallRisk: 'Low',
    placementProbability: 'Medium',
  }
}

describe('AdminDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getStudents).mockResolvedValue(students)
    vi.mocked(getAdminDashboardData).mockResolvedValue(dashboard)
    vi.mocked(getStudentProfile).mockImplementation(async (studentId) => profile(studentId))
  })

  it('loads the profile of the first student after changing directory filters', async () => {
    const authValue: AuthContextValue = {
      session: admin,
      login: vi.fn(),
      acceptInvitation: vi.fn(),
      logout: vi.fn(),
    }
    const user = userEvent.setup()

    renderWithProviders(<AdminDashboardPage />, { authValue })
    await waitFor(() => expect(getStudentProfile).toHaveBeenCalledWith('S-01'))

    await user.click(screen.getByRole('button', { name: 'Computer Science' }))

    await waitFor(() => expect(getStudentProfile).toHaveBeenCalledWith('S-02'))
    expect(screen.getByText('S-02 · Computer Science · Year 2')).toBeInTheDocument()
  })
})
