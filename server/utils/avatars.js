const DICEBEAR_BASE = 'https://api.dicebear.com/9.x/thumbs/svg';

export const isLegacyAvatarUrl = (url) => {
  const val = String(url || '').trim();
  if (!val) return true;
  return (
    val.startsWith('data:image/svg+xml') ||
    val.includes('wikimedia.org') ||
    val.includes('nflxso.net')
  );
};

export const buildUsernameAvatarUrl = (username = 'StreamFlix') => {
  const seed = encodeURIComponent(String(username || 'StreamFlix').trim() || 'StreamFlix');
  return `${DICEBEAR_BASE}?seed=${seed}&backgroundType=gradientLinear&backgroundColor=0ea5e9,6366f1,06b6d4,8b5cf6`;
};

export const resolveUsernameAvatar = (username, currentAvatar) =>
  isLegacyAvatarUrl(currentAvatar) ? buildUsernameAvatarUrl(username) : currentAvatar;
