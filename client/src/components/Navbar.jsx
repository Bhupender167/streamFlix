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
import ShieldBadge from './ShieldBadge';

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
    `text-sm font-medium transition-colors ${
      isActive ? 'text-white font-semibold' : 'text-zinc-300 hover:text-white'
    }`;

  const mobileNavLinkClass = ({ isActive }) =>
    `block px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
      isActive ? 'bg-white/10 text-white font-semibold' : 'text-zinc-300 hover:bg-white/5 hover:text-white'
    }`;

  const isHome = location.pathname === '/';
  const isSearchPage = location.pathname === '/search';

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
        scrolled || !isHome || mobileNav
          ? 'bg-[#141414]/95 backdrop-blur-md shadow-lg border-b border-white/10'
          : 'bg-gradient-to-b from-black/85 via-black/45 to-transparent'
      }`}
    >
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-5 lg:gap-7 min-w-0">
          <Link to="/" className="flex items-center gap-1.5 shrink-0">
            <span className="font-display text-2xl sm:text-3xl lg:text-4xl text-[#E50914] tracking-wider leading-none">
              STREAMFLIX
            </span>
          </Link>

          {!isHome && (
            <Link
              to="/"
              className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition shrink-0"
              aria-label="Go to Home"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
            </Link>
          )}

          <nav className="hidden lg:flex items-center gap-5 whitespace-nowrap">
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
          {/* Brave-style Ad & Tracker Shield */}
          <ShieldBadge compact />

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
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#E50914]/15 border border-[#E50914]/50 text-[#ff4d56] hover:bg-[#E50914] hover:text-white text-xs font-semibold transition"
            >
              <ShieldCheck className="w-4 h-4" />
              Admin
            </Link>
          )}

          {/* Profile dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex items-center gap-1.5 group cursor-pointer"
            >
              <img
                src={activeProfile?.avatar || user?.avatar}
                alt={activeProfile?.name || user?.name}
                className="w-8 h-8 rounded object-cover border border-white/20"
              />
              <ChevronDown
                className={`w-4 h-4 text-zinc-300 transition-transform ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-3 w-60 bg-[#181818]/98 border border-white/15 rounded-md shadow-2xl py-2 backdrop-blur-xl">
                <div className="px-4 py-2.5 border-b border-white/10">
                  <p className="text-sm font-semibold text-white truncate">
                    {activeProfile?.name || user?.name}
                  </p>
                  <p className="text-xs text-zinc-400 truncate">{user?.email}</p>
                  {user?.role === 'admin' && (
                    <span className="inline-block mt-1 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#E50914]/20 text-[#ff5a62] rounded">
                      Administrator
                    </span>
                  )}
                </div>

                <Link
                  to="/profiles"
                  className="flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-200 hover:bg-white/10 transition"
                >
                  <Users className="w-4 h-4 text-zinc-400" />
                  Switch Profile
                </Link>
                <Link
                  to="/my-list"
                  className="flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-200 hover:bg-white/10 transition"
                >
                  <Bookmark className="w-4 h-4 text-zinc-400" />
                  My List ({user?.myList?.length || 0})
                </Link>
                <Link
                  to="/history"
                  className="flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-200 hover:bg-white/10 transition"
                >
                  <History className="w-4 h-4 text-zinc-400" />
                  Watch History
                </Link>

                {user?.role === 'admin' && (
                  <Link
                    to="/admin"
                    className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#ff5a62] hover:bg-[#E50914]/15 transition font-medium"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Admin Dashboard
                  </Link>
                )}

                <div className="border-t border-white/10 mt-1 pt-1">
                  <button
                    onClick={logout}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-300 hover:bg-white/10 hover:text-white transition cursor-pointer text-left"
                  >
                    <LogOut className="w-4 h-4 text-zinc-400" />
                    Sign out of StreamFlix
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => setMobileNav((prev) => !prev)}
            className="lg:hidden p-1.5 text-zinc-200 hover:text-white cursor-pointer"
            aria-label="Open menu"
          >
            {mobileNav ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Drawer Nav */}
      {mobileNav && (
        <div className="lg:hidden bg-[#141414]/98 border-t border-white/10 px-4 py-3 space-y-1 max-h-[calc(100vh-4rem)] overflow-y-auto">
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
              className="block px-3 py-2.5 rounded-lg text-sm font-semibold text-[#ff5a62] hover:bg-[#E50914]/15"
            >
              Admin Dashboard
            </NavLink>
          )}
        </div>
      )}
    </header>
  );
}
