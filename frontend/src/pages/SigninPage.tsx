import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Mail, Lock, Moon, Sun, Sparkles } from 'lucide-react';
import { AxiosError } from 'axios';
import { motion } from 'framer-motion';
import { authApi } from '../services/api';
import { useAuthStore, useThemeStore } from '../store/authStore';

export default function SigninPage() {
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const getErrorMessage = (error: unknown) => {
    const axiosError = error as AxiosError<{ error?: string }>;
    if (!axiosError.response) {
      return 'Cannot connect to the backend. Start the backend server on http://localhost:5000 and try again.';
    }

    return axiosError.response.data?.error || 'Sign in failed';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await authApi.signin(formData.email, formData.password);
      const { token, user } = response.data;
      login(user, token);
      navigate('/dashboard');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_20%_20%,#a5f3fc_0%,#e0f2fe_28%,#f8fafc_58%)] px-4 py-8 dark:bg-[radial-gradient(circle_at_20%_20%,#0f172a_0%,#020617_55%,#020617_100%)]">
      <div className="absolute -left-24 top-14 h-72 w-72 rounded-full bg-cyan-400/30 blur-3xl" />
      <div className="absolute -right-24 bottom-10 h-72 w-72 rounded-full bg-emerald-400/20 blur-3xl" />

      <div className="relative mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-6xl items-center justify-center">
        <button
          type="button"
          onClick={toggleTheme}
          className="absolute right-2 top-2 inline-flex items-center gap-2 rounded-2xl border border-white/60 bg-white/70 px-3 py-2 text-sm text-slate-600 backdrop-blur transition hover:bg-white dark:border-slate-700 dark:bg-slate-900/75 dark:text-slate-300"
        >
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          {theme === 'light' ? 'Dark' : 'Light'}
        </button>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="grid w-full overflow-hidden rounded-[28px] border border-white/50 bg-white/78 shadow-[0_30px_80px_rgba(2,6,23,0.16)] backdrop-blur-xl dark:border-slate-700/70 dark:bg-slate-900/72 md:grid-cols-2"
        >
          <div className="hidden flex-col justify-between bg-gradient-to-br from-cyan-500 via-sky-500 to-emerald-500 p-8 text-white md:flex">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em]">
                <Sparkles size={14} />
                Premium Suite
              </div>
              <h1 className="mt-6 text-4xl font-black leading-tight">Run Cycle Counts With Precision</h1>
              <p className="mt-4 text-sm text-cyan-50/95">
                Real-time stock intelligence, instant QR workflows, and enterprise-grade reporting.
              </p>
            </div>

            <div className="rounded-2xl bg-black/20 p-4 text-sm">
              <p className="font-semibold">Quick Hint</p>
              <p className="mt-2 text-cyan-100">Press Ctrl+K after login to open command palette and jump anywhere.</p>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <div className="mb-8">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Welcome back</p>
              <h2 className="mt-2 text-3xl font-black text-slate-900 dark:text-slate-100">Sign In</h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Use your account to continue to the dashboard.</p>
            </div>

            {error && (
              <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-900/30 dark:text-rose-200">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="group relative block">
                <span className="pointer-events-none absolute left-11 top-3 text-xs text-slate-500 transition group-focus-within:top-2 group-focus-within:text-[11px] group-focus-within:text-cyan-600 dark:text-slate-400">Email</span>
                <Mail size={17} className="pointer-events-none absolute left-4 top-3.5 text-slate-400" />
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  className="field-premium pt-7"
                  autoComplete="email"
                  required
                />
              </label>

              <label className="group relative block">
                <span className="pointer-events-none absolute left-11 top-3 text-xs text-slate-500 transition group-focus-within:top-2 group-focus-within:text-[11px] group-focus-within:text-cyan-600 dark:text-slate-400">Password</span>
                <Lock size={17} className="pointer-events-none absolute left-4 top-3.5 text-slate-400" />
                <input
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  className="field-premium pt-7"
                  autoComplete="current-password"
                  required
                />
              </label>

              <motion.button
                whileTap={{ scale: 0.985 }}
                whileHover={{ y: -1 }}
                type="submit"
                disabled={loading}
                className="btn-primary mt-2 w-full disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? 'Signing In...' : 'Sign In'}
              </motion.button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Do not have an account?{' '}
              <Link to="/signup" className="font-semibold text-cyan-600 transition hover:text-cyan-700 dark:text-cyan-300 dark:hover:text-cyan-200">
                Create one
              </Link>
            </p>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
