import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Eye, EyeOff } from 'lucide-react';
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
    <div className="relative min-h-screen w-full bg-black flex flex-col justify-between">
      {/* Cinematic Backdrop */}
      <div
        className="fixed inset-0 bg-cover bg-center opacity-45"
        style={{
          backgroundImage:
            'url("https://image.tmdb.org/t/p/original/56v2KjBlU4XaOv9rVYEQypROD7P.jpg")',
        }}
      />
      <div className="fixed inset-0 bg-gradient-to-b from-black/80 via-black/60 to-black" />

      {/* Top Logo */}
      <header className="relative z-10 px-6 md:px-14 py-6">
        <span className="font-display text-4xl md:text-5xl text-[#E50914] tracking-wider">
          STREAMFLIX
        </span>
      </header>

      {/* Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-md bg-black/80 backdrop-blur-xl border border-white/10 rounded-xl p-8 md:p-10 shadow-2xl">
          <h1 className="text-3xl font-bold text-white mb-2">
            {mode === 'login' ? 'Sign In' : 'Create Account'}
          </h1>
          <p className="text-sm text-zinc-400 mb-6">
            {mode === 'login'
              ? 'Unlimited movies, series, and personalized watch history.'
              : 'Start streaming in seconds with your own StreamFlix profile.'}
          </p>

          {blockedError && (
            <div className="mb-5 p-4 rounded-lg bg-[#E50914]/15 border border-[#E50914]/60 text-red-200 text-sm flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#E50914] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-white">Account Blocked</p>
                <p className="text-xs text-red-200/90 mt-0.5">{blockedError}</p>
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
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full px-4 py-3 rounded bg-zinc-900 border border-zinc-700 focus:border-[#E50914] text-white text-sm outline-none transition"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-4 py-3 rounded bg-zinc-900 border border-zinc-700 focus:border-[#E50914] text-white text-sm outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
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
                  className="w-full px-4 py-3 pr-11 rounded bg-zinc-900 border border-zinc-700 focus:border-[#E50914] text-white text-sm outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 rounded bg-[#E50914] hover:bg-[#f6121d] disabled:opacity-60 text-white font-bold text-sm transition shadow-lg shadow-[#E50914]/25 cursor-pointer"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                ? 'Sign In'
                : 'Sign Up & Start Watching'}
            </button>
          </form>

          {/* Toggle Mode */}
          <div className="mt-6 text-sm text-zinc-400">
            {mode === 'login' ? (
              <>
                New to StreamFlix?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className="text-white font-semibold hover:underline cursor-pointer"
                >
                  Sign up now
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
                  className="text-white font-semibold hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </main>

      <footer className="relative z-10 text-center text-xs text-zinc-500 py-5">
        StreamFlix &bull; Movies &amp; TV Series Streaming
      </footer>
    </div>
  );
}
