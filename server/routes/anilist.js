import express from 'express';
import axios from 'axios';

const router = express.Router();
const ANILIST_URL = 'https://graphql.anilist.co';
const cache = new Map();
const TTL_MS = 10 * 60 * 1000;

const queryAniList = async (query, variables = {}) => {
  const key = JSON.stringify({ query, variables });
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const { data } = await axios.post(
    ANILIST_URL,
    { query, variables },
    {
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    }
  );

  if (data?.errors?.length) {
    const msg = data.errors.map((e) => e.message).join('; ');
    console.error('[AniList] GraphQL error:', msg);
    throw new Error(msg);
  }

  if (!data?.data) {
    console.error('[AniList] Empty response payload');
    throw new Error('Empty response from AniList');
  }

  if (cache.size > 300) {
    const firstKey = cache.keys().next().value;
    cache.delete(firstKey);
  }
  cache.set(key, { data: data.data, expiresAt: Date.now() + TTL_MS });
  return data.data;
};

const stripHtml = (html = '') =>
  String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .trim();

const normalizeAnime = (m) => ({
  id: m.id,
  mediaType: 'anime',
  title: m.title?.english || m.title?.romaji || m.title?.native || 'Untitled Anime',
  overview: stripHtml(m.description),
  posterPath: m.coverImage?.extraLarge || m.coverImage?.large || '',
  backdropPath: m.bannerImage || m.coverImage?.extraLarge || m.coverImage?.large || '',
  voteAverage: m.averageScore ? Number((m.averageScore / 10).toFixed(1)) : 0,
  voteCount: m.popularity || 0,
  releaseDate: m.startDate?.year ? `${m.startDate.year}-01-01` : '',
  popularity: m.popularity || 0,
  episodesCount: m.episodes || (m.nextAiringEpisode?.episode ? m.nextAiringEpisode.episode - 1 : 12),
  genres: (m.genres || []).map((g, idx) => ({ id: idx + 1, name: g })),
});

const PAGE_MEDIA_FIELDS = `
  id
  title { english romaji native }
  description(asHtml: false)
  coverImage { extraLarge large }
  bannerImage
  averageScore
  popularity
  episodes
  nextAiringEpisode { episode }
  startDate { year }
  genres
`;

// GET /api/anilist/home
router.get('/home', async (req, res) => {
  try {
    const query = `
      query {
        trending: Page(page: 1, perPage: 20) {
          media(type: ANIME, sort: TRENDING_DESC, status_not_in: [NOT_YET_RELEASED], isAdult: false) { ${PAGE_MEDIA_FIELDS} }
        }
        popular: Page(page: 1, perPage: 20) {
          media(type: ANIME, sort: POPULARITY_DESC, status_not_in: [NOT_YET_RELEASED], isAdult: false) { ${PAGE_MEDIA_FIELDS} }
        }
        topRated: Page(page: 1, perPage: 20) {
          media(type: ANIME, sort: SCORE_DESC, status_not_in: [NOT_YET_RELEASED], isAdult: false) { ${PAGE_MEDIA_FIELDS} }
        }
      }
    `;
    const data = await queryAniList(query);
    res.json({
      source: 'anilist',
      trending: (data.trending?.media || []).map(normalizeAnime),
      popular: (data.popular?.media || []).map(normalizeAnime),
      topRated: (data.topRated?.media || []).map(normalizeAnime),
    });
  } catch (error) {
    console.error('AniList home error:', error.message);
    res.status(502).json({ message: 'Failed to load AniList home.', trending: [], popular: [], topRated: [] });
  }
});

// GET /api/anilist/genres
router.get('/genres', async (req, res) => {
  try {
    const data = await queryAniList(`query { GenreCollection }`);
    const genres = (data.GenreCollection || []).filter((g) => g !== 'Hentai');
    res.json({ genres });
  } catch {
    res.json({
      genres: [
        'Action',
        'Adventure',
        'Comedy',
        'Drama',
        'Fantasy',
        'Horror',
        'Mecha',
        'Mystery',
        'Psychological',
        'Romance',
        'Sci-Fi',
        'Slice of Life',
        'Sports',
        'Supernatural',
        'Thriller',
      ],
    });
  }
});

// GET /api/anilist/search?q=...&page=1
router.get('/search', async (req, res) => {
  const { q = '', page = 1 } = req.query;
  if (!q.trim()) {
    return res.json({ source: 'anilist', results: [], page: 1, totalPages: 1, totalResults: 0 });
  }
  try {
    const query = `
      query ($search: String, $page: Int) {
        Page(page: $page, perPage: 24) {
          pageInfo { currentPage lastPage total hasNextPage }
          media(search: $search, type: ANIME, status_not_in: [NOT_YET_RELEASED], isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
            ${PAGE_MEDIA_FIELDS}
          }
        }
      }
    `;
    const data = await queryAniList(query, { search: q.trim(), page: Number(page) || 1 });
    const pageInfo = data.Page?.pageInfo || {};
    const results = (data.Page?.media || []).map(normalizeAnime);
    res.json({
      source: 'anilist',
      results,
      page: pageInfo.currentPage || 1,
      totalPages: pageInfo.lastPage || 1,
      totalResults: pageInfo.total || results.length,
    });
  } catch (error) {
    console.error('AniList search error:', error.message);
    res.status(502).json({ message: 'AniList search failed.', results: [], page: 1, totalPages: 1, totalResults: 0 });
  }
});

// GET /api/anilist/browse?genre=all&sort=POPULARITY_DESC&page=1
router.get('/browse', async (req, res) => {
  const { genre = 'all', sort = 'POPULARITY_DESC', page = 1 } = req.query;
  const allowedSorts = ['POPULARITY_DESC', 'TRENDING_DESC', 'SCORE_DESC', 'START_DATE_DESC'];
  const safeSort = allowedSorts.includes(sort) ? sort : 'POPULARITY_DESC';

  try {
    const query = `
      query ($page: Int, $sort: [MediaSort], $genre: String) {
        Page(page: $page, perPage: 24) {
          pageInfo { currentPage lastPage total hasNextPage }
          media(type: ANIME, status_not_in: [NOT_YET_RELEASED], isAdult: false, sort: $sort, genre: $genre) {
            ${PAGE_MEDIA_FIELDS}
          }
        }
      }
    `;
    const variables = {
      page: Number(page) || 1,
      sort: [safeSort],
      ...(genre && genre !== 'all' ? { genre } : {}),
    };
    const data = await queryAniList(query, variables);
    const pageInfo = data.Page?.pageInfo || {};
    res.json({
      source: 'anilist',
      results: (data.Page?.media || []).map(normalizeAnime),
      page: pageInfo.currentPage || 1,
      totalPages: Math.min(pageInfo.lastPage || 1, 200),
    });
  } catch (error) {
    res.status(502).json({ message: 'AniList browse failed.', results: [], page: 1, totalPages: 1 });
  }
});

// GET /api/anilist/details/:id
router.get('/details/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const query = `
      query ($id: Int) {
        Media(id: $id, type: ANIME) {
          id
          title { english romaji native }
          description(asHtml: false)
          coverImage { extraLarge large }
          bannerImage
          averageScore
          popularity
          episodes
          duration
          status
          format
          season
          seasonYear
          isAdult
          startDate { year month day }
          nextAiringEpisode { episode }
          genres
          studios(isMain: true) { nodes { name } }
          trailer { id site }
          characters(sort: [ROLE, FAVOURITES_DESC], perPage: 12) {
            edges {
              role
              node {
                id
                name { full }
                image { large }
              }
            }
          }
          streamingEpisodes {
            title
            thumbnail
          }
          recommendations(sort: RATING_DESC, perPage: 8) {
            nodes {
              mediaRecommendation {
                ${PAGE_MEDIA_FIELDS}
              }
            }
          }
        }
      }
    `;
    const data = await queryAniList(query, { id });
    const m = data.Media;
    if (!m) {
      return res.status(404).json({ message: 'Anime not found.' });
    }

    const base = normalizeAnime(m);
    const totalEps =
      m.episodes ||
      (m.nextAiringEpisode?.episode ? Math.max(1, m.nextAiringEpisode.episode - 1) : null) ||
      m.streamingEpisodes?.length ||
      12;

    const streamingMap = new Map();
    (m.streamingEpisodes || []).forEach((se, idx) => {
      streamingMap.set(idx + 1, { title: se.title, thumbnail: se.thumbnail });
    });

    const episodeList = Array.from({ length: Math.min(totalEps, 500) }, (_, idx) => {
      const epNum = idx + 1;
      const meta = streamingMap.get(epNum);
      return {
        id: `${m.id}-ep-${epNum}`,
        episodeNumber: epNum,
        name: meta?.title || `Episode ${epNum}`,
        overview: `${base.title} — Episode ${epNum}`,
        stillPath: meta?.thumbnail || base.backdropPath || base.posterPath,
        runtime: m.duration || 24,
      };
    });

    const cast = (m.characters?.edges || []).map((edge) => ({
      id: edge.node.id,
      name: edge.node.name?.full || 'Character',
      character: edge.role === 'MAIN' ? 'Main Role' : 'Supporting',
      profilePath: edge.node.image?.large || '',
    }));

    const videos =
      m.trailer?.site === 'youtube' && m.trailer?.id
        ? [{ id: m.trailer.id, key: m.trailer.id, name: `${base.title} Trailer`, type: 'Trailer', official: true }]
        : [];

    const similar = (m.recommendations?.nodes || [])
      .map((n) => n.mediaRecommendation)
      .filter(Boolean)
      .map(normalizeAnime);

    res.json({
      ...base,
      tagline: m.title?.romaji && m.title.romaji !== base.title ? m.title.romaji : '',
      status: m.status || '',
      format: m.format || 'TV',
      runtime: m.duration || 24,
      numberOfEpisodes: totalEps,
      maturityRating: m.isAdult ? '18+' : 'TV-14',
      spokenLanguages: ['Japanese'],
      productionCompanies: (m.studios?.nodes || []).map((s) => s.name),
      creators: [],
      cast,
      crew: [],
      videos,
      episodes: episodeList,
      seasons: [],
      similar,
    });
  } catch (error) {
    console.error('AniList details error:', error.message);
    res.status(502).json({ message: 'Failed to load anime details.' });
  }
});

export default router;
