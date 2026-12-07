import express from 'express';
import { fetchTMDB, normalizeItem } from '../utils/tmdbClient.js';
import {
  FALLBACK_GENRES,
  FALLBACK_TITLES,
  getFallbackDetails,
  getFallbackSeason,
} from '../utils/fallbackCatalog.js';

const router = express.Router();

const buildFallbackHome = () => {
  const movies = FALLBACK_TITLES.filter((t) => t.mediaType === 'movie').map((i) => normalizeItem(i, 'movie'));
  const series = FALLBACK_TITLES.filter((t) => t.mediaType === 'tv').map((i) => normalizeItem(i, 'tv'));
  const all = FALLBACK_TITLES.map((i) => normalizeItem(i));
  return {
    source: 'fallback',
    hero: FALLBACK_TITLES[0],
    rows: [
      { id: 'top10', title: 'Top 10 in StreamFlix Today', variant: 'top10', items: all.slice(0, 10) },
      { id: 'featured-picks', title: 'Featured Spotlight', items: all.filter((i) => i.id === 70523 || i.id === 1400940) },
      { id: 'trending-movies', title: 'Trending Movies Now', items: movies },
      { id: 'trending-tv', title: 'Binge-Worthy TV Series', items: series },
      { id: 'scifi', title: 'Sci-Fi & Cyberpunk Worlds', items: all.filter((i) => i.genreIds.includes(878) || i.genreIds.includes(10765)) },
      { id: 'crime', title: 'Crime & Mystery', items: all.filter((i) => i.genreIds.includes(80) || i.genreIds.includes(9648)) },
    ],
  };
};

// GET /api/tmdb/home
router.get('/home', async (req, res) => {
  try {
    const trendingAll = await fetchTMDB('/trending/all/day');
    const [
      trendingMovies,
      trendingTv,
      popularMovies,
      topRatedMovies,
      popularTv,
      actionMovies,
      sciFiMovies,
      comedyMovies,
      crimeTv,
      horrorMovies,
      animation,
      documentaries,
      hindiMovies,
      hindiTv,
      darkDetail,
      clayfaceDetail,
    ] = await Promise.all([
      fetchTMDB('/trending/movie/week'),
      fetchTMDB('/trending/tv/week'),
      fetchTMDB('/movie/popular'),
      fetchTMDB('/movie/top_rated'),
      fetchTMDB('/tv/popular'),
      fetchTMDB('/discover/movie', { with_genres: '28', sort_by: 'popularity.desc' }),
      fetchTMDB('/discover/movie', { with_genres: '878', sort_by: 'popularity.desc' }),
      fetchTMDB('/discover/movie', { with_genres: '35', sort_by: 'popularity.desc' }),
      fetchTMDB('/discover/tv', { with_genres: '80', sort_by: 'popularity.desc' }),
      fetchTMDB('/discover/movie', { with_genres: '27', sort_by: 'popularity.desc' }),
      fetchTMDB('/discover/movie', { with_genres: '16', sort_by: 'popularity.desc' }),
      fetchTMDB('/discover/movie', { with_genres: '99', sort_by: 'popularity.desc' }),
      fetchTMDB('/discover/movie', { with_original_language: 'hi', sort_by: 'popularity.desc' }),
      fetchTMDB('/discover/tv', { with_original_language: 'hi', sort_by: 'popularity.desc' }),
      fetchTMDB('/tv/70523').catch(() => null),
      fetchTMDB('/movie/1400940').catch(() => null),
    ]);

    const heroCandidates = (trendingAll.results || []).filter(
      (item) => (item.media_type === 'movie' || item.media_type === 'tv') && item.backdrop_path
    );
    const heroRaw = heroCandidates[0] || trendingMovies.results?.[0];
    const heroMediaType = heroRaw?.media_type || 'movie';

    let heroDetail = null;
    if (heroRaw?.id) {
      try {
        const detail = await fetchTMDB(`/${heroMediaType}/${heroRaw.id}`, {
          append_to_response: 'videos',
        });
        const trailer = (detail.videos?.results || []).find(
          (v) => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser')
        );
        heroDetail = {
          ...normalizeItem(detail, heroMediaType),
          genres: detail.genres || [],
          runtime: detail.runtime || detail.episode_run_time?.[0] || null,
          numberOfSeasons: detail.number_of_seasons || null,
          trailerKey: trailer?.key || null,
          tagline: detail.tagline || '',
        };
      } catch {
        heroDetail = normalizeItem(heroRaw, heroMediaType);
      }
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const mapList = (list, fallbackType) =>
      (list?.results || [])
        .filter((i) => {
          if (i.media_type === 'person' || (!i.poster_path && !i.backdrop_path)) return false;
          const relDate = i.release_date || i.first_air_date || '';
          if (relDate && relDate > todayStr) return false;
          return true;
        })
        .map((i) => normalizeItem(i, fallbackType));

    const featuredItems = [
      darkDetail ? normalizeItem(darkDetail, 'tv') : normalizeItem(getFallbackDetails('tv', 70523), 'tv'),
      clayfaceDetail
        ? normalizeItem(clayfaceDetail, 'movie')
        : normalizeItem(getFallbackDetails('movie', 1400940), 'movie'),
    ].filter(Boolean);

    res.json({
      source: 'live',
      hero: heroDetail,
      rows: [
        { id: 'top10', title: 'Top 10 in StreamFlix Today', variant: 'top10', items: mapList(trendingAll).slice(0, 10) },
        { id: 'featured-picks', title: 'Featured Spotlight', items: featuredItems },
        { id: 'trending-movies', title: 'Trending Movies Now', items: mapList(trendingMovies, 'movie') },
        { id: 'hindi-movies', title: 'Hindi & Bollywood Hits', items: mapList(hindiMovies, 'movie') },
        { id: 'hindi-tv', title: 'Hindi Web Series & Shows', items: mapList(hindiTv, 'tv') },
        { id: 'trending-tv', title: 'Binge-Worthy TV Series', items: mapList(trendingTv, 'tv') },
        { id: 'popular-movies', title: 'Blockbuster Movies', items: mapList(popularMovies, 'movie') },
        { id: 'popular-tv', title: 'Popular Series on StreamFlix', items: mapList(popularTv, 'tv') },
        { id: 'top-rated', title: 'Critically Acclaimed', items: mapList(topRatedMovies, 'movie') },
        { id: 'action', title: 'Action & Adrenaline', items: mapList(actionMovies, 'movie') },
        { id: 'scifi', title: 'Sci-Fi & Cyberpunk Worlds', items: mapList(sciFiMovies, 'movie') },
        { id: 'crime-tv', title: 'Crime & Mystery Series', items: mapList(crimeTv, 'tv') },
        { id: 'comedy', title: 'Comedy Favorites', items: mapList(comedyMovies, 'movie') },
        { id: 'horror', title: 'Chills & Thrillers', items: mapList(horrorMovies, 'movie') },
        { id: 'documentaries', title: 'Documentaries', items: mapList(documentaries, 'movie') },
      ],
    });
  } catch (error) {
    console.warn('TMDB home unreachable, serving fallback catalog:', error.message);
    res.json(buildFallbackHome());
  }
});

// GET /api/tmdb/genres
router.get('/genres', async (req, res) => {
  try {
    const [movieGenres, tvGenres] = await Promise.all([
      fetchTMDB('/genre/movie/list', {}, 60 * 60 * 1000),
      fetchTMDB('/genre/tv/list', {}, 60 * 60 * 1000),
    ]);
    res.json({
      source: 'live',
      movie: movieGenres.genres || [],
      tv: tvGenres.genres || [],
    });
  } catch {
    res.json({ source: 'fallback', ...FALLBACK_GENRES });
  }
});

// GET /api/tmdb/browse/:type (movie | tv | new)
router.get('/browse/:type', async (req, res) => {
  const { type } = req.params;
  const { genre, sort = 'popularity.desc', page = 1, lang = 'all' } = req.query;
  try {
    if (type === 'new') {
      const [upcomingMovies, airingTodayTv, trending] = await Promise.all([
        fetchTMDB('/movie/upcoming', { page }),
        fetchTMDB('/tv/on_the_air', { page }),
        fetchTMDB('/trending/all/week', { page }),
      ]);
      return res.json({
        source: 'live',
        results: [
          ...(trending.results || [])
            .filter((i) => i.media_type === 'movie' || i.media_type === 'tv')
            .map((i) => normalizeItem(i)),
          ...(upcomingMovies.results || []).map((i) => normalizeItem(i, 'movie')),
          ...(airingTodayTv.results || []).map((i) => normalizeItem(i, 'tv')),
        ].filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id && x.mediaType === item.mediaType) === idx),
        page: Number(page),
        totalPages: trending.total_pages || 1,
      });
    }

    const mediaType = type === 'tv' ? 'tv' : 'movie';
    const todayStr = new Date().toISOString().slice(0, 10);
    const params = {
      sort_by: sort,
      page,
      'vote_count.gte': sort === 'vote_average.desc' ? 150 : 20,
      ...(mediaType === 'tv' ? { 'first_air_date.lte': todayStr } : { 'primary_release_date.lte': todayStr }),
    };
    if (genre && genre !== 'all') {
      params.with_genres = genre;
    }
    if (lang && lang !== 'all') {
      params.with_original_language = lang;
    }

    const data = await fetchTMDB(`/discover/${mediaType}`, params);
    res.json({
      source: 'live',
      results: (data.results || [])
        .filter((i) => i.poster_path || i.backdrop_path)
        .map((i) => normalizeItem(i, mediaType)),
      page: data.page || 1,
      totalPages: Math.min(data.total_pages || 1, 500),
    });
  } catch {
    let list = FALLBACK_TITLES;
    if (type === 'movie' || type === 'tv') {
      list = list.filter((i) => i.mediaType === type);
    }
    if (genre && genre !== 'all') {
      list = list.filter((i) => i.genreIds.includes(Number(genre)));
    }
    res.json({
      source: 'fallback',
      results: list.map((i) => normalizeItem(i)),
      page: 1,
      totalPages: 1,
    });
  }
});

// GET /api/tmdb/search?q=...&page=...&type=all|movie|tv
router.get('/search', async (req, res) => {
  const { q = '', page = 1, type = 'all' } = req.query;
  if (!q.trim()) {
    return res.json({ source: 'live', results: [], page: 1, totalPages: 1, totalResults: 0 });
  }
  try {
    const endpoint =
      type === 'movie' ? '/search/movie' : type === 'tv' ? '/search/tv' : '/search/multi';
    const fallbackMediaType = type === 'movie' ? 'movie' : type === 'tv' ? 'tv' : null;

    const data = await fetchTMDB(endpoint, {
      query: q.trim(),
      page,
      include_adult: false,
    });
    const results = (data.results || [])
      .filter((i) => i.media_type !== 'person')
      .map((i) => normalizeItem(i, fallbackMediaType));

    res.json({
      source: 'live',
      results,
      page: data.page || 1,
      totalPages: data.total_pages || 1,
      totalResults: data.total_results || results.length,
    });
  } catch {
    const lower = q.trim().toLowerCase();
    const results = FALLBACK_TITLES.filter((t) => {
      const matchesType = type === 'all' || t.mediaType === type;
      const matchesText =
        t.title.toLowerCase().includes(lower) ||
        t.overview.toLowerCase().includes(lower);
      return matchesType && matchesText;
    }).map((i) => normalizeItem(i));
    res.json({
      source: 'fallback',
      results,
      page: 1,
      totalPages: 1,
      totalResults: results.length,
    });
  }
});

// GET /api/tmdb/details/:mediaType/:id
router.get('/details/:mediaType/:id', async (req, res) => {
  const { mediaType, id } = req.params;
  const type = mediaType === 'tv' ? 'tv' : 'movie';
  try {
    const data = await fetchTMDB(`/${type}/${id}`, {
      append_to_response: 'videos,credits,similar,recommendations,content_ratings,release_dates,external_ids',
    });

    const cast = (data.credits?.cast || []).slice(0, 14).map((person) => ({
      id: person.id,
      name: person.name,
      character: person.character,
      profilePath: person.profile_path || '',
    }));

    const crew = (data.credits?.crew || [])
      .filter((c) => ['Director', 'Executive Producer', 'Screenplay', 'Writer'].includes(c.job))
      .slice(0, 6)
      .map((c) => ({ id: c.id, name: c.name, job: c.job }));

    const videos = (data.videos?.results || [])
      .filter((v) => v.site === 'YouTube')
      .slice(0, 8)
      .map((v) => ({
        id: v.id,
        key: v.key,
        name: v.name,
        type: v.type,
        official: v.official,
      }));

    let maturityRating = data.adult ? '18+' : 'PG-13';
    if (type === 'tv') {
      const usRating = (data.content_ratings?.results || []).find((r) => r.iso_3166_1 === 'US');
      if (usRating?.rating) maturityRating = usRating.rating;
    } else {
      const usRel = (data.release_dates?.results || []).find((r) => r.iso_3166_1 === 'US');
      const cert = usRel?.release_dates?.find((d) => d.certification)?.certification;
      if (cert) maturityRating = cert;
    }

    const similarRaw =
      (data.recommendations?.results?.length ? data.recommendations.results : data.similar?.results) || [];
    const similar = similarRaw
      .filter((i) => i.poster_path || i.backdrop_path)
      .slice(0, 12)
      .map((i) => normalizeItem(i, type));

    const seasons = (data.seasons || [])
      .filter((s) => s.season_number >= 1)
      .map((s) => ({
        id: s.id,
        seasonNumber: s.season_number,
        name: s.name,
        episodeCount: s.episode_count,
        airDate: s.air_date,
        overview: s.overview,
        posterPath: s.poster_path || '',
      }));

    res.json({
      ...normalizeItem(data, type),
      tagline: data.tagline || '',
      status: data.status || '',
      genres: data.genres || [],
      runtime: data.runtime || data.episode_run_time?.[0] || null,
      numberOfSeasons: data.number_of_seasons || null,
      numberOfEpisodes: data.number_of_episodes || null,
      maturityRating,
      spokenLanguages: (data.spoken_languages || []).map((l) => l.english_name || l.name),
      productionCompanies: (data.production_companies || []).slice(0, 4).map((c) => c.name),
      creators: (data.created_by || []).map((c) => c.name),
      imdbId: data.external_ids?.imdb_id || data.imdb_id || null,
      cast,
      crew,
      videos,
      seasons,
      similar,
    });
  } catch {
    res.json(getFallbackDetails(type, id));
  }
});

// GET /api/tmdb/tv/:id/season/:seasonNumber
router.get('/tv/:id/season/:seasonNumber', async (req, res) => {
  const { id, seasonNumber } = req.params;
  try {
    const data = await fetchTMDB(`/tv/${id}/season/${seasonNumber}`);
    res.json({
      id: data.id,
      seasonNumber: data.season_number,
      name: data.name,
      overview: data.overview,
      airDate: data.air_date,
      episodes: (data.episodes || []).map((ep) => ({
        id: ep.id,
        episodeNumber: ep.episode_number,
        seasonNumber: ep.season_number,
        name: ep.name,
        overview: ep.overview || 'No episode description available.',
        stillPath: ep.still_path || '',
        runtime: ep.runtime || null,
        airDate: ep.air_date || '',
        voteAverage: ep.vote_average ? Number(ep.vote_average.toFixed(1)) : 0,
      })),
    });
  } catch {
    res.json(getFallbackSeason(id, seasonNumber));
  }
});

export default router;
