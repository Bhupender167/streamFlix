import express from 'express';
import { protect } from '../middleware/auth.js';
import WatchHistory from '../models/WatchHistory.js';
import WatchEvent from '../models/WatchEvent.js';

const router = express.Router();

router.use(protect);

// GET /api/user/my-list
router.get('/my-list', async (req, res) => {
  res.json({ myList: req.user.myList || [] });
});

// POST /api/user/my-list - Toggle item in My List
router.post('/my-list', async (req, res) => {
  try {
    const { tmdbId, mediaType, title, posterPath, backdropPath, voteAverage, releaseDate, genreIds } = req.body;
    if (!tmdbId || !mediaType || !title) {
      return res.status(400).json({ message: 'tmdbId, mediaType, and title are required.' });
    }

    const existsIdx = req.user.myList.findIndex(
      (item) => item.tmdbId === Number(tmdbId) && item.mediaType === mediaType
    );

    let action = 'added';
    if (existsIdx > -1) {
      req.user.myList.splice(existsIdx, 1);
      action = 'removed';
    } else {
      req.user.myList.unshift({
        tmdbId: Number(tmdbId),
        mediaType,
        title,
        posterPath: posterPath || '',
        backdropPath: backdropPath || '',
        voteAverage: voteAverage || 0,
        releaseDate: releaseDate || '',
        genreIds: genreIds || [],
        addedAt: new Date(),
      });
    }

    await req.user.save();
    res.json({ action, myList: req.user.myList });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update My List.', error: error.message });
  }
});

// POST /api/user/like - Toggle like
router.post('/like', async (req, res) => {
  try {
    const { tmdbId, mediaType, title } = req.body;
    if (!tmdbId || !mediaType) {
      return res.status(400).json({ message: 'tmdbId and mediaType are required.' });
    }

    const idx = req.user.likedTitles.findIndex(
      (item) => item.tmdbId === Number(tmdbId) && item.mediaType === mediaType
    );

    let liked = true;
    if (idx > -1) {
      req.user.likedTitles.splice(idx, 1);
      liked = false;
    } else {
      req.user.likedTitles.unshift({
        tmdbId: Number(tmdbId),
        mediaType,
        title: title || '',
        likedAt: new Date(),
      });
    }

    await req.user.save();
    res.json({ liked, likedTitles: req.user.likedTitles });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update like.', error: error.message });
  }
});

// GET /api/user/history
router.get('/history', async (req, res) => {
  try {
    const { mediaType, limit = 50 } = req.query;
    const filter = { userId: req.user._id };
    if (mediaType === 'movie' || mediaType === 'tv' || mediaType === 'anime') {
      filter.mediaType = mediaType;
    }

    const history = await WatchHistory.find(filter)
      .sort({ watchedAt: -1 })
      .limit(Math.min(Number(limit) || 50, 200));

    res.json({ history });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch watch history.', error: error.message });
  }
});

// POST /api/user/history - Record or update watch progress + analytics event
router.post('/history', async (req, res) => {
  try {
    const {
      tmdbId,
      mediaType,
      title,
      posterPath = '',
      backdropPath = '',
      voteAverage = 0,
      releaseDate = '',
      genres = [],
      season = 1,
      episode = 1,
      episodeTitle = '',
      progressPercent,
      durationWatchedSeconds = 0,
      profileName = 'Main',
      logEvent = true,
    } = req.body;

    if (!tmdbId || !mediaType || !title) {
      return res.status(400).json({ message: 'tmdbId, mediaType, and title are required.' });
    }

    const existing = await WatchHistory.findOne({
      userId: req.user._id,
      tmdbId: Number(tmdbId),
      mediaType,
    });

    const computedProgress =
      typeof progressPercent === 'number'
        ? Math.min(100, Math.max(5, progressPercent))
        : existing
        ? Math.min(95, (existing.progressPercent || 15) + 15)
        : 20;

    const normalizedGenres = Array.isArray(genres)
      ? genres.map((g) => (typeof g === 'string' ? g : g?.name)).filter(Boolean)
      : [];

    const historyEntry = await WatchHistory.findOneAndUpdate(
      { userId: req.user._id, tmdbId: Number(tmdbId), mediaType },
      {
        $set: {
          profileName,
          title,
          posterPath,
          backdropPath,
          voteAverage,
          releaseDate,
          genres: normalizedGenres,
          season: mediaType === 'tv' ? Number(season) || 1 : 1,
          episode: mediaType === 'tv' || mediaType === 'anime' ? Number(episode) || 1 : 1,
          episodeTitle,
          progressPercent: computedProgress,
          watchedAt: new Date(),
        },
        $inc: {
          durationWatchedSeconds: Number(durationWatchedSeconds) || 0,
        },
      },
      { upsert: true, new: true }
    );

    if (logEvent) {
      // Avoid duplicate analytics spam within 2 minutes for same user + title + episode
      const twoMinsAgo = new Date(Date.now() - 2 * 60 * 1000);
      const recentSame = await WatchEvent.findOne({
        userId: req.user._id,
        tmdbId: Number(tmdbId),
        mediaType,
        season: mediaType === 'tv' ? Number(season) || 1 : null,
        episode: mediaType === 'tv' || mediaType === 'anime' ? Number(episode) || 1 : null,
        createdAt: { $gte: twoMinsAgo },
      });

      if (!recentSame) {
        await WatchEvent.create({
          userId: req.user._id,
          userName: req.user.name,
          userEmail: req.user.email,
          tmdbId: Number(tmdbId),
          mediaType,
          title,
          posterPath,
          genres: normalizedGenres,
          season: mediaType === 'tv' ? Number(season) || 1 : null,
          episode: mediaType === 'tv' || mediaType === 'anime' ? Number(episode) || 1 : null,
        });
      }
    }

    res.status(201).json({ entry: historyEntry });
  } catch (error) {
    console.error('Watch history save error:', error);
    res.status(500).json({ message: 'Failed to save watch history.', error: error.message });
  }
});

// DELETE /api/user/history/:id
router.delete('/history/:id', async (req, res) => {
  try {
    await WatchHistory.deleteOne({ _id: req.params.id, userId: req.user._id });
    res.json({ message: 'Removed from watch history.' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to remove item.', error: error.message });
  }
});

// DELETE /api/user/history - Clear entire watch history for current user
router.delete('/history', async (req, res) => {
  try {
    await WatchHistory.deleteMany({ userId: req.user._id });
    res.json({ message: 'Watch history cleared.' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to clear watch history.', error: error.message });
  }
});

export default router;
