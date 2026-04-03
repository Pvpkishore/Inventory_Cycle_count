import { AnimatePresence, motion } from 'framer-motion';
import { Command, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

type CommandItem = {
  id: string;
  label: string;
  hint: string;
  path: string;
  keywords: string[];
};

const COMMANDS: CommandItem[] = [
  { id: 'dashboard', label: 'Open Dashboard', hint: 'Overview and KPIs', path: '/dashboard', keywords: ['home', 'kpi', 'overview'] },
  { id: 'scanner', label: 'Open Scanner', hint: 'Scan batch and stock QR', path: '/scanner', keywords: ['scan', 'qr', 'camera', 'count'] },
  { id: 'inventory', label: 'Open Inventory', hint: 'Upload and manage inventory', path: '/inventory', keywords: ['upload', 'excel', 'stock', 'items'] },
  { id: 'reports', label: 'Open Reports', hint: 'Variance and exports', path: '/reports', keywords: ['report', 'variance', 'export', 'summary'] },
];

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export default function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }

    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const next = query.trim().toLowerCase();
    if (!next) return COMMANDS;

    return COMMANDS.filter((item) => {
      const combined = [item.label, item.hint, ...item.keywords].join(' ').toLowerCase();
      return combined.includes(next);
    });
  }, [query]);

  const runCommand = (path: string) => {
    navigate(path);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            className="fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-sm"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            aria-label="Close command palette overlay"
          />

          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -24, scale: 0.98 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="fixed left-1/2 top-[12vh] z-[101] w-[94vw] max-w-2xl -translate-x-1/2 overflow-hidden rounded-2xl border border-white/30 bg-white/90 shadow-[0_30px_100px_rgba(15,23,42,0.25)] backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/85"
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
          >
            <div className="flex items-center gap-3 border-b border-slate-200/70 px-4 py-3 dark:border-slate-700/70">
              <Search size={18} className="text-slate-500" />
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search commands..."
                className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700/70 dark:hover:text-slate-200"
                aria-label="Close command palette"
              >
                <X size={16} />
              </button>
            </div>

            <div className="max-h-[50vh] overflow-auto p-2">
              {filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-300">
                  No results found. Try "scanner", "inventory", or "reports".
                </div>
              ) : (
                filtered.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => runCommand(item.path)}
                    className="group flex w-full items-center justify-between rounded-xl px-3 py-3 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{item.label}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{item.hint}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-500 transition group-hover:bg-white dark:bg-slate-700 dark:text-slate-300 dark:group-hover:bg-slate-600">
                      <Command size={12} />
                      Enter
                    </span>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
