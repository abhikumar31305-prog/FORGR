import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '../../context/useAuth'
import { ThemeToggle } from '../ui/ThemeToggle'
import { UpdatePasswordModal } from '../auth/UpdatePasswordModal'
import type { Role } from '../../types/auth'
import {
  LayoutDashboard,
  GraduationCap,
  Clock3,
  BriefcaseBusiness,
  AlertTriangle,
  Upload,
  History,
  Settings,
  LogOut,
  Search,
  ChevronsLeft,
  ChevronsRight,
  Menu,
  Building2,
  X,
  KeyRound,
  Users,
  ShieldCheck,
} from 'lucide-react'

/* ── Helpers ────────────────────────────────────────────────────── */

interface NavEntry {
  label: string
  href: string
  icon: typeof LayoutDashboard
  group: 'Workspace' | 'Data' | 'System'
}

function getNavItems(role: Role): NavEntry[] {
  if (role === 'super_admin') {
    return [
      { label: 'Institutions', href: '/super-admin', icon: Building2, group: 'Workspace' as const },
    ]
  }
  if (role === 'admin') {
    return [
      { label: 'Overview', href: '/admin', icon: LayoutDashboard, group: 'Workspace' as const },
      { label: 'Bulk Import', href: '/admin/bulk-import', icon: Upload, group: 'Data' as const },
      { label: 'Import History', href: '/admin/import-history', icon: History, group: 'Data' as const },
      { label: 'Academics', href: '/features/academics', icon: GraduationCap, group: 'Data' as const },
      { label: 'Attendance', href: '/features/attendance', icon: Clock3, group: 'Data' as const },
      { label: 'Placement Readiness', href: '/features/placement', icon: BriefcaseBusiness, group: 'Workspace' as const },
      { label: 'Risk & Alerts', href: '/features/risk', icon: AlertTriangle, group: 'Workspace' as const },
      { label: 'Audit Logs', href: '/admin/audit-logs', icon: ShieldCheck, group: 'System' as const },
    ]
  }

  if (role === 'faculty') {
    return [
      { label: 'Overview', href: '/faculty', icon: LayoutDashboard, group: 'Workspace' as const },
      { label: 'Academics', href: '/features/academics', icon: GraduationCap, group: 'Data' as const },
      { label: 'Attendance', href: '/features/attendance', icon: Clock3, group: 'Data' as const },
      { label: 'Risk & Alerts', href: '/features/risk', icon: AlertTriangle, group: 'Workspace' as const },
      { label: 'Skills & Assessments', href: '/features/skills', icon: Users, group: 'Data' as const },
    ]
  }

  if (role === 'placement_cell') {
    return [
      { label: 'Overview', href: '/placement', icon: LayoutDashboard, group: 'Workspace' as const },
      { label: 'Placement Readiness', href: '/features/placement', icon: BriefcaseBusiness, group: 'Workspace' as const },
      { label: 'Skills & Talent', href: '/features/skills', icon: Users, group: 'Data' as const },
    ]
  }

  if (role === 'recruiter') {
    return [
      { label: 'Overview', href: '/recruiter', icon: LayoutDashboard, group: 'Workspace' as const },
      { label: 'Placement & Talent', href: '/features/placement', icon: BriefcaseBusiness, group: 'Workspace' as const },
    ]
  }

  if (role === 'parent') {
    return [
      { label: 'Ward Overview', href: '/parent', icon: LayoutDashboard, group: 'Workspace' as const },
      { label: 'Academics', href: '/features/academics', icon: GraduationCap, group: 'Data' as const },
      { label: 'Attendance', href: '/features/attendance', icon: Clock3, group: 'Data' as const },
      { label: 'Risk & Interventions', href: '/features/risk', icon: AlertTriangle, group: 'Workspace' as const },
    ]
  }

  // Student default
  return [
    { label: 'Overview', href: '/student', icon: LayoutDashboard, group: 'Workspace' as const },
    { label: 'Academics', href: '/features/academics', icon: GraduationCap, group: 'Data' as const },
    { label: 'Attendance', href: '/features/attendance', icon: Clock3, group: 'Data' as const },
    { label: 'Skills & Portfolio', href: '/features/skills', icon: Users, group: 'Data' as const },
    { label: 'Placement Readiness', href: '/features/placement', icon: BriefcaseBusiness, group: 'Workspace' as const },
    { label: 'Risk & Alerts', href: '/features/risk', icon: AlertTriangle, group: 'Workspace' as const },
  ]
}

function getInitials(name: string) {
  return (name || 'FORGR')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

function getRoleLabel(role: Role): string {
  const labels: Record<string, string> = {
    student: 'STUDENT',
    admin: 'ADMIN',
    faculty: 'FACULTY',
    parent: 'PARENT',
    placement_cell: 'PLACEMENT',
    recruiter: 'RECRUITER',
    super_admin: 'SUPER ADMIN',
  }
  return labels[role] ?? role.toUpperCase()
}

/* ── Component ─────────────────────────────────────────────────── */

export function AppLayout({ children }: { children: ReactNode }) {
  const { session, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchActiveIndex, setSearchActiveIndex] = useState(0)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setProfileMenuOpen(false)
        setSearchQuery('')
        setSearchOpen((open) => !open)
      }
      if (event.key === 'Escape') {
        setSearchOpen(false)
        setProfileMenuOpen(false)
        setMobileNavOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  if (!session) return null

  const navItems = getNavItems(session.role)
  const searchNavItems = [...navItems, {
    label: 'Settings',
    href: '/features/settings',
    icon: Settings,
    group: 'System' as const,
  }]
  const filteredNavItems = searchNavItems.filter((item) =>
    item.label.toLowerCase().includes(searchQuery.trim().toLowerCase()),
  )
  const clampedSearchIndex = filteredNavItems.length > 0
    ? Math.min(searchActiveIndex, filteredNavItems.length - 1)
    : 0
  const initials = getInitials(session.name || session.email)
  const roleLabel = getRoleLabel(session.role)

  const onLogout = () => {
    setProfileMenuOpen(false)
    logout()
    navigate('/login')
  }

  const closeMobileNav = () => setMobileNavOpen(false)
  const pageTitle =
    location.pathname === '/features/academics' ? 'Academics' :
    location.pathname === '/features/attendance' ? 'Attendance' :
    location.pathname === '/features/skills' ? 'Skills & Portfolio' :
    location.pathname === '/features/placement' ? 'Placement Readiness' :
    location.pathname === '/features/risk' ? 'Risk & Alerts' :
    location.pathname === '/features/settings' ? 'Settings' :
    location.pathname === '/admin/bulk-import' ? 'Bulk Import' :
    location.pathname === '/admin/import-history' ? 'Import History' :
    location.pathname === '/admin/audit-logs' ? 'Audit Logs' :
    location.pathname === '/super-admin' ? 'Institutions' :
    'Overview'

  const groups = ['Workspace', 'Data', 'System'] as const
  const workspaceLabel = session.role === 'super_admin' ? 'Platform workspace' : 'Institution workspace'

  return (
    <div className={`layout saas-layout${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      {mobileNavOpen && <button type="button" className="mobile-nav-backdrop" aria-label="Close navigation" onClick={closeMobileNav} />}
      <aside className={`sidebar saas-sidebar${mobileNavOpen ? ' mobile-open' : ''}`}>
        <div className="saas-brand-row">
          <NavLink to="/dashboard" className="saas-brand" onClick={closeMobileNav}>
            <span className="saas-brand-mark">F</span>
            <span className="saas-brand-name">FORGR</span>
          </NavLink>
          <button
            type="button"
            className="sidebar-collapse"
            onClick={() => setSidebarCollapsed((value) => !value)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            aria-controls="primary-navigation"
          >
            {sidebarCollapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
          </button>
          <button type="button" className="mobile-nav-close" onClick={closeMobileNav} aria-label="Close navigation menu">
            <X size={18} />
          </button>
        </div>

        <div className="workspace-switcher" role="group" aria-label={workspaceLabel}>
          <span className="workspace-icon"><Building2 size={16} /></span>
          <span className="workspace-copy">
            <span>FORGR</span>
            <small>{workspaceLabel}</small>
          </span>
        </div>

        <nav className="saas-nav" id="primary-navigation" aria-label="Primary navigation">
          {groups.map((group) => {
            const items = navItems.filter((item) => item.group === group)
            if (!items.length) return null
            return (
              <div className="saas-nav-group" key={group}>
                <div className="saas-nav-label">{group}</div>
                {items.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={`${item.label}-${item.href}`}
                      end
                      to={item.href}
                      className={({ isActive }) => `saas-nav-item${isActive ? ' active' : ''}`}
                      onClick={closeMobileNav}
                      title={sidebarCollapsed ? item.label : undefined}
                    >
                      <Icon size={18} strokeWidth={1.8} />
                      <span>{item.label}</span>
                    </NavLink>
                  )
                })}
              </div>
            )
          })}
          <div className="saas-nav-group">
            <div className="saas-nav-label">Account</div>
            <NavLink
              to="/features/settings"
              end
              className={({ isActive }) => `saas-nav-item${isActive ? ' active' : ''}`}
              onClick={closeMobileNav}
              title={sidebarCollapsed ? 'Settings' : undefined}
            >
              <Settings size={18} strokeWidth={1.8} />
              <span>Settings</span>
            </NavLink>
          </div>
        </nav>

        <div className="saas-sidebar-footer">
          <button
            type="button"
            className="saas-profile"
            onClick={() => setProfileMenuOpen((value) => !value)}
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
          >
            <span className="saas-avatar">{initials}</span>
            <span className="saas-profile-copy">
              <strong>{session.name || session.email}</strong>
              <small>{roleLabel}</small>
            </span>
          </button>
          {profileMenuOpen && (
            <div className="saas-profile-menu" role="menu">
              <button type="button" role="menuitem" onClick={() => { setProfileMenuOpen(false); setIsPasswordModalOpen(true) }}><KeyRound size={15} /> Change password</button>
              <button type="button" role="menuitem" onClick={onLogout}><LogOut size={15} /> Sign out</button>
            </div>
          )}
        </div>
      </aside>

      <main className="main saas-main" id="main-content" tabIndex={-1}>
        <header className="saas-topbar">
          <div className="saas-topbar-left">
            <button
              type="button"
              className="mobile-menu-button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              aria-expanded={mobileNavOpen}
              aria-controls="primary-navigation"
            >
              <Menu size={19} />
            </button>
            <div className="saas-breadcrumb">
              <span>FORGR</span>
              <span>/</span>
              <h1>{pageTitle}</h1>
            </div>
          </div>
          <div className="saas-topbar-actions">
            <button
              type="button"
              className="saas-search"
              onClick={() => { setSearchQuery(''); setSearchOpen(true) }}
              aria-label="Quick navigation"
              aria-haspopup="dialog"
              aria-expanded={searchOpen}
            >
              <Search size={16} />
              <span>Quick navigation</span>
              <kbd>Ctrl K</kbd>
            </button>
            <ThemeToggle />
          </div>
        </header>
        {searchOpen && (
          <div className="saas-search-overlay" role="dialog" aria-modal="true" aria-label="Quick navigation">
            <button type="button" className="saas-search-backdrop" aria-label="Close search" onClick={() => setSearchOpen(false)} />
            <div className="saas-search-modal">
              <div className="saas-search-input">
                <Search size={18} />
                <input
                  autoFocus
                  aria-label="Find a page"
                  placeholder="Find a page..."
                  value={searchQuery}
                  onChange={(event) => {
                    setSearchQuery(event.target.value)
                    setSearchActiveIndex(0)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowDown' && filteredNavItems.length > 0) {
                      event.preventDefault()
                      setSearchActiveIndex((prev) => (prev + 1) % filteredNavItems.length)
                    } else if (event.key === 'ArrowUp' && filteredNavItems.length > 0) {
                      event.preventDefault()
                      setSearchActiveIndex((prev) => (prev - 1 + filteredNavItems.length) % filteredNavItems.length)
                    } else if (event.key === 'Enter' && filteredNavItems[clampedSearchIndex]) {
                      event.preventDefault()
                      navigate(filteredNavItems[clampedSearchIndex].href)
                      setSearchOpen(false)
                    }
                  }}
                />
                <button type="button" onClick={() => setSearchOpen(false)} aria-label="Close"><X size={16} /></button>
              </div>
              <div className="saas-search-results">
                <span>Pages</span>
                {filteredNavItems.map((item, idx) => (
                  <NavLink
                    key={item.label}
                    to={item.href}
                    onClick={() => setSearchOpen(false)}
                    style={idx === clampedSearchIndex ? { background: 'var(--surface-subtle)' } : undefined}
                  >
                    <item.icon size={16} />
                    <span style={{ flex: 1 }}>{item.label}</span>
                    <small aria-hidden="true" style={{ color: 'var(--text-muted)', fontSize: '11px' }}>{item.group}</small>
                  </NavLink>
                ))}
                {filteredNavItems.length === 0 && <p className="saas-search-empty">No matching pages.</p>}
              </div>
            </div>
          </div>
        )}
        <div className="saas-content">{children}</div>
      </main>

      {/* Quick Password Change Modal */}
      <UpdatePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />
    </div>
  )
}
