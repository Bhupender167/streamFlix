import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api, { setBlockedCallback } from '../utils/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [blockedError, setBlockedError] = useState(null);
  const [activeProfile, setActiveProfile] = useState(() => {
    const saved = localStorage.getItem('streamflix_profile');
    return saved ? JSON.parse(saved) : null;
  });
  const [watchHistory, setWatchHistory] = useState([]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    localStorage.removeItem('streamflix_token');
    localStorage.removeItem('streamflix_profile');
    setUser(null);
    setActiveProfile(null);
    setWatchHistory([]);
  }, []);

  useEffect(() => {
    setBlockedCallback((reason) => {
      setBlockedError(reason || 'Your account has been blocked by an administrator.');
      localStorage.removeItem('streamflix_token');
      localStorage.removeItem('streamflix_profile');
      setUser(null);
      setActiveProfile(null);
    });
  }, []);

  const fetchHistory = useCallback(async () => {
    try {
      const { data } = await api.get('/user/history');
      setWatchHistory(data.history || []);
    } catch {
      // ignore
    }
  }, []);

  const refreshMe = useCallback(async () => {
    const token = localStorage.getItem('streamflix_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      if (data.user.profiles?.length) {
        setActiveProfile((prev) => {
          const matched =
            prev &&
            data.user.profiles.find(
              (p) => (p._id && p._id === prev._id) || p.name === prev.name
            );
          const nextProfile = matched || data.user.profiles[0];
          localStorage.setItem('streamflix_profile', JSON.stringify(nextProfile));
          return nextProfile;
        });
      }
      await fetchHistory();
    } catch {
      localStorage.removeItem('streamflix_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [activeProfile, fetchHistory]);

  useEffect(() => {
    refreshMe();
  }, []);

  const login = async (email, password) => {
    setBlockedError(null);
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('streamflix_token', data.token);
    setUser(data.user);
    if (data.user.profiles?.length) {
      const first = data.user.profiles[0];
      setActiveProfile(first);
      localStorage.setItem('streamflix_profile', JSON.stringify(first));
    }
    await fetchHistory();
    return data.user;
  };

  const register = async (name, email, password) => {
    setBlockedError(null);
    const { data } = await api.post('/auth/register', { name, email, password });
    localStorage.setItem('streamflix_token', data.token);
    setUser(data.user);
    if (data.user.profiles?.length) {
      const first = data.user.profiles[0];
      setActiveProfile(first);
      localStorage.setItem('streamflix_profile', JSON.stringify(first));
    }
    setWatchHistory([]);
    return data.user;
  };

  const selectProfile = (profile) => {
    setActiveProfile(profile);
    localStorage.setItem('streamflix_profile', JSON.stringify(profile));
  };

  const toggleMyList = async (item) => {
    if (!user) return;
    const { data } = await api.post('/user/my-list', {
      tmdbId: item.id || item.tmdbId,
      mediaType: item.mediaType,
      title: item.title,
      posterPath: item.posterPath,
      backdropPath: item.backdropPath,
      voteAverage: item.voteAverage,
      releaseDate: item.releaseDate,
      genreIds: item.genreIds || [],
    });
    setUser((prev) => (prev ? { ...prev, myList: data.myList } : prev));
    return data.action;
  };

  const isInMyList = (tmdbId, mediaType) => {
    if (!user?.myList) return false;
    return user.myList.some(
      (i) => Number(i.tmdbId) === Number(tmdbId) && i.mediaType === mediaType
    );
  };

  const toggleLike = async (item) => {
    if (!user) return;
    const { data } = await api.post('/user/like', {
      tmdbId: item.id || item.tmdbId,
      mediaType: item.mediaType,
      title: item.title,
    });
    setUser((prev) => (prev ? { ...prev, likedTitles: data.likedTitles } : prev));
    return data.liked;
  };

  const isLiked = (tmdbId, mediaType) => {
    if (!user?.likedTitles) return false;
    return user.likedTitles.some(
      (i) => Number(i.tmdbId) === Number(tmdbId) && i.mediaType === mediaType
    );
  };

  const recordWatch = async (payload) => {
    if (!user) return;
    try {
      await api.post('/user/history', {
        ...payload,
        profileName: activeProfile?.name || user.name,
      });
      await fetchHistory();
    } catch {
      // ignore
    }
  };

  const removeHistoryItem = async (historyId) => {
    await api.delete(`/user/history/${historyId}`);
    setWatchHistory((prev) => prev.filter((item) => item._id !== historyId));
  };

  const clearWatchHistory = async () => {
    await api.delete('/user/history');
    setWatchHistory([]);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        blockedError,
        setBlockedError,
        activeProfile,
        selectProfile,
        login,
        register,
        logout,
        refreshMe,
        toggleMyList,
        isInMyList,
        toggleLike,
        isLiked,
        watchHistory,
        fetchHistory,
        recordWatch,
        removeHistoryItem,
        clearWatchHistory,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
