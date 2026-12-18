import express from 'express';
import { protect, requireAdmin } from '../middleware/auth.js';
import User from '../models/User.js';
import WatchHistory from '../models/WatchHistory.js';
import WatchEvent from '../models/WatchEvent.js';
import { resolveUsernameAvatar } from '../utils/avatars.js';

const router = express.Router();

router.use(protect, requireAdmin);

// GET /api/admin/analytics
router.get('/analytics', async (req, res) => {
  try {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const fourteenDaysAgo = new Date(Date.now() - 13 * 24 * 60 * 60 * 1000);
    fourteenDaysAgo.setHours(0, 0, 0, 0);

    const [
      totalUsers,
      blockedUsers,
      adminCount,
      newUsersLast7Days,
      totalWatchEvents,
      watchesLast7Days,
      mediaTypeBreakdown,
      topTitles,
      genreBreakdown,
      dailyWatchesRaw,
      dailySignupsRaw,
      recentEvents,
      uniqueTitlesAgg,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isBlocked: true }),
      User.countDocuments({ role: 'admin' }),
      User.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      WatchEvent.countDocuments(),
      WatchEvent.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      WatchEvent.aggregate([
        { $group: { _id: '$mediaType', count: { $sum: 1 } } },
      ]),
      WatchEvent.aggregate([
        {
          $group: {
            _id: { tmdbId: '$tmdbId', mediaType: '$mediaType' },
            title: { $first: '$title' },
            posterPath: { $first: '$posterPath' },
            watchCount: { $sum: 1 },
            uniqueUsers: { $addToSet: '$userId' },
            lastWatchedAt: { $max: '$createdAt' },
          },
        },
        {
          $project: {
            _id: 0,
            tmdbId: '$_id.tmdbId',
            mediaType: '$_id.mediaType',
            title: 1,
            posterPath: 1,
            watchCount: 1,
            uniqueViewers: { $size: '$uniqueUsers' },
            lastWatchedAt: 1,
          },
        },
        { $sort: { watchCount: -1 } },
        { $limit: 10 },
      ]),
      WatchEvent.aggregate([
        { $unwind: '$genres' },
        { $group: { _id: '$genres', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 8 },
        { $project: { _id: 0, genre: '$_id', count: 1 } },
      ]),
      WatchEvent.aggregate([
        { $match: { createdAt: { $gte: fourteenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            watches: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      User.aggregate([
        { $match: { createdAt: { $gte: fourteenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            signups: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      WatchEvent.find()
        .sort({ createdAt: -1 })
        .limit(20)
        .populate('userId', 'name email isBlocked role'),
      WatchEvent.aggregate([
        { $group: { _id: { tmdbId: '$tmdbId', mediaType: '$mediaType' } } },
        { $count: 'count' },
      ]),
    ]);

    // Build continuous 14-day series
    const watchesMap = Object.fromEntries(dailyWatchesRaw.map((d) => [d._id, d.watches]));
    const signupsMap = Object.fromEntries(dailySignupsRaw.map((d) => [d._id, d.signups]));
    const dailyActivity = [];
    for (let i = 13; i >= 0; i--) {
      const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const key = date.toISOString().slice(0, 10);
      dailyActivity.push({
        date: key,
        label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        watches: watchesMap[key] || 0,
        signups: signupsMap[key] || 0,
      });
    }

    const moviesCount = mediaTypeBreakdown.find((m) => m._id === 'movie')?.count || 0;
    const tvCount = mediaTypeBreakdown.find((m) => m._id === 'tv')?.count || 0;
    const animeCount = mediaTypeBreakdown.find((m) => m._id === 'anime')?.count || 0;

    res.json({
      summary: {
        totalUsers,
        activeUsers: totalUsers - blockedUsers,
        blockedUsers,
        adminCount,
        newUsersLast7Days,
        totalWatchEvents,
        watchesLast7Days,
        uniqueTitlesWatched: uniqueTitlesAgg[0]?.count || 0,
        moviesWatchedCount: moviesCount,
        tvWatchedCount: tvCount,
        animeWatchedCount: animeCount,
      },
      dailyActivity,
      topTitles,
      genreBreakdown,
      recentEvents: recentEvents.map((e) => ({
        _id: e._id,
        userId: e.userId?._id || e.userId,
        userName: e.userId?.name || e.userName || 'Unknown',
        userEmail: e.userId?.email || e.userEmail || '',
        userBlocked: e.userId?.isBlocked || false,
        tmdbId: e.tmdbId,
        mediaType: e.mediaType,
        title: e.title,
        posterPath: e.posterPath,
        season: e.season,
        episode: e.episode,
        createdAt: e.createdAt,
      })),
    });
  } catch (error) {
    console.error('Admin analytics error:', error);
    res.status(500).json({ message: 'Failed to load analytics.', error: error.message });
  }
});

// GET /api/admin/users
router.get('/users', async (req, res) => {
  try {
    const { search = '', status = 'all', role = 'all' } = req.query;
    const query = {};

    if (search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ name: regex }, { email: regex }];
    }
    if (status === 'blocked') query.isBlocked = true;
    if (status === 'active') query.isBlocked = false;
    if (role === 'admin' || role === 'user') query.role = role;

    const users = await User.find(query).sort({ createdAt: -1 }).lean();

    const watchStats = await WatchEvent.aggregate([
      {
        $group: {
          _id: '$userId',
          watchCount: { $sum: 1 },
          lastWatchedAt: { $max: '$createdAt' },
        },
      },
    ]);
    const statsMap = Object.fromEntries(
      watchStats.map((s) => [s._id.toString(), { watchCount: s.watchCount, lastWatchedAt: s.lastWatchedAt }])
    );

    const enrichedUsers = users.map((u) => ({
      _id: u._id,
      name: u.name,
      email: u.email,
      role: u.role,
      isBlocked: u.isBlocked,
      blockedReason: u.blockedReason,
      blockedAt: u.blockedAt,
      avatar: resolveUsernameAvatar(u.name, u.avatar),
      myListCount: u.myList?.length || 0,
      watchCount: statsMap[u._id.toString()]?.watchCount || 0,
      lastWatchedAt: statsMap[u._id.toString()]?.lastWatchedAt || null,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
    }));

    res.json({ users: enrichedUsers });
  } catch (error) {
    res.status(500).json({ message: 'Failed to load users.', error: error.message });
  }
});

// GET /api/admin/users/:id/history
router.get('/users/:id/history', async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('name email role isBlocked blockedReason');
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    const history = await WatchHistory.find({ userId: req.params.id })
      .sort({ watchedAt: -1 })
      .limit(100);
    res.json({ user, history });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch user watch history.', error: error.message });
  }
});

// PATCH /api/admin/users/:id/block
router.patch('/users/:id/block', async (req, res) => {
  try {
    const { isBlocked, reason = '' } = req.body;
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot block your own admin account.' });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    user.isBlocked = Boolean(isBlocked);
    user.blockedReason = user.isBlocked ? reason.trim() || 'Blocked by administrator' : '';
    user.blockedAt = user.isBlocked ? new Date() : null;
    await user.save();

    res.json({
      message: user.isBlocked ? `${user.name} has been blocked.` : `${user.name} has been unblocked.`,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isBlocked: user.isBlocked,
        blockedReason: user.blockedReason,
        blockedAt: user.blockedAt,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update block status.', error: error.message });
  }
});

// PATCH /api/admin/users/:id/role
router.patch('/users/:id/role', async (req, res) => {
  try {
    const { role } = req.body;
    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role.' });
    }
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot change your own role.' });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { role },
      { new: true }
    ).select('-passwordHash');

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    res.json({ message: `Role updated to ${role}.`, user });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update role.', error: error.message });
  }
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', async (req, res) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot delete your own account.' });
    }
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    await WatchHistory.deleteMany({ userId: req.params.id });
    res.json({ message: 'User deleted successfully.' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete user.', error: error.message });
  }
});

export default router;
