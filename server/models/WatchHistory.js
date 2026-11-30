import mongoose from 'mongoose';

const watchHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    profileName: {
      type: String,
      default: 'Main',
    },
    tmdbId: {
      type: Number,
      required: true,
      index: true,
    },
    mediaType: {
      type: String,
      enum: ['movie', 'tv', 'anime'],
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    posterPath: {
      type: String,
      default: '',
    },
    backdropPath: {
      type: String,
      default: '',
    },
    voteAverage: {
      type: Number,
      default: 0,
    },
    releaseDate: {
      type: String,
      default: '',
    },
    genres: {
      type: [String],
      default: [],
    },
    season: {
      type: Number,
      default: 1,
    },
    episode: {
      type: Number,
      default: 1,
    },
    episodeTitle: {
      type: String,
      default: '',
    },
    progressPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 15,
    },
    durationWatchedSeconds: {
      type: Number,
      default: 0,
    },
    watchedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

watchHistorySchema.index({ userId: 1, tmdbId: 1, mediaType: 1 }, { unique: true });

export default mongoose.model('WatchHistory', watchHistorySchema);
