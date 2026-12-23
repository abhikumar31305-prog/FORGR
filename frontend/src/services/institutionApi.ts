import { apiRequest } from '../api/client'

export interface Institution {
  id: number
  name: string
  code: string
  slug: string | null
  contact_email: string | null
  address: string | null
  onboarding_status: string
  is_active: boolean
  created_at: string
}

export async function listInstitutions(search = '', offset = 0, limit = 50) {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
  })
  if (search) params.set('search', search)
  return apiRequest<Institution[]>(`/api/institutions?${params.toString()}`)
}

export async function createInstitution(payload: {
  name: string
  code: string
  slug?: string
  contact_email?: string
  address?: string
}) {
  return apiRequest<Institution>('/api/institutions', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateInstitution(institutionId: number, payload: Partial<Institution>) {
  return apiRequest<Institution>(`/api/institutions/${institutionId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function setInstitutionActive(institutionId: number, active: boolean) {
  return apiRequest<Institution>(`/api/institutions/${institutionId}/${active ? 'activate' : 'deactivate'}`, {
    method: 'POST',
  })
}

export async function inviteInstitutionMember(
  institutionId: number,
  email: string,
  role: 'admin' | 'faculty' | 'placement_cell' | 'student' | 'parent' | 'recruiter',
) {
  return apiRequest<{ id: number; institution_id: number; email: string; role: string; expires_at: string }>(
    `/api/institutions/${institutionId}/invitations`,
    {
      method: 'POST',
      body: JSON.stringify({ email, role }),
    },
  )
}
