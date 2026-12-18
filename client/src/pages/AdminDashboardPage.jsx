import { useEffect, useState, useCallback } from 'react';
import {
  Users,
  ShieldAlert,
  ShieldCheck,
  Activity,
  Film,
  Tv,
  Search,
  Ban,
  CheckCircle2,
  Trash2,
  History,
  X,
  TrendingUp,
  BarChart3,
  Crown,
} from 'lucide-react';
import api, { getPosterUrl } from '../utils/api';
import { getUsernameAvatarUrl, getInitialsFallbackAvatar } from '../utils/avatar';
import { useAuth } from '../context/AuthContext';
import Spinner from '../components/Spinner';

export default function AdminDashboardPage() {
  const { user: currentUser } = useAuth();
  const [tab, setTab] = useState('analytics');
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userSearch, setUserSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Block modal state
  const [blockModalUser, setBlockModalUser] = useState(null);
  const [blockReason, setBlockReason] = useState('');

  // User watch history inspection drawer
  const [inspectData, setInspectData] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadAnalytics = useCallback(async () => {
    const { data } = await api.get('/admin/analytics');
    setAnalytics(data);
  }, []);

  const loadUsers = useCallback(async () => {
    const { data } = await api.get('/admin/users', {
      params: { search: userSearch, status: statusFilter },
    });
    setUsers(data.users || []);
  }, [userSearch, statusFilter]);

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        await Promise.all([loadAnalytics(), loadUsers()]);
      } catch (err) {
        console.error('Admin load error:', err);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadUsers().catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [userSearch, statusFilter, loadUsers]);

  const handleToggleBlock = async (targetUser, shouldBlock, reason = '') => {
    try {
      const { data } = await api.patch(`/admin/users/${targetUser._id}/block`, {
        isBlocked: shouldBlock,
        reason,
      });
      showToast(data.message);
      setBlockModalUser(null);
      setBlockReason('');
      await Promise.all([loadUsers(), loadAnalytics()]);
    } catch (err) {
      showToast(err.response?.data?.message || 'Action failed');
    }
  };

  const handleRoleToggle = async (targetUser) => {
    const nextRole = targetUser.role === 'admin' ? 'user' : 'admin';
    try {
      const { data } = await api.patch(`/admin/users/${targetUser._id}/role`, { role: nextRole });
      showToast(data.message);
      await loadUsers();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update role');
    }
  };

  const handleDeleteUser = async (targetUser) => {
    if (!window.confirm(`Permanently delete ${targetUser.name} (${targetUser.email})?`)) return;
    try {
      await api.delete(`/admin/users/${targetUser._id}`);
      showToast(`Deleted user ${targetUser.email}`);
      await Promise.all([loadUsers(), loadAnalytics()]);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete user');
    }
  };

  const handleInspectHistory = async (targetUser) => {
    try {
      const { data } = await api.get(`/admin/users/${targetUser._id}/history`);
      setInspectData(data);
    } catch {
      showToast('Failed to load user watch history');
    }
  };

  const summary = analytics?.summary || {};
  const maxDailyWatches = Math.max(
    1,
    ...(analytics?.dailyActivity || []).map((d) => d.watches)
  );
  const maxGenreCount = Math.max(
    1,
    ...(analytics?.genreBreakdown || []).map((g) => g.count)
  );

  return (
    <div className="min-h-screen bg-[#070a12] pt-24 pb-16 px-4 md:px-10 max-w-[1550px] mx-auto">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 px-5 py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white text-sm font-semibold shadow-2xl">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 text-cyan-400 mb-1">
            <ShieldCheck className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-widest">
              StreamFlix Control Center
            </span>
          </div>
          <h1 className="font-display text-3xl font-bold text-white">Admin Dashboard</h1>
          <p className="text-sm text-slate-400 mt-1">
            Monitor streaming analytics, inspect watch logs, and block or manage users in real time.
          </p>
        </div>

        <div className="w-full md:w-auto grid grid-cols-2 md:flex items-center gap-2 bg-[#0d1322] p-1 rounded-xl border border-white/10">
          <button
            onClick={() => setTab('analytics')}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
              tab === 'analytics'
                ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Analytics
          </button>
          <button
            onClick={() => setTab('users')}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
              tab === 'users'
                ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            Users ({summary.totalUsers || users.length})
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-[#0d1322] border border-white/10 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Users</span>
            <Users className="w-5 h-5 text-cyan-400" />
          </div>
          <p className="text-3xl font-bold text-white">{summary.totalUsers ?? '—'}</p>
          <p className="text-xs text-slate-400 mt-1">
            <span className="text-emerald-400 font-semibold">{summary.activeUsers ?? 0} active</span>
            {' • '}
            <span className="text-slate-300">+{summary.newUsersLast7Days ?? 0} this week</span>
          </p>
        </div>

        <div className="bg-[#0d1322] border border-white/10 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Blocked Accounts</span>
            <ShieldAlert className="w-5 h-5 text-rose-400" />
          </div>
          <p className="text-3xl font-bold text-white">{summary.blockedUsers ?? '—'}</p>
          <p className="text-xs text-slate-400 mt-1">
            Immediately restricted from login &amp; playback
          </p>
        </div>

        <div className="bg-[#0d1322] border border-white/10 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Streams</span>
            <Activity className="w-5 h-5 text-emerald-400" />
          </div>
          <p className="text-3xl font-bold text-white">{summary.totalWatchEvents ?? '—'}</p>
          <p className="text-xs text-slate-400 mt-1">
            <span className="text-emerald-400 font-semibold">{summary.watchesLast7Days ?? 0}</span> in last 7 days
          </p>
        </div>

        <div className="bg-[#0d1322] border border-white/10 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Catalog Mix</span>
            <TrendingUp className="w-5 h-5 text-amber-400" />
          </div>
          <p className="text-3xl font-bold text-white">{summary.uniqueTitlesWatched ?? '—'} titles</p>
          <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <Film className="w-3.5 h-3.5 text-slate-300" /> {summary.moviesWatchedCount ?? 0} movies
            </span>
            <span className="inline-flex items-center gap-1">
              <Tv className="w-3.5 h-3.5 text-slate-300" /> {summary.tvWatchedCount ?? 0} TV
            </span>
            <span>{summary.animeWatchedCount ?? 0} Anime</span>
          </p>
        </div>
      </div>

      {loading ? (
        <Spinner className="py-24" />
      ) : tab === 'analytics' ? (
        <div className="space-y-6">
          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* 14-day Watch Activity Bar Chart */}
            <div className="lg:col-span-2 bg-[#0d1322] border border-white/10 rounded-2xl p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-lg font-bold text-white">14-Day Streaming Activity</h2>
                  <p className="text-xs text-slate-400">Daily play events recorded across all users</p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-cyan-500/15 text-cyan-300">
                  Live MongoDB Data
                </span>
              </div>

              <div className="h-48 sm:h-56 flex items-end gap-1 sm:gap-2 pt-4">
                {(analytics?.dailyActivity || []).map((day) => {
                  const heightPct = Math.max(6, Math.round((day.watches / maxDailyWatches) * 100));
                  return (
                    <div
                      key={day.date}
                      className="flex-1 flex flex-col items-center justify-end h-full group"
                    >
                      <span className="text-[10px] sm:text-[11px] font-bold text-white opacity-0 group-hover:opacity-100 transition mb-1">
                        {day.watches}
                      </span>
                      <div
                        style={{ height: `${heightPct}%` }}
                        className="w-full max-w-[34px] rounded-t bg-gradient-to-t from-indigo-600 to-cyan-400 group-hover:from-indigo-500 group-hover:to-cyan-300 transition-all"
                        title={`${day.label}: ${day.watches} watches, ${day.signups} signups`}
                      />
                      <span className="text-[9px] sm:text-[10px] text-slate-500 mt-2 truncate max-w-full">
                        {day.label.split(' ')[1]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Genres Breakdown */}
            <div className="bg-[#0d1322] border border-white/10 rounded-2xl p-6">
              <h2 className="text-lg font-bold text-white mb-1">Popular Genres</h2>
              <p className="text-xs text-slate-400 mb-5">Most streamed categories</p>

              <div className="space-y-3.5">
                {(analytics?.genreBreakdown || []).length === 0 ? (
                  <p className="text-sm text-slate-500">No genre data recorded yet.</p>
                ) : (
                  analytics.genreBreakdown.map((g) => (
                    <div key={g.genre}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-slate-200">{g.genre}</span>
                        <span className="text-slate-400">{g.count} plays</span>
                      </div>
                      <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 rounded-full"
                          style={{ width: `${Math.round((g.count / maxGenreCount) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Bottom Row: Top Watched Titles + Recent Watch Events */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Titles */}
            <div className="bg-[#0d1322] border border-white/10 rounded-2xl p-6">
              <h2 className="text-lg font-bold text-white mb-4">Top Watched Movies &amp; Series</h2>
              <div className="space-y-3">
                {(analytics?.topTitles || []).map((item, idx) => (
                  <div
                    key={`${item.mediaType}-${item.tmdbId}`}
                    className="flex items-center gap-3.5 p-2.5 rounded-xl bg-white/[0.02] border border-white/5"
                  >
                    <span className="w-6 text-center font-display text-2xl text-slate-400">
                      {idx + 1}
                    </span>
                    <img
                      src={getPosterUrl(item.posterPath, 'w154')}
                      alt={item.title}
                      className="w-11 h-16 rounded-lg object-cover bg-slate-800 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-white truncate">{item.title}</p>
                      <p className="text-xs text-slate-400">
                        {item.mediaType === 'anime'
                          ? 'Anime'
                          : item.mediaType === 'tv'
                          ? 'TV Series'
                          : 'Movie'}{' '}
                        &bull; {item.uniqueViewers} viewer{item.uniqueViewers !== 1 ? 's' : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-emerald-400">{item.watchCount}</p>
                      <p className="text-[11px] text-slate-500">streams</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Recent Watch Events */}
            <div className="bg-[#0d1322] border border-white/10 rounded-2xl p-6">
              <h2 className="text-lg font-bold text-white mb-4">Recent Platform Watch Log</h2>
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {(analytics?.recentEvents || []).map((ev) => (
                  <div
                    key={ev._id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.02] border border-white/5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">
                        {ev.title}{' '}
                        {ev.mediaType === 'anime' ? (
                          <span className="text-purple-400">
                            (Anime{ev.episode ? ` • Ep ${ev.episode}` : ''})
                          </span>
                        ) : ev.mediaType === 'tv' && ev.season ? (
                          <span className="text-cyan-400">
                            (S{ev.season}:E{ev.episode})
                          </span>
                        ) : null}
                      </p>
                      <p className="text-zinc-400 truncate mt-0.5">
                        {ev.userName} ({ev.userEmail})
                        {ev.userBlocked && (
                          <span className="ml-2 px-1.5 py-0.5 bg-red-500/20 text-red-400 rounded text-[10px]">
                            BLOCKED
                          </span>
                        )}
                      </p>
                    </div>
                    <span className="text-zinc-500 shrink-0">
                      {new Date(ev.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* USERS MANAGEMENT TAB */
        <div className="bg-[#0d1322] border border-white/10 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users by name or email..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-[#070a12] border border-white/10 focus:border-cyan-400 text-sm text-white outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              {['all', 'active', 'blocked'].map((status) => (
                <button
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                    statusFilter === status
                      ? 'bg-white text-black'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Card View (< md) */}
          <div className="md:hidden divide-y divide-white/10">
            {users.map((u) => {
              const isSelf = u._id === currentUser?._id;
              return (
                <div key={u._id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={getUsernameAvatarUrl(u.name, u.avatar)}
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = getInitialsFallbackAvatar(u.name);
                        }}
                        alt={u.name}
                        className="w-10 h-10 rounded object-cover border border-white/10 shrink-0 bg-slate-900"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">
                          {u.name} {isSelf && <span className="text-xs text-zinc-400">(You)</span>}
                        </p>
                        <p className="text-xs text-zinc-400 truncate">{u.email}</p>
                      </div>
                    </div>

                    {u.isBlocked ? (
                      <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/15 text-red-400 border border-red-500/30">
                        <Ban className="w-3 h-3" /> Blocked
                      </span>
                    ) : (
                      <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        <CheckCircle2 className="w-3 h-3" /> Active
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                    <span className="uppercase font-semibold text-zinc-200">{u.role}</span>
                    <span>&bull; {u.watchCount} streams</span>
                    <span>&bull; Joined {new Date(u.createdAt).toLocaleDateString()}</span>
                  </div>

                  {u.isBlocked && u.blockedReason && (
                    <p className="text-xs text-red-300/80 bg-red-500/10 px-2.5 py-1.5 rounded">
                      Reason: {u.blockedReason}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      onClick={() => handleInspectHistory(u)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" /> History
                    </button>

                    {!isSelf && (
                      <>
                        {u.isBlocked ? (
                          <button
                            onClick={() => handleToggleBlock(u, false)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-600 text-xs font-semibold text-white cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Unblock
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setBlockModalUser(u);
                              setBlockReason('');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 text-xs font-semibold text-white cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" /> Block
                          </button>
                        )}
                        <button
                          onClick={() => handleRoleToggle(u)}
                          className="px-2.5 py-1.5 rounded bg-zinc-800 text-xs text-zinc-300 cursor-pointer"
                        >
                          {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                        </button>
                        <button
                          onClick={() => handleDeleteUser(u)}
                          className="p-1.5 rounded bg-zinc-800 text-zinc-400 hover:text-red-400 cursor-pointer"
                          title="Delete User"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-black/40 text-xs uppercase text-zinc-400 border-b border-white/10">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Streams</th>
                  <th className="px-3 py-3">Joined</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {users.map((u) => {
                  const isSelf = u._id === currentUser?._id;
                  return (
                    <tr key={u._id} className="hover:bg-white/[0.02] transition">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={getUsernameAvatarUrl(u.name, u.avatar)}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = getInitialsFallbackAvatar(u.name);
                            }}
                            alt={u.name}
                            className="w-9 h-9 rounded object-cover border border-white/10 shrink-0 bg-slate-900"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">
                              {u.name} {isSelf && <span className="text-xs text-zinc-400">(You)</span>}
                            </p>
                            <p className="text-xs text-zinc-400 truncate">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-semibold ${
                            u.role === 'admin'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {u.role === 'admin' && <Crown className="w-3 h-3" />}
                          {u.role}
                        </span>
                      </td>
                      <td className="px-3 py-3.5">
                        {u.isBlocked ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-500/15 text-red-400 border border-red-500/30">
                              <Ban className="w-3 h-3" /> Blocked
                            </span>
                            {u.blockedReason && (
                              <p className="text-[11px] text-zinc-500 mt-1 max-w-[170px] truncate">
                                {u.blockedReason}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <CheckCircle2 className="w-3 h-3" /> Active
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-zinc-300 font-medium whitespace-nowrap">{u.watchCount}</td>
                      <td className="px-3 py-3.5 text-xs text-zinc-400 whitespace-nowrap">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleInspectHistory(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 transition cursor-pointer"
                            title="View Watch History"
                          >
                            <History className="w-3.5 h-3.5" />
                            History
                          </button>

                          {!isSelf && (
                            <>
                              {u.isBlocked ? (
                                <button
                                  onClick={() => handleToggleBlock(u, false)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Unblock
                                </button>
                              ) : (
                                <button
                                  onClick={() => {
                                    setBlockModalUser(u);
                                    setBlockReason('');
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  Block
                                </button>
                              )}

                              <button
                                onClick={() => handleRoleToggle(u)}
                                className="px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-300 transition cursor-pointer"
                                title="Toggle Admin Role"
                              >
                                {u.role === 'admin' ? 'Demote' : 'Make Admin'}
                              </button>

                              <button
                                onClick={() => handleDeleteUser(u)}
                                className="p-1.5 rounded bg-zinc-800 hover:bg-red-950 text-zinc-400 hover:text-red-400 transition cursor-pointer"
                                title="Delete User"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Block User Reason Modal */}
      {blockModalUser && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#0d1322] border border-white/15 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Ban className="w-5 h-5 text-rose-400" />
                Block User Account
              </h3>
              <button
                onClick={() => setBlockModalUser(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-300">
              Blocking <strong>{blockModalUser.name}</strong> ({blockModalUser.email}) will
              immediately revoke their session and prevent them from signing in.
            </p>
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Reason for blocking (shown to user)
              </label>
              <input
                type="text"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="e.g. Policy violation or unauthorized sharing"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070a12] border border-slate-700 text-sm text-white outline-none focus:border-cyan-400"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setBlockModalUser(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-sm text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleToggleBlock(blockModalUser, true, blockReason)}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white cursor-pointer"
              >
                Confirm Block
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inspect User Watch History Modal */}
      {inspectData && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#0d1322] border border-white/15 rounded-2xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="p-5 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">
                  {inspectData.user?.name}&apos;s Watch History
                </h3>
                <p className="text-xs text-zinc-400">{inspectData.user?.email}</p>
              </div>
              <button
                onClick={() => setInspectData(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {inspectData.history?.length === 0 ? (
                <p className="text-sm text-zinc-400 py-8 text-center">
                  This user has no recorded watch history.
                </p>
              ) : (
                inspectData.history.map((item) => (
                  <div
                    key={item._id}
                    className="flex items-center gap-3.5 p-3 rounded-lg bg-black/30 border border-white/5"
                  >
                    <img
                      src={getPosterUrl(item.posterPath, 'w154')}
                      alt={item.title}
                      className="w-11 h-16 rounded object-cover bg-zinc-800 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-white truncate">{item.title}</p>
                      <p className="text-xs text-zinc-400">
                        {item.mediaType === 'anime'
                          ? `Anime • Ep ${item.episode}`
                          : item.mediaType === 'tv'
                          ? `Series • S${item.season}:E${item.episode}`
                          : 'Movie'}{' '}
                        &bull; {item.progressPercent}% watched
                      </p>
                    </div>
                    <span className="text-xs text-zinc-500 shrink-0">
                      {new Date(item.watchedAt).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
