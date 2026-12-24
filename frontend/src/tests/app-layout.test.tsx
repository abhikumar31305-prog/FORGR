import { describe, expect, it, vi } from 'vitest'
import { AppLayout } from '../components/layout/AppLayout'
import type { AuthContextValue } from '../context/auth-context'
import type { UserSession } from '../types/auth'
import { renderWithProviders, screen, userEvent, within } from './test-utils'

const session: UserSession = {
  id: 1,
  name: 'Avery Admin',
  email: 'avery@example.test',
  role: 'admin',
  accessToken: 'test-access-token',
  refreshToken: 'test-refresh-token',
  tokenType: 'bearer',
  expiresAt: Date.now() + 60_000,
}

function renderLayout() {
  const authValue: AuthContextValue = {
    session,
    login: vi.fn(),
    acceptInvitation: vi.fn(),
    logout: vi.fn(),
  }

  return renderWithProviders(
    <AppLayout><div>Dashboard content</div></AppLayout>,
    { authValue },
  )
}

describe('AppLayout', () => {
  it('provides one unambiguous navigation link for each destination', () => {
    renderLayout()

    expect(screen.getByRole('link', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Students' })).not.toBeInTheDocument()
  })

  it('filters quick navigation and supports the sidebar collapse toggle', async () => {
    const user = userEvent.setup()
    renderLayout()

    await user.click(screen.getByRole('button', { name: /quick navigation/i }))
    const dialog = screen.getByRole('dialog', { name: 'Quick navigation' })
    await user.type(within(dialog).getByRole('textbox', { name: 'Find a page' }), 'bulk')

    expect(within(dialog).getByRole('link', { name: 'Bulk Import' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('link', { name: 'Overview' })).not.toBeInTheDocument()

    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute('aria-expanded', 'false')
  })
})
