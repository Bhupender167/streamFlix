import axios from 'axios';
import { buildCacheKey, cachedFetch } from './cache';

const TMDB_KEY = '7250409e02af2183ea18864b625fb281';
const tmdbDirectApi = axios.create({
  baseURL: 'https://api.tmdb.org/3',
  timeout: 7000,
});

// Session flag: once browser-direct TMDB succeeds, avoid waiting on blocked OS backend
let directPreferred = false;
export const isDirectTMDBPreferred = () => directPreferred;
export const setDirectTMDBPreferred = (val) => {
  directPreferred = Boolean(val);
};

const normalize = (item, fallbackType = null) => ({
  id: item.id,
  mediaType: item.media_type || fallbackType || (item.first_air_date ? 'tv' : 'movie'),
  title: item.title || item.name || item.original_title || item.original_name || 'Untitled',
  overview: item.overview || '',
  posterPath: item.poster_path || '',
  backdropPath: item.backdrop_path || '',
  voteAverage: typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 0,
  voteCount: item.vote_count || 0,
  releaseDate: item.release_date || item.first_air_date || '',
  popularity: item.popularity || 0,
  genreIds: item.genre_ids || (item.genres ? item.genres.map((g) => g.id) : []),
  originalLanguage: item.original_language || '',
  adult: Boolean(item.adult),
});

const TMDB_DIRECT_TTL_MS = 15 * 60 * 1000;

const getDirect = (endpoint, params = {}) => {
  const key = buildCacheKey(`tmdb_direct:${endpoint}`, params);
  return cachedFetch(
    key,
    () =>
      tmdbDirectApi
        .get(endpoint, { params: { api_key: TMDB_KEY, language: 'en-US', ...params } })
        .then((r) => {
          directPreferred = true;
          return r.data;
        }),
    { ttlMs: TMDB_DIRECT_TTL_MS, persist: true }
  );
};

export const tryDirectTMDBHome = async () => {
  const [
    trendingAll,
    trendingMovies,
    trendingTv,
    popularMovies,
    popularTv,
    topRatedMovies,
    actionMovies,
    sciFiMovies,
    comedyMovies,
    crimeTv,
    horrorMovies,
    animation,
    darkDetail,
    clayfaceDetail,
  ] = await Promise.all([
    getDirect('/trending/all/day'),
    getDirect('/trending/movie/week'),
    getDirect('/trending/tv/week'),
    getDirect('/movie/popular'),
    getDirect('/tv/popular'),
    getDirect('/movie/top_rated'),
    getDirect('/discover/movie', { with_genres: '28', sort_by: 'popularity.desc' }),
    getDirect('/discover/movie', { with_genres: '878', sort_by: 'popularity.desc' }),
    getDirect('/discover/movie', { with_genres: '35', sort_by: 'popularity.desc' }),
    getDirect('/discover/tv', { with_genres: '80', sort_by: 'popularity.desc' }),
    getDirect('/discover/movie', { with_genres: '27', sort_by: 'popularity.desc' }),
    getDirect('/discover/movie', { with_genres: '16', sort_by: 'popularity.desc' }),
    getDirect('/tv/70523').catch(() => null),
    getDirect('/movie/1400940').catch(() => null),
  ]);

  const heroRaw = (trendingAll.results || []).find(
    (i) => (i.media_type === 'movie' || i.media_type === 'tv') && i.backdrop_path
  );
  const heroType = heroRaw?.media_type || 'movie';
  let hero = heroRaw ? normalize(heroRaw, heroType) : null;
  if (heroRaw?.id) {
    try {
      const detail = await getDirect(`/${heroType}/${heroRaw.id}`, { append_to_response: 'videos' });
      const trailer = (detail.videos?.results || []).find(
        (v) => v.site === 'YouTube' && (v.type === 'Trailer' || v.type === 'Teaser')
      );
      hero = {
        ...normalize(detail, heroType),
        genres: detail.genres || [],
        runtime: detail.runtime || detail.episode_run_time?.[0] || null,
        numberOfSeasons: detail.number_of_seasons || null,
        trailerKey: trailer?.key || null,
        tagline: detail.tagline || '',
      };
    } catch {
      // keep basic hero
    }
  }

  const mapList = (res, fallbackType) =>
    (res?.results || [])
      .filter((i) => i.media_type !== 'person' && (i.poster_path || i.backdrop_path))
      .map((i) => normalize(i, fallbackType));

  const featuredItems = [
    darkDetail
      ? normalize(darkDetail, 'tv')
      : {
          id: 70523,
          mediaType: 'tv',
          title: 'Dark',
          overview:
            'A missing child sets four families on a frantic hunt for answers as they unearth a mind-bending mystery that spans three generations.',
          posterPath: '/wiiyc3m6HKaQhFBYeuM7ySCNQsG.jpg',
          backdropPath: '/3jDXL4Xvj3AzDOF6UH1xeyHW8MH.jpg',
          voteAverage: 8.4,
          voteCount: 6500,
          releaseDate: '2017-12-01',
          popularity: 820,
          genreIds: [80, 18, 10765, 9648],
          originalLanguage: 'de',
          adult: false,
        },
    clayfaceDetail
      ? normalize(clayfaceDetail, 'movie')
      : {
          id: 1400940,
          mediaType: 'movie',
          title: 'Clayface',
          overview:
            "A rising Gotham actor's desperate bid to save his career turns tragic when a radical treatment transforms his body into malleable clay.",
          posterPath: '/9l1NuFjel2j89hiuiJbsxfblqjy.jpg',
          backdropPath: '/egKlexikp6Gty2xgd7TacPnS3oF.jpg',
          voteAverage: 7.5,
          voteCount: 100,
          releaseDate: '2026-10-19',
          popularity: 780,
          genreIds: [27, 53, 878],
          originalLanguage: 'en',
          adult: false,
        },
  ];

  return {
    source: 'live-browser',
    hero,
    rows: [
      { id: 'top10', title: 'Top 10 in StreamFlix Today', variant: 'top10', items: mapList(trendingAll).slice(0, 10) },
      { id: 'featured-picks', title: 'Featured Spotlight', items: featuredItems },
      { id: 'trending-movies', title: 'Trending Movies Now', items: mapList(trendingMovies, 'movie') },
      { id: 'trending-tv', title: 'Binge-Worthy TV Series', items: mapList(trendingTv, 'tv') },
      { id: 'popular-movies', title: 'Blockbuster Movies', items: mapList(popularMovies, 'movie') },
      { id: 'popular-tv', title: 'Popular Series on StreamFlix', items: mapList(popularTv, 'tv') },
      { id: 'top-rated', title: 'Critically Acclaimed', items: mapList(topRatedMovies, 'movie') },
      { id: 'action', title: 'Action & Adrenaline', items: mapList(actionMovies, 'movie') },
      { id: 'scifi', title: 'Sci-Fi & Cyberpunk Worlds', items: mapList(sciFiMovies, 'movie') },
      { id: 'crime-tv', title: 'Crime & Mystery Series', items: mapList(crimeTv, 'tv') },
      { id: 'comedy', title: 'Comedy Favorites', items: mapList(comedyMovies, 'movie') },
      { id: 'horror', title: 'Chills & Thrillers', items: mapList(horrorMovies, 'movie') },
      { id: 'animation', title: 'Animated Features', items: mapList(animation, 'movie') },
    ],
  };
};

export const tryDirectTMDBSearch = async (q, page = 1, type = 'all') => {
  const endpoint =
    type === 'movie' ? '/search/movie' : type === 'tv' ? '/search/tv' : '/search/multi';
  const fallbackMediaType = type === 'movie' ? 'movie' : type === 'tv' ? 'tv' : null;
  const data = await getDirect(endpoint, {
    query: q.trim(),
    page,
    include_adult: false,
  });

  const results = (data.results || [])
    .filter((i) => i.media_type !== 'person')
    .map((i) => normalize(i, fallbackMediaType));

  return {
    source: 'live-browser',
    results,
    page: data.page || 1,
    totalPages: data.total_pages || 1,
    totalResults: data.total_results || results.length,
  };
};

export const tryDirectTMDBGenres = async () => {
  const [movieGenres, tvGenres] = await Promise.all([
    getDirect('/genre/movie/list'),
    getDirect('/genre/tv/list'),
  ]);
  return {
    source: 'live-browser',
    movie: movieGenres.genres || [],
    tv: tvGenres.genres || [],
  };
};

export const tryDirectTMDBBrowse = async (type, genre = 'all', sort = 'popularity.desc', page = 1, lang = 'all') => {
  if (type === 'new') {
    const [upcomingMovies, airingTodayTv, trending] = await Promise.all([
      getDirect('/movie/upcoming', { page }),
      getDirect('/tv/on_the_air', { page }),
      getDirect('/trending/all/week', { page }),
    ]);
    return {
      source: 'live-browser',
      results: [
        ...(trending.results || [])
          .filter((i) => i.media_type === 'movie' || i.media_type === 'tv')
          .map((i) => normalize(i)),
        ...(upcomingMovies.results || []).map((i) => normalize(i, 'movie')),
        ...(airingTodayTv.results || []).map((i) => normalize(i, 'tv')),
      ].filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id && x.mediaType === item.mediaType) === idx),
      page: Number(page),
      totalPages: trending.total_pages || 1,
    };
  }

  const mediaType = type === 'tv' ? 'tv' : 'movie';
  const params = {
    sort_by: sort,
    page,
    'vote_count.gte': sort === 'vote_average.desc' ? 150 : 20,
  };
  if (genre && genre !== 'all') {
    params.with_genres = genre;
  }
  if (lang && lang !== 'all') {
    params.with_original_language = lang;
  }

  const data = await getDirect(`/discover/${mediaType}`, params);
  return {
    source: 'live-browser',
    results: (data.results || [])
      .filter((i) => i.poster_path || i.backdrop_path)
      .map((i) => normalize(i, mediaType)),
    page: data.page || 1,
    totalPages: Math.min(data.total_pages || 1, 500),
  };
};

export const tryDirectTMDBDetails = async (mediaType, id) => {
  const type = mediaType === 'tv' ? 'tv' : 'movie';
  const data = await getDirect(`/${type}/${id}`, {
    append_to_response: 'videos,credits,similar,recommendations,content_ratings,release_dates',
  });
  const cast = (data.credits?.cast || []).slice(0, 14).map((p) => ({
    id: p.id,
    name: p.name,
    character: p.character,
    profilePath: p.profile_path || '',
  }));
  const crew = (data.credits?.crew || [])
    .filter((c) => ['Director', 'Executive Producer', 'Screenplay', 'Writer'].includes(c.job))
    .slice(0, 6)
    .map((c) => ({ id: c.id, name: c.name, job: c.job }));
  const videos = (data.videos?.results || [])
    .filter((v) => v.site === 'YouTube')
    .slice(0, 8)
    .map((v) => ({ id: v.id, key: v.key, name: v.name, type: v.type, official: v.official }));
  const similarRaw =
    (data.recommendations?.results?.length ? data.recommendations.results : data.similar?.results) || [];
  const similar = similarRaw
    .filter((i) => i.poster_path || i.backdrop_path)
    .slice(0, 12)
    .map((i) => normalize(i, type));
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

  return {
    ...normalize(data, type),
    tagline: data.tagline || '',
    status: data.status || '',
    genres: data.genres || [],
    runtime: data.runtime || data.episode_run_time?.[0] || null,
    numberOfSeasons: data.number_of_seasons || null,
    numberOfEpisodes: data.number_of_episodes || null,
    maturityRating: data.adult ? '18+' : 'PG-13',
    spokenLanguages: (data.spoken_languages || []).map((l) => l.english_name || l.name),
    productionCompanies: (data.production_companies || []).slice(0, 4).map((c) => c.name),
    creators: (data.created_by || []).map((c) => c.name),
    cast,
    crew,
    videos,
    seasons,
    similar,
  };
};

export const tryDirectTMDBSeason = async (id, seasonNumber) => {
  const data = await getDirect(`/tv/${id}/season/${seasonNumber}`);
  return {
    id: data.id,
    seasonNumber: data.season_number,
    name: data.name,
    overview: data.overview,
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
  };
};
