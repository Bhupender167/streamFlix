import express from 'express';
import axios from 'axios';

const router = express.Router();

const feedClient = axios.create({
  baseURL: 'https://vidsrc.mov/vapi',
  timeout: 8000,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    Accept: 'application/json',
  },
});

// GET /api/stream/movies/new?page=1
router.get('/movies/new', async (req, res) => {
  const page = Number(req.query.page) || 1;
  try {
    const endpoint = page > 1 ? `/movie/new/${page}` : '/movie/new';
    const { data } = await feedClient.get(endpoint);
    res.json(data);
  } catch (error) {
    res.status(502).json({ message: 'Unable to fetch latest movies feed.', items: [] });
  }
});

// GET /api/stream/movies/add?page=1
router.get('/movies/add', async (req, res) => {
  const page = Number(req.query.page) || 1;
  try {
    const endpoint = page > 1 ? `/movie/add/${page}` : '/movie/add';
    const { data } = await feedClient.get(endpoint);
    res.json(data);
  } catch (error) {
    res.status(502).json({ message: 'Unable to fetch added movies feed.', items: [] });
  }
});

// GET /api/stream/tv/new?page=1
router.get('/tv/new', async (req, res) => {
  const page = Number(req.query.page) || 1;
  try {
    const endpoint = page > 1 ? `/tv/new/${page}` : '/tv/new';
    const { data } = await feedClient.get(endpoint);
    res.json(data);
  } catch (error) {
    res.status(502).json({ message: 'Unable to fetch latest TV shows feed.', items: [] });
  }
});

// GET /api/stream/tv/add?page=1
router.get('/tv/add', async (req, res) => {
  const page = Number(req.query.page) || 1;
  try {
    const endpoint = page > 1 ? `/tv/add/${page}` : '/tv/add';
    const { data } = await feedClient.get(endpoint);
    res.json(data);
  } catch (error) {
    res.status(502).json({ message: 'Unable to fetch added TV shows feed.', items: [] });
  }
});

// GET /api/stream/episodes/latest
router.get('/episodes/latest', async (req, res) => {
  try {
    const { data } = await feedClient.get('/episode/latest');
    res.json(data);
  } catch (error) {
    res.status(502).json({ message: 'Unable to fetch latest episodes feed.', items: [] });
  }
});

export default router;
