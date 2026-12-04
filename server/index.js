import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import connectDB from './config/db.js';
import { seedDatabase } from './seed.js';
import authRoutes from './routes/auth.js';
import tmdbRoutes from './routes/tmdb.js';
import userRoutes from './routes/user.js';
import adminRoutes from './routes/admin.js';
import streamRoutes from './routes/stream.js';
import anilistRoutes from './routes/anilist.js';
import providersRoutes from './routes/providers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 5000;
const isProd = process.env.NODE_ENV === 'production';

if (isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes('change_in_production'))) {
  console.warn('[Security] Using default JWT_SECRET in production. Set a strong JWT_SECRET in .env!');
}

app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  compression({
    filter: (req, res) => {
      if (
        req.path.startsWith('/api/providers/play') ||
        req.path.startsWith('/api/providers/segment')
      ) {
        return false;
      }
      return compression.filter(req, res);
    },
  })
);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  const cleanOrigin = origin.replace(/\/+$/, '');
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(cleanOrigin)) return true;
  if (allowedOrigins.includes(cleanOrigin)) return true;
  return allowedOrigins.some((pattern) => {
    if (!pattern.includes('*')) return false;
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-zA-Z0-9-]+');
    return new RegExp(`^${escaped}$`).test(cleanOrigin);
  });
};

app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        return callback(null, true);
      }
      return callback(null, isProd ? false : true);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) =>
    req.path.startsWith('/providers/play') ||
    req.path.startsWith('/providers/segment') ||
    req.path.startsWith('/providers/sub'),
  message: { message: 'Too many requests, please try again shortly.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please wait 15 minutes.' },
});

app.use('/api', apiLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'streamflix-api',
    env: process.env.NODE_ENV || 'development',
    dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/tmdb', tmdbRoutes);
app.use('/api/user', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/stream', streamRoutes);
app.use('/api/anilist', anilistRoutes);
app.use('/api/providers', providersRoutes);

// Return JSON 404 for unknown API paths
app.use('/api/*', (req, res) => {
  res.status(404).json({ message: 'API endpoint not found.' });
});

// Serve built React frontend when client/dist exists (production single-server mode)
const clientDistPath = path.resolve(__dirname, '..', 'client', 'dist');
if (fs.existsSync(path.join(clientDistPath, 'index.html')) && process.env.SERVE_CLIENT !== 'false') {
  app.use(
    express.static(clientDistPath, {
      maxAge: isProd ? '7d' : 0,
      index: false,
    })
  );
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(err.status || 500).json({
    message: isProd ? 'Internal Server Error' : err.message || 'Internal Server Error',
  });
});

let serverInstance = null;

const shutdown = async (signal) => {
  console.log(`\nReceived ${signal}. Closing server gracefully...`);
  if (serverInstance) {
    serverInstance.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  } else {
    await mongoose.connection.close();
    process.exit(0);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
});

const start = async () => {
  await connectDB();
  await seedDatabase();
  serverInstance = app.listen(PORT, '0.0.0.0', () => {
    console.log(`StreamFlix API running on http://localhost:${PORT} (${process.env.NODE_ENV || 'development'})`);
  });
};

start();
