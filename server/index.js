import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import connectDB from './config/db.js';
import { seedDatabase } from './seed.js';
import authRoutes from './routes/auth.js';
import tmdbRoutes from './routes/tmdb.js';
import userRoutes from './routes/user.js';
import adminRoutes from './routes/admin.js';
import streamRoutes from './routes/stream.js';
import anilistRoutes from './routes/anilist.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'streamflix-api', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/tmdb', tmdbRoutes);
app.use('/api/user', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/stream', streamRoutes);
app.use('/api/anilist', anilistRoutes);

app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(err.status || 500).json({ message: err.message || 'Internal Server Error' });
});

const start = async () => {
  await connectDB();
  await seedDatabase();
  app.listen(PORT, () => {
    console.log(`StreamFlix API running on http://localhost:${PORT}`);
  });
};

start();
