import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Command,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  QrCode,
  Search,
  Sun,
  Warehouse,
  FileBarChart2,
  Shield,
  Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore, useThemeStore } from '../store/authStore';
import CommandPalette from './CommandPalette';

const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, badge: null },
  { label: 'Scanner', path: '/scanner', icon: QrCode, badge: 'Live' },
  { label: 'Inventory', path: '/inventory', icon: Warehouse, badge: null },
  { label: 'Reports', path: '/reports', icon: FileBarChart2, badge: null },
];

const pageTitles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/scanner': 'Scanner Console',
  '/inventory': 'Inventory Workspace',
  '/reports': 'Reports & Insights',
};

export default function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const title = useMemo(() => pageTitles[location.pathname] || 'Cycle Count', [location.pathname]);

  useEffect(() => {
    const onHotKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(true);
      }
    };

    window.addEventListener('keydown', onHotKey);
    return () => window.removeEventListener('keydown', onHotKey);
  }, []);

  useEffect(() => {
    setMobileSidebarOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/signin');
  };

  const initials = (user?.username || 'U').slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-[#060a14] dark:text-slate-100">
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />

      <AnimatePresence>
        {mobileSidebarOpen && (
          <motion.button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            aria-label="Close sidebar overlay"
          />
        )}
      </AnimatePresence>

      <div
        className="relative flex min-h-screen"
        style={{
          ['--sidebar-w' as string]: sidebarCollapsed ? '82px' : '272px',
        }}
      >
        {/* ── Premium Sidebar ── */}
        <aside
          className={[
            'fixed inset-y-0 left-0 z-50 flex -translate-x-full flex-col transition-all duration-300 ease-[cubic-bezier(.4,0,.2,1)] lg:translate-x-0',
            mobileSidebarOpen ? 'translate-x-0' : '',
            sidebarCollapsed ? 'w-[82px]' : 'w-[272px]',
          ].join(' ')}
        >
          {/* Sidebar inner with gradient border effect */}
          <div className="relative flex h-full flex-col overflow-hidden border-r border-slate-200/60 bg-white dark:border-slate-800/60 dark:bg-[#0b1021]">
            {/* Subtle gradient glow at top */}
            <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-gradient-to-b from-cyan-400/20 via-blue-500/10 to-transparent blur-3xl dark:from-cyan-500/15 dark:via-blue-600/8" />

            {/* Logo area */}
            <div className="relative z-10 flex items-center justify-between gap-3 px-5 pb-2 pt-6">
              <Link to="/dashboard" className="flex min-w-0 items-center gap-3">
                <div className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-cyan-400 via-blue-500 to-emerald-400 text-white shadow-lg shadow-cyan-500/25 dark:shadow-cyan-500/20">
                  <QrCode size={19} strokeWidth={2.5} />
                  <div className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-400 dark:border-[#0b1021]" />
                </div>
                {!sidebarCollapsed && (
                  <motion.div
                    className="min-w-0"
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <p className="truncate text-[15px] font-extrabold tracking-tight">Count Pro</p>
                    <p className="truncate text-[11px] font-medium text-slate-400 dark:text-slate-500">Cycle Counter</p>
                  </motion.div>
                )}
              </Link>

              <button
                type="button"
                onClick={() => setSidebarCollapsed((current) => !current)}
                className="hidden h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300 lg:inline-flex"
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {sidebarCollapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
              </button>
            </div>

            {/* Section label */}
            {!sidebarCollapsed && (
              <div className="px-5 pb-1 pt-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-600">
                  Navigation
                </p>
              </div>
            )}

            {/* Nav items */}
            <nav className={`space-y-1 ${sidebarCollapsed ? 'mt-6 px-3' : 'mt-1 px-3'}`}>
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    className={({ isActive }) =>
                      [
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-all duration-200',
                        sidebarCollapsed ? 'justify-center' : '',
                        isActive
                          ? 'bg-gradient-to-r from-cyan-500/10 via-blue-500/10 to-emerald-500/10 text-cyan-600 dark:from-cyan-500/15 dark:via-blue-500/10 dark:to-emerald-500/10 dark:text-cyan-400'
                          : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200',
                      ].join(' ')
                    }
                    title={sidebarCollapsed ? item.label : undefined}
                  >
                    {({ isActive }) => (
                      <>
                        {/* Active indicator bar */}
                        {isActive && (
                          <motion.div
                            layoutId="sidebar-active"
                            className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-cyan-400 to-emerald-400"
                            transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                          />
                        )}
                        <div
                          className={[
                            'grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors duration-200',
                            isActive
                              ? 'bg-gradient-to-br from-cyan-500 to-emerald-500 text-white shadow-md shadow-cyan-500/20'
                              : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:group-hover:bg-slate-700',
                          ].join(' ')}
                        >
                          <Icon size={16} />
                        </div>
                        {!sidebarCollapsed && (
                          <>
                            <span>{item.label}</span>
                            {item.badge && (
                              <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                                {item.badge}
                              </span>
                            )}
                          </>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>

            {/* Spacer + Upgrade card */}
            <div className="mt-auto space-y-3 px-3 pb-3">
              {!sidebarCollapsed && (
                <div className="rounded-xl bg-gradient-to-br from-cyan-500/5 via-blue-500/5 to-emerald-500/5 p-3.5 ring-1 ring-cyan-500/10 dark:from-cyan-500/10 dark:via-blue-500/8 dark:to-emerald-500/8 dark:ring-cyan-500/15">
                  <div className="flex items-center gap-2">
                    <Zap size={14} className="text-cyan-500" />
                    <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-cyan-600 dark:text-cyan-400">Pro Mode</p>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    Real-time scanning with native QR detection engine.
                  </p>
                </div>
              )}

              {/* User profile card */}
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-slate-700 to-slate-900 text-[11px] font-bold text-white dark:from-slate-600 dark:to-slate-800">
                    {initials}
                  </div>
                  {!sidebarCollapsed && (
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold">{user?.username || 'User'}</p>
                      <div className="flex items-center gap-1.5">
                        <Shield size={10} className="text-cyan-500" />
                        <p className="truncate text-[11px] font-medium capitalize text-slate-400">
                          {user?.role || 'scanner'}
                        </p>
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                    title="Logout"
                  >
                    <LogOut size={15} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* ── Main Content Area ── */}
        <div className="flex min-h-screen w-full flex-col lg:pl-[var(--sidebar-w)]">
          <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl dark:border-slate-800/60 dark:bg-[#060a14]/80">
            <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-3 md:px-6">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen((current) => !current)}
                  className="inline-flex rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
                  aria-label="Toggle navigation"
                >
                  <Menu size={18} />
                </button>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Workspace</p>
                  <h1 className="text-lg font-bold tracking-tight md:text-xl">{title}</h1>
                </div>
              </div>

              <div className="flex items-center gap-2 md:gap-2.5">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  className="hidden items-center gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-[13px] text-slate-500 transition hover:border-slate-300 hover:bg-slate-100 md:inline-flex dark:border-slate-700/60 dark:bg-slate-800/60 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:bg-slate-800"
                  title="Open command palette"
                >
                  <Search size={13} />
                  <span className="hidden lg:inline">Search</span>
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold dark:bg-slate-700">
                    <Command size={10} />K
                  </span>
                </button>

                <button
                  type="button"
                  className="relative grid h-9 w-9 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  title="Notifications"
                >
                  <Bell size={17} />
                  <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-cyan-500" />
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                >
                  {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
                </button>
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1600px] flex-1 px-3 pb-8 pt-6 md:px-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="h-full"
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </div>
  );
}
