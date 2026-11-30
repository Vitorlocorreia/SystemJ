'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard,
  Users,
  Calendar,
  KanbanSquare,
  UserCog,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Palette,
  ClipboardList,
  DollarSign,
  FileText,
} from 'lucide-react'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useProfile } from '@/lib/hooks/useProfile'
import { cn, getInitials, isFilmmakerProfile, isMolaProfile } from '@/lib/utils'
import GestorNotificationBell from './GestorNotificationBell'

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/semana', label: 'Semana', icon: Calendar },
  { href: '/clientes', label: 'Clientes', icon: Users },
  { href: '/projetos', label: 'Projetos', icon: KanbanSquare },
  { href: '/demandas', label: 'Demandas', icon: ClipboardList },
  { href: '/financeiro', label: 'Financeiro', icon: DollarSign },
  { href: '/equipe', label: 'Equipe', icon: UserCog },
  { href: '/design', label: 'Demandas', icon: Palette },
  { href: '/configuracoes', label: 'Config', icon: Settings },
]

export default function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { profile } = useProfile()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const nomeLower = profile?.nome?.toLowerCase() || ''
  const isFilmmaker = isFilmmakerProfile(profile)
  const isMola = isMolaProfile(profile)
  const isGestor = !isFilmmaker && (profile?.role === 'owner' || profile?.role === 'gestor_equipe' || profile?.role === 'gestor_financeiro' || (nomeLower.includes('mola') || nomeLower.includes('rennan') || nomeLower.includes('renan')))
  const isDesign = profile?.role === 'design_grafico'
  const isRennan = nomeLower.includes('rennan') || nomeLower.includes('renan')

  const visibleItems = navItems.filter(item => {
    if (isDesign) {
      return item.href === '/design' || item.href === '/projetos' || item.href === '/configuracoes'
    }
    if (isFilmmaker) {
      return item.href === '/semana' || item.href === '/demandas' || item.href === '/projetos' || item.href === '/configuracoes'
    }
    if (isMola && item.href === '/financeiro') {
      return false
    }
    if (isGestor) {
      return item.href !== '/design'
    }
    if (isRennan) {
      return item.href === '/semana' || item.href === '/demandas' || item.href === '/projetos' || item.href === '/configuracoes'
    }
    return item.href === '/semana' || item.href === '/demandas' || item.href === '/configuracoes'
  })

  // Close drawer on route change
  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  // Lock body scroll when drawer open
  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [mobileOpen])

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <>
      {/* ── Desktop Sidebar (md+) ── */}
      <aside
        className={cn(
          'hidden md:flex flex-col bg-surface border-r border-border transition-all duration-200 h-screen sticky top-0 shrink-0',
          collapsed ? 'w-16' : 'w-56'
        )}
      >
        {/* Logo */}
        <div className={cn(
          'flex items-center gap-2.5 h-14 px-4 border-b border-border',
          collapsed && 'justify-center px-0'
        )}>
          <div className="w-7 h-7 rounded-md overflow-hidden bg-white flex items-center justify-center shrink-0 border border-white/10">
            <img src="/logo.png" alt="Grupo Jota" className="w-full h-full object-cover" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-text-primary leading-tight tracking-tight truncate">Grupo Jota</p>
              <p className="text-[10px] text-text-secondary leading-tight uppercase tracking-wider">Enterprise</p>
            </div>
          )}
        </div>

        {/* Nav */}
        <nav className="flex-1 px-2.5 py-3 space-y-0.5 overflow-y-auto">
          {visibleItems.map(({ href, label, icon: Icon }) => {
            const isActive = href === '/dashboard'
              ? pathname === '/dashboard'
              : pathname.startsWith(href)

            return (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                className={cn(
                  'flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] font-medium transition-colors duration-150',
                  collapsed && 'justify-center px-0',
                  isActive
                    ? 'text-text-primary bg-surface-elevated border border-border/80'
                    : 'text-text-secondary border border-transparent hover:text-text-primary hover:bg-surface-elevated/60'
                )}
              >
                <Icon
                  size={16}
                  className={cn('shrink-0', isActive ? 'text-text-primary' : 'text-text-secondary')}
                />
                {!collapsed && <span className="truncate">{label}</span>}
              </Link>
            )
          })}
        </nav>

        {/* User + collapse */}
        <div className="border-t border-border p-2.5 space-y-0.5">
          {/* User info */}
          {profile && (
            <div className={cn(
              'flex items-center gap-2.5 px-2 py-2 rounded-md',
              collapsed && 'justify-center'
            )}>
              <div className="w-7 h-7 rounded-full bg-surface-elevated border border-border flex items-center justify-center shrink-0 overflow-hidden">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.nome}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-text-primary text-[10px] font-semibold">
                    {getInitials(profile.nome)}
                  </span>
                )}
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="text-xs font-medium text-text-primary truncate">{profile.nome}</p>
                  <p className="text-[10px] text-text-secondary truncate capitalize">
                    {profile.cargo || (profile.role === 'owner' ? 'Owner' : profile.role?.replace(/_/g, ' '))}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Logout */}
          <button
            onClick={handleLogout}
            title={collapsed ? 'Sair' : undefined}
            className={cn(
              'flex items-center gap-2.5 w-full px-2.5 py-2 rounded-md text-xs font-medium text-text-secondary',
              'hover:text-danger hover:bg-danger/10 transition-colors duration-150',
              collapsed && 'justify-center'
            )}
          >
            <LogOut size={15} />
            {!collapsed && 'Sair'}
          </button>

          {/* Collapse toggle */}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className={cn(
              'flex items-center gap-2.5 w-full px-2.5 py-2 rounded-md text-xs font-medium text-text-secondary',
              'hover:text-text-primary hover:bg-surface-elevated transition-colors duration-150',
              collapsed && 'justify-center'
            )}
          >
            {collapsed ? <ChevronRight size={15} /> : <><ChevronLeft size={15} /><span>Recolher</span></>}
          </button>
        </div>
      </aside>

      {/* ── Mobile: Fixed Top Header (< md) ── */}
      <header className="md:hidden fixed top-0 left-0 right-0 z-50 h-14 bg-surface border-b border-border flex items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md overflow-hidden bg-white flex items-center justify-center shrink-0 border border-white/10">
            <img src="/logo.png" alt="Grupo Jota" className="w-full h-full object-cover" />
          </div>
          <div>
            <p className="font-display text-sm font-bold text-text-primary leading-tight">Grupo Jota</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <GestorNotificationBell />
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-elevated transition-colors"
            aria-label="Abrir menu"
          >
            <Menu size={22} />
          </button>
        </div>
      </header>

      {/* ── Mobile Drawer Overlay ── */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* ── Mobile Drawer Panel ── */}
      <div
        className={cn(
          'md:hidden fixed top-0 left-0 h-full w-72 z-[70] bg-surface border-r border-border flex flex-col',
          'transition-transform duration-300 ease-in-out',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Drawer header */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md overflow-hidden bg-white flex items-center justify-center shrink-0 border border-white/10">
              <img src="/logo.png" alt="Grupo Jota" className="w-full h-full object-cover" />
            </div>
            <p className="font-display text-sm font-bold text-text-primary">Grupo Jota</p>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-elevated transition-colors"
            aria-label="Fechar menu"
          >
            <X size={18} />
          </button>
        </div>

        {/* User info in drawer */}
        {profile && (
          <div className="flex items-center gap-3 px-4 py-4 border-b border-border">
            <div className="w-9 h-9 rounded-full bg-surface-elevated border border-border flex items-center justify-center shrink-0 overflow-hidden">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.nome}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-text-primary text-xs font-semibold">
                  {getInitials(profile.nome)}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text-primary truncate">{profile.nome}</p>
              <p className="text-[11px] text-text-secondary truncate capitalize">
                {profile.cargo || (profile.role === 'owner' ? 'Owner' : profile.role?.replace(/_/g, ' '))}
              </p>
            </div>
          </div>
        )}

        {/* Nav items */}
        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
          {visibleItems.map(({ href, label, icon: Icon }) => {
            const isActive = href === '/dashboard'
              ? pathname === '/dashboard'
              : pathname.startsWith(href)

            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors duration-150',
                  isActive
                    ? 'text-text-primary bg-surface-elevated border border-border/80'
                    : 'text-text-secondary border border-transparent hover:text-text-primary hover:bg-surface-elevated/60'
                )}
              >
                <Icon
                  size={17}
                  className={cn(isActive ? 'text-text-primary' : 'text-text-secondary')}
                />
                {label}
              </Link>
            )
          })}
        </nav>

        {/* Drawer footer */}
        <div className="border-t border-border p-3">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-3 py-3 rounded-lg text-sm text-text-secondary hover:text-danger hover:bg-danger/10 transition-all duration-150"
          >
            <LogOut size={18} />
            Sair da conta
          </button>
        </div>
      </div>
    </>
  )
}
