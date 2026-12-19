import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Eye, EyeOff, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const { login, register, blockedError, setBlockedError } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBlockedError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        navigate('/profiles');
      } else {
        await register(name, email, password);
        navigate('/profiles');
      }
    } catch (err) {
      const data = err.response?.data;
      if (err.response?.status === 403 && data?.code === 'USER_BLOCKED') {
        setBlockedError(data.reason || data.message);
      } else {
        setError(data?.message || 'Authentication failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full bg-[#090d16] flex flex-col justify-between overflow-hidden">
      {/* Original Ambient Mesh Backdrop */}
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_top_left,rgba(99,102,241,0.22),transparent_45%),radial-gradient(circle_at_bottom_right,rgba(6,182,212,0.18),transparent_45%)] pointer-events-none" />
      <div className="fixed inset-0 bg-gradient-to-b from-[#090d16]/70 via-[#0b101b]/85 to-[#06080f] pointer-events-none" />

      {/* Top Logo */}
      <header className="relative z-10 px-6 md:px-14 py-6 flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl overflow-hidden border border-cyan-400/35 shadow-lg shadow-cyan-500/20">
            <img src="/logo.webp" alt="StreamFlix" className="w-full h-full object-cover" />
          </div>
          <span className="text-xl md:text-2xl font-extrabold tracking-tight text-white">
            Stream<span className="text-cyan-400">Flix</span>
          </span>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 bg-white/5 border border-white/10 px-3 py-1.5 rounded-full">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          Personal Media Hub
        </span>
      </header>

      {/* Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-md bg-[#111827]/90 backdrop-blur-xl border border-white/10 rounded-2xl p-8 md:p-10 shadow-2xl">
          <h1 className="text-2xl md:text-3xl font-bold text-white mb-2">
            {mode === 'login' ? 'Welcome back' : 'Create your account'}
          </h1>
          <p className="text-sm text-slate-400 mb-6">
            {mode === 'login'
              ? 'Access your personal watchlist, profiles, and continue watching.'
              : 'Set up your personal profile and media library in seconds.'}
          </p>

          {blockedError && (
            <div className="mb-5 p-4 rounded-lg bg-rose-500/15 border border-rose-500/50 text-rose-200 text-sm flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-white">Account Blocked</p>
                <p className="text-xs text-rose-200/90 mt-0.5">{blockedError}</p>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-5 p-3.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full px-4 py-3 rounded-lg bg-[#0b101b] border border-slate-700 focus:border-cyan-400 text-white text-sm outline-none transition"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-4 py-3 rounded-lg bg-[#0b101b] border border-slate-700 focus:border-cyan-400 text-white text-sm outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-4 py-3 pr-11 rounded-lg bg-[#0b101b] border border-slate-700 focus:border-cyan-400 text-white text-sm outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  title={showPass ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 disabled:opacity-60 text-white font-bold text-sm transition shadow-lg shadow-indigo-500/25 cursor-pointer"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                ? 'Continue to Library'
                : 'Create Account'}
            </button>
          </form>

          {/* Toggle Mode */}
          <div className="mt-6 text-sm text-slate-400">
            {mode === 'login' ? (
              <>
                New here?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className="text-cyan-400 font-semibold hover:underline cursor-pointer"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className="text-cyan-400 font-semibold hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </main>

      <footer className="relative z-10 text-center text-xs text-slate-500 py-5 px-4">
        StreamFlix Personal Media Hub &bull; Independent personal project (not affiliated with any streaming brand)
      </footer>
    </div>
  );
}
