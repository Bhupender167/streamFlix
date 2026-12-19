import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, ShieldCheck, Edit3, Check } from 'lucide-react';
import api from '../utils/api';
import { getUsernameAvatarUrl, getInitialsFallbackAvatar } from '../utils/avatar';
import { useAuth } from '../context/AuthContext';

export default function ProfilesPage() {
  const { user, setUser, selectProfile } = useAuth();
  const navigate = useNavigate();

  const [managing, setManaging] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [isKids, setIsKids] = useState(false);
  const [error, setError] = useState('');

  const handleSelect = (profile) => {
    if (managing) return;
    selectProfile(profile);
    navigate('/');
  };

  const handleAddProfile = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.post('/auth/profiles', { name: newName, isKids });
      setUser(data.user);
      setNewName('');
      setIsKids(false);
      setAdding(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not add profile.');
    }
  };

  const handleDeleteProfile = async (profileId) => {
    try {
      const { data } = await api.delete(`/auth/profiles/${profileId}`);
      setUser(data.user);
    } catch (err) {
      setError(err.response?.data?.message || 'Cannot delete profile.');
    }
  };

  return (
    <div className="min-h-screen bg-[#070a12] flex flex-col items-center justify-center px-4 pt-20 pb-12">
      <h1 className="font-display text-3xl sm:text-5xl font-bold text-white mb-10 text-center">
        Select a Profile
      </h1>

      {error && (
        <p className="mb-5 text-sm text-rose-200 bg-rose-500/15 px-4 py-2 rounded-xl border border-rose-500/40">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-center gap-6 md:gap-8 max-w-4xl">
        {(user?.profiles || []).map((profile) => (
          <div key={profile._id} className="group flex flex-col items-center gap-3 relative">
            <button
              onClick={() => handleSelect(profile)}
              aria-label={`Select profile ${profile.name}`}
              className={`relative w-28 h-28 sm:w-36 sm:h-36 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                managing
                  ? 'border-zinc-500 opacity-75'
                  : 'border-transparent group-hover:border-white group-hover:scale-105'
              }`}
            >
              <img
                src={getUsernameAvatarUrl(profile.name, profile.avatar)}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = getInitialsFallbackAvatar(profile.name);
                }}
                alt={profile.name}
                className="w-full h-full object-cover bg-slate-900"
              />
              {profile.isKids && (
                <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 text-[10px] font-extrabold bg-amber-400 text-black rounded">
                  KIDS
                </span>
              )}
            </button>

            {managing && (user?.profiles?.length || 0) > 1 && (
              <button
                onClick={() => handleDeleteProfile(profile._id)}
                className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-lg hover:scale-110 transition cursor-pointer"
                title="Delete profile"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <span className="text-sm sm:text-base text-zinc-400 group-hover:text-white font-medium transition">
              {profile.name}
            </span>
          </div>
        ))}

        {(user?.profiles?.length || 0) < 5 && (
          <button
            onClick={() => setAdding(true)}
            className="group flex flex-col items-center gap-3 cursor-pointer"
          >
            <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-lg border-2 border-dashed border-zinc-700 group-hover:border-white bg-zinc-900/50 flex items-center justify-center transition">
              <Plus className="w-12 h-12 text-zinc-500 group-hover:text-white transition" />
            </div>
            <span className="text-sm sm:text-base text-zinc-400 group-hover:text-white font-medium">
              Add Profile
            </span>
          </button>
        )}
      </div>

      {adding && (
        <form
          onSubmit={handleAddProfile}
          className="mt-8 w-full max-w-sm bg-[#0d1322] border border-white/15 rounded-2xl p-5 space-y-4"
        >
          <h2 className="text-lg font-bold text-white">New Profile</h2>
          <div className="flex items-center gap-3">
            <img
              src={getUsernameAvatarUrl(newName.trim() || 'New Profile')}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = getInitialsFallbackAvatar(newName.trim() || 'New Profile');
              }}
              alt="Avatar preview"
              className="w-12 h-12 rounded-xl object-cover border border-white/20 bg-slate-900 shrink-0"
            />
            <input
              type="text"
              required
              maxLength={30}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Profile Name"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#070a12] border border-slate-700 text-white text-sm outline-none focus:border-cyan-400"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isKids}
              onChange={(e) => setIsKids(e.target.checked)}
              className="accent-cyan-400"
            />
            Kids Profile
          </label>
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="px-4 py-2 rounded-lg bg-slate-800 text-sm text-white hover:bg-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-indigo-500 to-cyan-500 text-sm font-semibold text-white hover:from-indigo-400 hover:to-cyan-400 cursor-pointer"
            >
              Save Profile
            </button>
          </div>
        </form>
      )}

      <div className="mt-12 flex flex-wrap items-center justify-center gap-4">
        <button
          onClick={() => setManaging((m) => !m)}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl border border-slate-600 text-slate-300 hover:border-white hover:text-white text-sm tracking-wider uppercase transition cursor-pointer"
        >
          {managing ? (
            <>
              <Check className="w-4 h-4" /> Done
            </>
          ) : (
            <>
              <Edit3 className="w-4 h-4" /> Manage Profiles
            </>
          )}
        </button>

        {user?.role === 'admin' && (
          <button
            onClick={() => navigate('/admin')}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-500/20 border border-indigo-400/50 text-indigo-300 hover:bg-indigo-500 hover:text-white text-sm tracking-wider uppercase font-semibold transition cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" /> Admin Dashboard
          </button>
        )}
      </div>
    </div>
  );
}
