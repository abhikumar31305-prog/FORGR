import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setAccessToken } from '../api/client'
import { getAdminDashboardData } from '../services/dashboardApi'

const originalFetch = global.fetch

describe('admin dashboard API mapping', () => {
  beforeEach(() => {
    setAccessToken('test-access-token')
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        total_students: 12,
        high_risk_students: 2,
        low_attendance_students: 1,
        placement_ready_students: 5,
        risk_distribution: [],
        alerts: [],
        student_rows: [],
      }),
    })
  })

  afterEach(() => {
    setAccessToken(null)
    global.fetch = originalFetch
    vi.restoreAllMocks()
  })

  it('leaves unavailable metrics unset instead of inventing dashboard averages', async () => {
    const data = await getAdminDashboardData()

    expect(data.avgEmployability).toBeUndefined()
    expect(data.avgAttendance).toBeUndefined()
    expect(data.avgCgpa).toBeUndefined()
  })
})
