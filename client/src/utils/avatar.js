const DICEBEAR_BASE = 'https://api.dicebear.com/9.x/thumbs/svg';

const isLegacyAvatar = (url) => {
  const val = String(url || '').trim();
  if (!val) return true;
  return (
    val.startsWith('data:image/svg+xml') ||
    val.includes('wikimedia.org') ||
    val.includes('nflxso.net')
  );
};

/**
 * Generates a unique avatar URL from an external avatar API based on the username/profile name.
 */
export const getUsernameAvatarUrl = (username = 'StreamFlix', existingAvatar = '') => {
  if (!isLegacyAvatar(existingAvatar)) {
    return existingAvatar;
  }
  const cleanName = String(username || 'StreamFlix').trim() || 'StreamFlix';
  return `${DICEBEAR_BASE}?seed=${encodeURIComponent(cleanName)}&backgroundType=gradientLinear&backgroundColor=0ea5e9,6366f1,06b6d4,8b5cf6`;
};

export const getInitialsFallbackAvatar = (username = 'SF') => {
  const parts = String(username || 'SF').trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) || 'SF').toUpperCase();
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6366f1"/><stop offset="100%" stop-color="#06b6d4"/></linearGradient></defs><rect width="120" height="120" rx="20" fill="url(#g)"/><text x="60" y="72" text-anchor="middle" font-family="system-ui,sans-serif" font-size="44" font-weight="700" fill="#fff">${initials}</text></svg>`
  )}`;
};
