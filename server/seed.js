import User from './models/User.js';
import { NETFLIX_AVATARS } from './utils/avatars.js';

export const seedDatabase = async () => {
  try {
    // Repair any legacy wikimedia avatar URLs on existing users
    await User.updateMany(
      { avatar: { $regex: 'wikimedia.org' } },
      { $set: { avatar: NETFLIX_AVATARS[0] } }
    );
    await User.updateMany(
      { 'profiles.avatar': { $regex: 'wikimedia.org' } },
      { $set: { 'profiles.$[elem].avatar': NETFLIX_AVATARS[0] } },
      { arrayFilters: [{ 'elem.avatar': { $regex: 'wikimedia.org' } }] }
    );
  } catch (error) {
    console.error('Database startup maintenance error:', error.message);
  }
};
