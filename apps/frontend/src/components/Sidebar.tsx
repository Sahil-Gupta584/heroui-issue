import { Link, useLocation } from '@tanstack/react-router'
import { Avatar, Button, Dropdown, DropdownTrigger, DropdownMenu, DropdownItem, DropdownSection, Tooltip } from '@heroui/react'
import {
  MessageSquare,
  Bot,
  BookOpen,
  FileText,
  Users,
  Settings,
  Menu,
  Home,
  LogOut,
  ChevronsLeft,
  ChevronsRight,
  Video,
  Upload,
  ClipboardList,
  Shield,
} from 'lucide-react'
import { useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { trackEvent } from '@/lib/mixpanel'
import AddBotModal from './AddBotModal'
import { userHasAnyPermission, userHasPermission } from '@/orpc/helpers'
import { P } from '@/lib/permissions'

const routes = [
  { key: 'overview', label: 'Overview', href: '/dashboard', icon: Home },
  { key: 'conversations', label: 'Conversations', href: '/dashboard/conversations', icon: MessageSquare },
  { key: 'agents', label: 'Agents', href: '/dashboard/agents', icon: Bot },
  { key: 'knowledge-base', label: 'Knowledge Base', href: '/dashboard/knowledge-base', icon: BookOpen },
  { key: 'custom-rules', label: 'Custom Rules', href: '/dashboard/custom-rules', icon: FileText },
  { key: 'users', label: 'Users', href: '/dashboard/users', icon: Users },
  { key: 'teams', label: 'Teams', href: '/dashboard/teams', icon: Users },
  { key: 'roles', label: 'Roles', href: '/dashboard/roles', icon: Shield },
  { key: 'audit-logs', label: 'Audit Logs', href: '/dashboard/audit-logs', icon: ClipboardList, adminOnly: true },
]

interface SidebarProps {
  className?: string;
  onItemClick?: () => void;
  expanded?: boolean;
  setExpanded?: (v: boolean) => void;
}

export default function Sidebar({ className = '', onItemClick, expanded = true, setExpanded }: SidebarProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isAddBotOpen, setIsAddBotOpen] = useState(false)
  const location = useLocation()
  const currentPath = location.pathname
  const { data: session, isPending } = authClient.useSession()

  const handleSignOut = async () => {
    await authClient.signOut()
    window.location.href = '/login'
  }

  const sidebarWidth = expanded ? 'w-[220px]' : 'w-[72px]'

  const SidebarContent = ({ isMobile = false }: { isMobile?: boolean }) => {
    const showLabels = isMobile || expanded

    return (
      <aside className={`flex flex-col h-full bg-[#101828] ${isMobile ? 'p-4' : 'py-5 px-3'} overflow-hidden h-screen w-full ${className}`}>
        {/* Brand Section */}
        <div className={`border-b border-white/10 pb-5 mb-3 flex ${showLabels ? 'items-center gap-3 px-2' : 'justify-center'}`}>
          <img src="/favicon.png" alt="logo" className="h-7 w-7 shrink-0" />
          {showLabels && (
            <div className="flex flex-col overflow-hidden">
              <span className="text-[15px] text-white font-semibold leading-tight">Vera</span>
              <span className="text-[9px] text-white/40 tracking-[0.2em] uppercase">Intelligence</span>
            </div>
          )}
        </div>

        {/* Routes Section */}
        <div className="flex-1 overflow-y-auto scrollbar-hide py-1">
          <nav className="flex flex-col gap-1">
            {routes.filter((route: any) => {
              if (!session?.user) return true
              const user = session.user
              const role = user.role
              if (role === 'agent' && (route.key === 'overview' || route.key === 'agents' || route.key === 'custom-rules')) return false
              if (route.key === 'knowledge-base' && !userHasPermission(user, P.DOCUMENTS_VIEW)) return false
              if (route.key === 'users' && !userHasAnyPermission(user, [P.ORGANISATION_MANAGE_USERS, P.ROLES_ASSIGN, P.TEAMS_MANAGE])) return false
              if (route.key === 'teams' && !userHasPermission(user, P.TEAMS_MANAGE)) return false
              if (route.key === 'roles' && !userHasPermission(user, P.ROLES_MANAGE)) return false
              if (route.adminOnly && !userHasPermission(user, P.ORGANISATION_VIEW_AUDIT_LOG)) return false
              return true
            }).map((route) => {
              const isActive = currentPath === route.href

              const LinkContent = () => (
                <Link
                  to={route.href}
                  onClick={onItemClick}
                  className={`flex items-center gap-3 rounded-lg p-2.5 text-[13px] font-medium transition-all w-full ${!showLabels ? 'justify-center' : ''} ${isActive
                    ? 'transition-colors bg-indigo-600/10 border border-indigo-500/30 text-indigo-400 hover:bg-indigo-600/20 hover:border-indigo-500/50 shadow-sm'
                    : 'text-white/60 hover:bg-white/8 hover:text-white'
                    }`}
                >
                  <route.icon className="h-[18px] w-[18px] shrink-0" />
                  {showLabels && <span className="whitespace-nowrap">{route.label}</span>}
                </Link>
              )

              if (showLabels) return <LinkContent key={route.key} />

              return (
                <Tooltip
                  key={route.key}
                  content={route.label}
                  placement="right"
                  delay={0}
                  classNames={{
                    content: "bg-[#1e293b] text-white font-medium text-xs py-1.5 px-3 rounded-md shadow-lg"
                  }}
                >
                  <div className="w-full"><LinkContent /></div>
                </Tooltip>
              )
            })}
          </nav>
        </div>

        {/* Quick Actions (only when expanded/mobile) */}
        {showLabels && (
          <div className="px-2 mb-6 space-y-3">
            <div className="h-px bg-white/10 mb-4" />
            <Button
              onPress={() => {
                trackEvent('add_bot_click', { source: 'sidebar' })
                setIsAddBotOpen(true)}}
              className="w-full transition-colors bg-indigo-600/10 border border-indigo-500/30 text-indigo-400 hover:bg-indigo-600/20 hover:border-indigo-500/50 font-medium h-11 rounded-xl hover:shadow-sm shadow-[#5d5fef]/20 transition-all flex items-center justify-center gap-2"
            >
              <Video className="w-[18px] h-[18px]" />
              <span>Add bot to Meet</span>
            </Button>

            <Link
              to="/dashboard/upload-recordings"
              onClick={onItemClick}
              className="w-full border-2 border-dashed border-white/20 rounded-xl bg-white/5 hover:bg-white/10 transition-all p-4 flex flex-col items-center justify-center gap-2 group"
            >
              <Upload className="w-5 h-5 text-white/40 group-hover:text-white/60 transition-colors" />
              <span className="text-[13px] font-medium text-white/60 group-hover:text-white/80">Upload Recordings</span>
            </Link>
          </div>
        )}

        {/* Expand/Collapse Button (desktop only) */}
        {!isMobile && setExpanded && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="flex items-center justify-center p-2 rounded-lg text-white/40 hover:text-white hover:bg-white/8 transition-colors mb-3 mx-auto"
          >
            {expanded ? <ChevronsLeft className="h-4 w-4" /> : <ChevronsRight className="h-4 w-4" />}
          </button>
        )}

        {/* User Account Section */}
        <div className="mt-auto">
          {isPending ? (
            <div className={`flex items-center ${showLabels ? 'gap-3 px-2' : 'justify-center'} border-t border-white/10 pt-3`}>
              <div className="h-8 w-8 rounded-full bg-white/20 animate-pulse shrink-0" />
              {showLabels && (
                <div className="flex flex-col gap-1">
                  <div className="h-3.5 w-24 bg-white/20 rounded animate-pulse" />
                  <div className="h-3 w-16 bg-white/20 rounded animate-pulse" />
                </div>
              )}
            </div>
          ) : session?.user ? (
            <Dropdown placement={isMobile ? "top-start" : "right-end"} classNames={{ content: 'p-0', base: 'rounded-lg' }}>
              <DropdownTrigger>
                <div className={`flex items-center ${showLabels ? 'gap-3 px-2' : 'justify-center'} border-t border-white/10 pt-3 cursor-pointer hover:bg-white/5 transition-colors rounded-lg pb-2`}>
                  <Avatar
                    name={session.user.name || 'User'}
                    src={session.user.image || undefined}
                    size="sm"
                    showFallback
                  />
                  {showLabels && (
                    <div className="flex flex-col overflow-hidden whitespace-nowrap">
                      <span className="truncate text-[13px] font-medium text-white">{session.user.name || session.user.email}</span>
                      <span className="truncate text-[11px] text-white/40">{session.user.tenant?.name || 'Vera Intelligence'}</span>
                    </div>
                  )}
                </div>
              </DropdownTrigger>
              <DropdownMenu
                aria-label="Account actions"
                className="border border-gray-200"
                classNames={{
                  base: "gap-2 rounded-lg min-w-[180px]",
                }}
              >
                <DropdownSection showDivider>
                  <DropdownItem
                    key="my-account"
                    className='[&>span]:font-semibold [&>span]:text-[13px]'
                    onPress={() => trackEvent('profile_menu_clicked', { menu_item: 'my_account', page: 'sidebar' })}
                  >
                    My Account
                  </DropdownItem>
                </DropdownSection>
                <DropdownSection showDivider>
                  <DropdownItem
                    key="settings"
                    startContent={<Settings className="h-4 w-4" />}
                    onPress={() => {
                      trackEvent('profile_menu_clicked', { menu_item: 'settings', page: 'sidebar' });
                      window.location.href = '/dashboard/settings';
                    }}
                    className="text-[13px]"
                  >
                    Settings
                  </DropdownItem>
                </DropdownSection>
                <DropdownItem
                  key="logout"
                  startContent={<LogOut className="h-4 w-4" />}
                  className="text-danger text-[13px]"
                  onPress={() => {
                    trackEvent('profile_menu_clicked', { menu_item: 'logout', page: 'sidebar' });
                    handleSignOut();
                  }}
                >
                  Log Out
                </DropdownItem>
              </DropdownMenu>
            </Dropdown>
          ) : (
            <div className={`flex items-center ${showLabels ? 'gap-3 px-2' : 'justify-center'} border-t border-white/10 pt-3`}>
              <div className="h-8 w-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <span className="text-xs font-medium text-white">?</span>
              </div>
              {showLabels && (
                <div className="flex flex-col overflow-hidden">
                  <span className="truncate text-[13px] font-medium text-white">Not signed in</span>
                </div>
              )}
            </div>
          )}
        </div>

        <AddBotModal isOpen={isAddBotOpen} onClose={() => setIsAddBotOpen(false)} />
      </aside>
    )
  }

  return <>
    <div className={`hidden sm:block fixed left-0 top-0 h-screen ${sidebarWidth} z-40 bg-[#101828] transition-all duration-200`}>
      <SidebarContent isMobile={false} />
    </div>

    {/* Mobile Hamburger Button */}
    <Button
      isIconOnly
      variant="solid"
      aria-label="Toggle menu"
      className="fixed top-4 left-4 z-50 sm:hidden bg-white shadow-md border border-gray-200"
      onPress={() => setIsMobileMenuOpen(true)}
    >
      <Menu className="h-5 w-5" />
    </Button>

    {/* Mobile Drawer */}
    {isMobileMenuOpen && (
      <>
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm sm:hidden transition-opacity"
          onClick={() => setIsMobileMenuOpen(false)}
        />
        <div className="fixed left-0 top-0 z-50 h-screen w-72 sm:hidden shadow-2xl transition-transform duration-300">
          <SidebarContent isMobile={true} />
        </div>
      </>
    )}
  </>
}
