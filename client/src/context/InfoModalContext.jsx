import { createContext, useContext, useState, useCallback } from 'react';

const InfoModalContext = createContext(null);

export const InfoModalProvider = ({ children }) => {
  const [modalTarget, setModalTarget] = useState(null);

  const openInfo = useCallback((mediaType, id) => {
    const safeType =
      mediaType === 'tv' ? 'tv' : mediaType === 'anime' ? 'anime' : 'movie';
    setModalTarget({ mediaType: safeType, id: Number(id) });
  }, []);

  const closeInfo = useCallback(() => {
    setModalTarget(null);
  }, []);

  return (
    <InfoModalContext.Provider value={{ modalTarget, openInfo, closeInfo }}>
      {children}
    </InfoModalContext.Provider>
  );
};

export const useInfoModal = () => useContext(InfoModalContext);
