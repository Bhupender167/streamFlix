import express from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { generateToken, protect } from '../middleware/auth.js';
import { buildUsernameAvatarUrl, resolveUsernameAvatar } from '../utils/avatars.js';

const router = express.Router();

const getCookieOptions = (req) => {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const isHttps = Boolean(req.secure || forwardedProto === 'https');
  return {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
};

const sanitizeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  isBlocked: user.isBlocked,
  blockedReason: user.blockedReason,
  avatar: resolveUsernameAvatar(user.name, user.avatar),
  profiles: (user.profiles || []).map((p) => ({
    ...(typeof p.toObject === 'function' ? p.toObject() : p),
    avatar: resolveUsernameAvatar(p.name, p.avatar),
  })),
  myList: user.myList,
  likedTitles: user.likedTitles,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
});

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const cleanName = name.trim();
    const passwordHash = await bcrypt.hash(password, 10);
    const avatar = buildUsernameAvatarUrl(cleanName);
    const mainProfileName = cleanName.split(' ')[0] || cleanName;
    const hasAdmin = await User.exists({ role: 'admin' });

    const user = await User.create({
      name: cleanName,
      email: email.toLowerCase().trim(),
      passwordHash,
      role: hasAdmin ? 'user' : 'admin',
      avatar,
      profiles: [
        { name: mainProfileName, avatar: buildUsernameAvatarUrl(mainProfileName), isKids: false },
        { name: 'Kids', avatar: buildUsernameAvatarUrl(`${cleanName}-Kids`), isKids: true },
      ],
      lastLoginAt: new Date(),
    });

    const token = generateToken(user._id);
    res.cookie('token', token, getCookieOptions(req));

    res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (error) {
    res.status(500).json({ message: 'Failed to create account.', error: error.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    if (user.isBlocked) {
      return res.status(403).json({
        message: 'Your account has been blocked by an administrator.',
        code: 'USER_BLOCKED',
        reason: user.blockedReason || 'Account suspended by administrator.',
      });
    }

    user.lastLoginAt = new Date();
    if (!user.profiles || user.profiles.length === 0) {
      user.profiles = [{ name: user.name.split(' ')[0] || 'Main', avatar: user.avatar, isKids: false }];
    }
    await user.save();

    const token = generateToken(user._id);
    res.cookie('token', token, getCookieOptions(req));

    res.json({ token, user: sanitizeUser(user) });
  } catch (error) {
    res.status(500).json({ message: 'Login failed.', error: error.message });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  const { maxAge, ...clearOpts } = getCookieOptions(req);
  res.clearCookie('token', clearOpts);
  res.json({ message: 'Logged out successfully.' });
});

// GET /api/auth/me
router.get('/me', protect, async (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

// POST /api/auth/profiles - Add a Netflix sub-profile
router.post('/profiles', protect, async (req, res) => {
  try {
    const { name, avatar, isKids } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Profile name is required.' });
    }
    if (req.user.profiles.length >= 5) {
      return res.status(400).json({ message: 'Maximum 5 profiles allowed per account.' });
    }

    req.user.profiles.push({
      name: name.trim(),
      avatar: avatar || buildUsernameAvatarUrl(name.trim()),
      isKids: Boolean(isKids),
    });
    await req.user.save();
    res.json({ user: sanitizeUser(req.user) });
  } catch (error) {
    res.status(500).json({ message: 'Failed to add profile.', error: error.message });
  }
});

// DELETE /api/auth/profiles/:profileId
router.delete('/profiles/:profileId', protect, async (req, res) => {
  try {
    if (req.user.profiles.length <= 1) {
      return res.status(400).json({ message: 'Cannot delete the last remaining profile.' });
    }
    req.user.profiles = req.user.profiles.filter(
      (p) => p._id.toString() !== req.params.profileId
    );
    await req.user.save();
    res.json({ user: sanitizeUser(req.user) });
  } catch (error) {
    res.status(500).json({ message: 'Failed to delete profile.', error: error.message });
  }
});

export default router;
