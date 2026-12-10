import { createContext, useContext, useState, useCallback, useEffect } from 'react';

const InfoModalContext = createContext(null);

export const InfoModalProvider = ({ children }) => {
  const [modalTarget, setModalTarget] = useState(null);
  const [playTransition, setPlayTransition] = useState(null);

  const openInfo = useCallback((mediaType, id) => {
    const safeType =
      mediaType === 'tv' ? 'tv' : mediaType === 'anime' ? 'anime' : 'movie';
    setModalTarget({ mediaType: safeType, id: Number(id) });
  }, []);

  const closeInfo = useCallback(() => {
    setModalTarget(null);
  }, []);

  const startPlayTransition = useCallback((meta = {}) => {
    setPlayTransition({
      title: meta.title || 'StreamFlix Player',
      subtitle: meta.subtitle || '',
      backdropPath: meta.backdropPath || '',
      targetPath: meta.targetPath || '',
      startedAt: Date.now(),
    });
  }, []);

  const finishPlayTransition = useCallback(() => {
    setPlayTransition(null);
  }, []);

  useEffect(() => {
    if (!playTransition) return undefined;
    const timer = setTimeout(() => {
      setPlayTransition(null);
    }, 15000);
    return () => clearTimeout(timer);
  }, [playTransition]);

  return (
    <InfoModalContext.Provider
      value={{
        modalTarget,
        openInfo,
        closeInfo,
        playTransition,
        startPlayTransition,
        finishPlayTransition,
      }}
    >
      {children}
    </InfoModalContext.Provider>
  );
};

export const useInfoModal = () => useContext(InfoModalContext);
