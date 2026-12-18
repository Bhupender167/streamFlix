import mongoose from 'mongoose';
import { buildUsernameAvatarUrl } from '../utils/avatars.js';

const profileSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 30 },
    avatar: {
      type: String,
      default() {
        return buildUsernameAvatarUrl(this.name || 'Profile');
      },
    },
    isKids: { type: Boolean, default: false },
  },
  { _id: true }
);

const savedItemSchema = new mongoose.Schema(
  {
    tmdbId: { type: Number, required: true },
    mediaType: { type: String, enum: ['movie', 'tv', 'anime'], required: true },
    title: { type: String, required: true },
    posterPath: { type: String, default: '' },
    backdropPath: { type: String, default: '' },
    voteAverage: { type: Number, default: 0 },
    releaseDate: { type: String, default: '' },
    genreIds: { type: [Number], default: [] },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const likedItemSchema = new mongoose.Schema(
  {
    tmdbId: { type: Number, required: true },
    mediaType: { type: String, enum: ['movie', 'tv', 'anime'], required: true },
    title: { type: String, default: '' },
    likedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    isBlocked: {
      type: Boolean,
      default: false,
    },
    blockedReason: {
      type: String,
      default: '',
    },
    blockedAt: {
      type: Date,
      default: null,
    },
    avatar: {
      type: String,
      default() {
        return buildUsernameAvatarUrl(this.name || 'User');
      },
    },
    profiles: {
      type: [profileSchema],
      default: [],
    },
    myList: {
      type: [savedItemSchema],
      default: [],
    },
    likedTitles: {
      type: [likedItemSchema],
      default: [],
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
