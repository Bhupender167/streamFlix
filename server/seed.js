import User from './models/User.js';
import { buildUsernameAvatarUrl, isLegacyAvatarUrl } from './utils/avatars.js';

export const seedDatabase = async () => {
  try {
    // Migrate legacy static/Netflix SVG avatars to username-based API avatars
    const users = await User.find({}).select('name avatar profiles');
    for (const u of users) {
      let dirty = false;
      if (isLegacyAvatarUrl(u.avatar)) {
        u.avatar = buildUsernameAvatarUrl(u.name);
        dirty = true;
      }
      if (Array.isArray(u.profiles)) {
        for (const p of u.profiles) {
          if (isLegacyAvatarUrl(p.avatar)) {
            p.avatar = buildUsernameAvatarUrl(p.name || u.name);
            dirty = true;
          }
        }
      }
      if (dirty) {
        await u.save();
      }
    }
  } catch (error) {
    console.error('Database startup maintenance error:', error.message);
  }
};
