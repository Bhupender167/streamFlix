import mongoose from 'mongoose';

const watchEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    userName: {
      type: String,
      default: '',
    },
    userEmail: {
      type: String,
      default: '',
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
    genres: {
      type: [String],
      default: [],
    },
    season: {
      type: Number,
      default: null,
    },
    episode: {
      type: Number,
      default: null,
    },
  },
  { timestamps: true }
);

export default mongoose.model('WatchEvent', watchEventSchema);
