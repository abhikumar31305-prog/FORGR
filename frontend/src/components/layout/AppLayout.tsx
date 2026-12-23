import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useState, type ReactNode } from 'react'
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
  Bell,
  CircleHelp,
  ChevronsLeft,
  ChevronsRight,
  Menu,
  Building2,
  X,
  ChevronDown,
  KeyRound,
  Users,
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
      { label: 'Students', href: '/admin', icon: Users, group: 'Workspace' as const },
      { label: 'Bulk Import', href: '/admin/bulk-import', icon: Upload, group: 'Data' as const },
      { label: 'Import History', href: '/admin/import-history', icon: History, group: 'Data' as const },
      { label: 'Academics', href: '/features/academics', icon: GraduationCap, group: 'Data' as const },
      { label: 'Attendance', href: '/features/attendance', icon: Clock3, group: 'Data' as const },
      { label: 'Placement Readiness', href: '/features/placement', icon: BriefcaseBusiness, group: 'Workspace' as const },
      { label: 'Risk & Alerts', href: '/features/risk', icon: AlertTriangle, group: 'Workspace' as const },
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
  return name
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
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)

  if (!session) return null

  const navItems = getNavItems(session.role)
  const initials = getInitials(session.name)
  const roleLabel = getRoleLabel(session.role)

  const onLogout = () => {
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
    location.pathname === '/admin/billing' ? 'Billing' :
    location.pathname === '/super-admin' ? 'Institutions' :
    'Overview'

  const groups = ['Workspace', 'Data', 'System'] as const

  return (
    <div className={`layout saas-layout${sidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
      {mobileNavOpen && <button type="button" className="mobile-nav-backdrop" aria-label="Close navigation" onClick={closeMobileNav} />}
      <aside className={`sidebar saas-sidebar${mobileNavOpen ? ' mobile-open' : ''}`}>
        <div className="saas-brand-row">
          <NavLink to="/dashboard" className="saas-brand" onClick={closeMobileNav}>
            <span className="saas-brand-mark">F</span>
            <span className="saas-brand-name">FORGR</span>
          </NavLink>
          <button type="button" className="sidebar-collapse" onClick={() => setSidebarCollapsed((value) => !value)} aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {sidebarCollapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
          </button>
        </div>

        <button type="button" className="workspace-switcher">
          <span className="workspace-icon"><Building2 size={16} /></span>
          <span className="workspace-copy">
            <span>FORGR Workspace</span>
            <small>Institution portal</small>
          </span>
          <ChevronDown size={14} className="workspace-chevron" />
        </button>

        <nav className="saas-nav" aria-label="Primary navigation">
          {groups.map((group) => {
            const items = navItems.filter((item) => item.group === group)
            if (!items.length || (group === 'System' && items.length === 0)) return null
            return (
              <div className="saas-nav-group" key={group}>
                <div className="saas-nav-label">{group}</div>
                {items.map((item) => {
                  const Icon = item.icon
                  const active = location.pathname === item.href
                  return (
                    <NavLink
                      key={`${item.label}-${item.href}`}
                      to={item.href}
                      className={`saas-nav-item${active ? ' active' : ''}`}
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
            <NavLink to="/features/settings" className={`saas-nav-item${location.pathname === '/features/settings' ? ' active' : ''}`} onClick={closeMobileNav} title={sidebarCollapsed ? 'Settings' : undefined}>
              <Settings size={18} strokeWidth={1.8} />
              <span>Settings</span>
            </NavLink>
          </div>
        </nav>

        <div className="saas-sidebar-footer">
          <button type="button" className="saas-profile" onClick={() => setProfileMenuOpen((value) => !value)} aria-expanded={profileMenuOpen}>
            <span className="saas-avatar">{initials}</span>
            <span className="saas-profile-copy">
              <strong>{session.name}</strong>
              <small>{roleLabel}</small>
            </span>
            <ChevronDown size={14} />
          </button>
          {profileMenuOpen && (
            <div className="saas-profile-menu">
              <button type="button" onClick={() => setIsPasswordModalOpen(true)}><KeyRound size={15} /> Change password</button>
              <button type="button" onClick={onLogout}><LogOut size={15} /> Sign out</button>
            </div>
          )}
        </div>
      </aside>

      <main className="main saas-main">
        <header className="saas-topbar">
          <div className="saas-topbar-left">
            <button type="button" className="mobile-menu-button" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation">
              <Menu size={19} />
            </button>
            <div className="saas-breadcrumb">
              <span>FORGR</span>
              <span>/</span>
              <strong>{pageTitle}</strong>
            </div>
          </div>
          <div className="saas-topbar-actions">
            <button type="button" className="saas-search" onClick={() => setSearchOpen(true)}>
              <Search size={16} />
              <span>Search</span>
              <kbd>Ctrl K</kbd>
            </button>
            <button type="button" className="saas-icon-button" aria-label="Help and support" title="Help and support">
              <CircleHelp size={18} />
            </button>
            <button type="button" className="saas-icon-button notification-button" aria-label="Notifications" title="Notifications">
              <Bell size={18} />
              <span className="notification-dot" />
            </button>
            <ThemeToggle />
          </div>
        </header>
        {searchOpen && (
          <div className="saas-search-overlay" role="dialog" aria-modal="true" aria-label="Global search">
            <button type="button" className="saas-search-backdrop" aria-label="Close search" onClick={() => setSearchOpen(false)} />
            <div className="saas-search-modal">
              <div className="saas-search-input">
                <Search size={18} />
                <input autoFocus placeholder="Search students, reports, settings..." />
                <button type="button" onClick={() => setSearchOpen(false)} aria-label="Close"><X size={16} /></button>
              </div>
              <div className="saas-search-results">
                <span>Quick navigation</span>
                {navItems.slice(0, 5).map((item) => (
                  <NavLink key={item.label} to={item.href} onClick={() => setSearchOpen(false)}>
                    <item.icon size={16} />
                    {item.label}
                  </NavLink>
                ))}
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
