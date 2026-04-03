import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Mail, Lock, User, Moon, Sun, ShieldCheck } from 'lucide-react';
import { AxiosError } from 'axios';
import { motion } from 'framer-motion';
import { authApi } from '../services/api';
import { useThemeStore } from '../store/authStore';

export default function SignupPage() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useThemeStore();
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const getErrorMessage = (error: unknown) => {
    const axiosError = error as AxiosError<{ error?: string }>;
    if (!axiosError.response) {
      return 'Cannot connect to the backend. Start the backend server on http://localhost:5000 and try again.';
    }

    return axiosError.response.data?.error || 'Signup failed';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      await authApi.signup(formData.username, formData.email, formData.password);
      setSuccess('Account created successfully. Redirecting to sign in...');
      window.setTimeout(() => navigate('/signin'), 700);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_82%_10%,#a7f3d0_0%,#d1fae5_22%,#f8fafc_56%)] px-4 py-8 dark:bg-[radial-gradient(circle_at_82%_10%,#0f172a_0%,#020617_58%,#020617_100%)]">
      <div className="absolute -left-20 top-32 h-64 w-64 rounded-full bg-emerald-400/25 blur-3xl" />
      <div className="absolute -right-16 bottom-20 h-64 w-64 rounded-full bg-cyan-400/20 blur-3xl" />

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
          <div className="hidden flex-col justify-between bg-gradient-to-br from-emerald-500 via-cyan-500 to-blue-500 p-8 text-white md:flex">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em]">
                <ShieldCheck size={14} />
                Secure Onboarding
              </div>
              <h1 className="mt-6 text-4xl font-black leading-tight">Create Your Workspace Account</h1>
              <p className="mt-4 text-sm text-cyan-50/95">Set up your team access for scanner workflows, inventory controls, and reporting.</p>
            </div>

            <div className="rounded-2xl bg-black/20 p-4 text-sm">
              <p className="font-semibold">Best Practice</p>
              <p className="mt-2 text-cyan-100">Use a work email and at least 6 characters password for smoother role management.</p>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <div className="mb-8">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">Get started</p>
              <h2 className="mt-2 text-3xl font-black text-slate-900 dark:text-slate-100">Create Account</h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Provision your account and sign in to continue.</p>
            </div>

            {error && (
              <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-900/30 dark:text-rose-200">
                {error}
              </div>
            )}

            {success && (
              <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-900/30 dark:text-emerald-200">
                {success}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="group relative block">
                <span className="pointer-events-none absolute left-11 top-3 text-xs text-slate-500 transition group-focus-within:top-2 group-focus-within:text-[11px] group-focus-within:text-cyan-600 dark:text-slate-400">Username</span>
                <User size={17} className="pointer-events-none absolute left-4 top-3.5 text-slate-400" />
                <input
                  type="text"
                  name="username"
                  value={formData.username}
                  onChange={handleChange}
                  className="field-premium pt-7"
                  autoComplete="username"
                  required
                />
              </label>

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
                  autoComplete="new-password"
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
                {loading ? 'Creating Account...' : 'Create Account'}
              </motion.button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Already have an account?{' '}
              <Link to="/signin" className="font-semibold text-cyan-600 transition hover:text-cyan-700 dark:text-cyan-300 dark:hover:text-cyan-200">
                Sign in
              </Link>
            </p>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
