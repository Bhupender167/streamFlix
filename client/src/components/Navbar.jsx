import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Search,
  X,
  ShieldCheck,
  LogOut,
  Users,
  History,
  Bookmark,
  ChevronDown,
  Menu,
  Home,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getUsernameAvatarUrl, getInitialsFallbackAvatar } from '../utils/avatar';

export default function Navbar() {
  const { user, activeProfile, logout } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const dropdownRef = useRef(null);
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 30);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setMobileNav(false);
    setMenuOpen(false);
  }, [location.pathname]);

  const navLinkClass = ({ isActive }) =>
    `px-3 py-1.5 rounded-full text-xs xl:text-sm font-medium transition-all ${
      isActive
        ? 'bg-white/12 text-cyan-300 font-semibold border border-white/10 shadow-sm'
        : 'text-slate-300 hover:text-white hover:bg-white/5'
    }`;

  const mobileNavLinkClass = ({ isActive }) =>
    `block px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
      isActive
        ? 'bg-cyan-500/15 text-cyan-300 font-semibold border border-cyan-500/20'
        : 'text-slate-300 hover:bg-white/5 hover:text-white'
    }`;

  const isHome = location.pathname === '/';
  const isSearchPage = location.pathname === '/search';

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
        scrolled || !isHome || mobileNav
          ? 'bg-[#070a12]/90 backdrop-blur-xl shadow-lg shadow-black/30 border-b border-white/10'
          : 'bg-gradient-to-b from-[#070a12]/90 via-[#070a12]/50 to-transparent'
      }`}
    >
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 sm:gap-4 lg:gap-6 min-w-0">
          <Link to="/" className="flex items-center gap-2 sm:gap-2.5 shrink-0 group">
            <div className="w-8 h-8 rounded-lg overflow-hidden border border-cyan-400/35 shadow-md shadow-cyan-500/20 group-hover:scale-105 transition-transform bg-[#0b101b]">
              <img src="/logo.webp" alt="StreamFlix" className="w-full h-full object-cover" />
            </div>
            <span className="font-display text-lg sm:text-2xl font-bold tracking-tight text-white leading-none">
              Stream<span className="text-cyan-400">Flix</span>
            </span>
          </Link>

          {!isHome && (
            <Link
              to="/"
              className="lg:hidden inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition shrink-0"
              aria-label="Go to Home"
              title="Home"
            >
              <Home className="w-3.5 h-3.5 text-cyan-300" />
              <span className="hidden sm:inline">Home</span>
            </Link>
          )}

          <nav className="hidden lg:flex items-center gap-1.5 whitespace-nowrap">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/series" className={navLinkClass}>
              TV Shows
            </NavLink>
            <NavLink to="/movies" className={navLinkClass}>
              Movies
            </NavLink>
            <NavLink to="/anime" className={navLinkClass}>
              Anime
            </NavLink>
            <NavLink to="/new" className={navLinkClass}>
              New &amp; Popular
            </NavLink>
            <NavLink to="/my-list" className={navLinkClass}>
              My List
            </NavLink>
            <NavLink to="/history" className={navLinkClass}>
              Watch History
            </NavLink>
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
          {/* Single Search Icon navigating to dedicated Search page */}
          {!isSearchPage && (
            <Link
              to="/search"
              aria-label="Search"
              title="Search titles"
              className="p-2 rounded-full text-zinc-200 hover:text-white hover:bg-white/10 transition"
            >
              <Search className="w-5 h-5" />
            </Link>
          )}

          {/* Admin shortcut pill */}
          {user?.role === 'admin' && (
            <Link
              to="/admin"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 border border-indigo-400/40 text-indigo-300 hover:bg-indigo-500 hover:text-white text-xs font-semibold transition"
            >
              <ShieldCheck className="w-4 h-4" />
              Admin
            </Link>
          )}

          {/* Profile dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Profile menu"
              aria-expanded={menuOpen}
              className="flex items-center gap-1.5 group cursor-pointer"
            >
              <img
                src={getUsernameAvatarUrl(activeProfile?.name || user?.name, activeProfile?.avatar || user?.avatar)}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = getInitialsFallbackAvatar(activeProfile?.name || user?.name);
                }}
                alt={activeProfile?.name || user?.name}
                className="w-8 h-8 rounded-lg object-cover border border-white/20 bg-slate-900"
              />
              <ChevronDown
                className={`w-4 h-4 text-slate-300 transition-transform ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-3 w-60 bg-[#0d1322]/98 border border-white/15 rounded-xl shadow-2xl py-2 backdrop-blur-xl">
                <div className="px-4 py-2.5 border-b border-white/10">
                  <p className="text-sm font-semibold text-white truncate">
                    {activeProfile?.name || user?.name}
                  </p>
                  <p className="text-xs text-slate-400 truncate">{user?.email}</p>
                  {user?.role === 'admin' && (
                    <span className="inline-block mt-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 rounded">
                      Administrator
                    </span>
                  )}
                </div>

                <Link
                  to="/profiles"
                  className="flex items-center gap-3 px-4 py-2.5 text-sm text-slate-200 hover:bg-white/10 transition"
                >
                  <Users className="w-4 h-4 text-slate-400" />
                  Switch Profile
                </Link>
                <Link
                  to="/my-list"
                  className="flex items-center gap-3 px-4 py-2.5 text-sm text-slate-200 hover:bg-white/10 transition"
                >
                  <Bookmark className="w-4 h-4 text-slate-400" />
                  My List ({user?.myList?.length || 0})
                </Link>
                <Link
                  to="/history"
                  className="flex items-center gap-3 px-4 py-2.5 text-sm text-slate-200 hover:bg-white/10 transition"
                >
                  <History className="w-4 h-4 text-slate-400" />
                  Watch History
                </Link>

                {user?.role === 'admin' && (
                  <Link
                    to="/admin"
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-indigo-300 hover:bg-indigo-500/15 transition font-medium"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Admin Dashboard
                  </Link>
                )}

                <div className="border-t border-white/10 mt-1 pt-1">
                  <button
                    onClick={logout}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10 hover:text-white transition cursor-pointer text-left"
                  >
                    <LogOut className="w-4 h-4 text-slate-400" />
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => setMobileNav((prev) => !prev)}
            className="lg:hidden p-1.5 text-slate-200 hover:text-white cursor-pointer"
            aria-label="Open menu"
          >
            {mobileNav ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Drawer Nav */}
      {mobileNav && (
        <div className="lg:hidden bg-[#090d16]/98 border-t border-white/10 px-4 py-3 space-y-1 max-h-[calc(100vh-4rem)] overflow-y-auto backdrop-blur-xl">
          <NavLink to="/" end className={mobileNavLinkClass}>Home</NavLink>
          <NavLink to="/series" className={mobileNavLinkClass}>TV Shows</NavLink>
          <NavLink to="/movies" className={mobileNavLinkClass}>Movies</NavLink>
          <NavLink to="/anime" className={mobileNavLinkClass}>Anime</NavLink>
          <NavLink to="/new" className={mobileNavLinkClass}>New &amp; Popular</NavLink>
          <NavLink to="/my-list" className={mobileNavLinkClass}>My List</NavLink>
          <NavLink to="/history" className={mobileNavLinkClass}>Watch History</NavLink>
          {user?.role === 'admin' && (
            <NavLink
              to="/admin"
              className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-indigo-300 hover:bg-indigo-500/15"
            >
              Admin Dashboard
            </NavLink>
          )}
        </div>
      )}
    </header>
  );
}
