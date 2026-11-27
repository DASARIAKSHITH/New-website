const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const FEEDS = {
    top: 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en',
    global: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-IN&gl=IN&ceid=IN:en',
    national: 'https://news.google.com/rss/headlines/section/topic/NATION?hl=en-IN&gl=IN&ceid=IN:en'
};

const SPOTLIGHT_TOPICS = {
    exams: {
        label: 'Exams & Careers',
        query: 'CBSE OR JEE OR NEET OR board exam OR university results OR scholarship India',
        fallbackQuery: 'exam results students India'
    },
    entertainment: {
        label: 'Gaming & Movies',
        query: 'upcoming video games OR GTA 6 OR Marvel OR upcoming movie OTT release',
        fallbackQuery: 'new movies gaming release'
    },
    tech: {
        label: 'Tech, AI & Space',
        query: 'AI breakthrough OR new smartphone launch OR ISRO space mission OR tech launch',
        fallbackQuery: 'AI technology smartphone launch'
    },
    changes: {
        label: 'Big Changes & Rules',
        query: 'new rules India OR education policy changes OR exam pattern change OR major update',
        fallbackQuery: 'India new rules policy update'
    }
};

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const ANN_NEWS_RSS = 'https://www.animenewsnetwork.com/news/rss.xml?ann-edition=w';
const ANN_ALL_RSS = 'https://www.animenewsnetwork.com/all/rss.xml?ann-edition=w';

const ANILIST_QUERY = `
query ($page: Int, $perPage: Int, $search: String, $sort: [MediaSort], $status: MediaStatus) {
  Page(page: $page, perPage: $perPage) {
    media(type: ANIME, isAdult: false, search: $search, sort: $sort, status: $status) {
      id
      siteUrl
      title {
        english
        romaji
        native
      }
      coverImage {
        large
        extraLarge
        color
      }
      bannerImage
      format
      status
      episodes
      duration
      season
      seasonYear
      averageScore
      popularity
      genres
      studios(isMain: true) {
        nodes {
          name
        }
      }
      nextAiringEpisode {
        episode
        airingAt
        timeUntilAiring
      }
      description(asHtml: false)
    }
  }
}
`;

// In-memory TTL cache and in-flight deduplication map
const NEWS_CACHE_TTL_MS = 2 * 60 * 1000;
const ANIME_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 100;
const MAX_ITEMS_RETURNED = 18;
const UPSTREAM_TIMEOUT_MS = 9000;

const responseCache = new Map();
const inFlightRequests = new Map();

app.disable('x-powered-by');
app.use(cors());
app.use(express.json());

function decodeHtmlEntities(str) {
    if (!str) return '';
    return str
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
            const code = Number.parseInt(hex, 16);
            return Number.isFinite(code) ? String.fromCodePoint(code) : '';
        })
        .replace(/&#(\d+);/g, (_, dec) => {
            const code = Number.parseInt(dec, 10);
            return Number.isFinite(code) ? String.fromCodePoint(code) : '';
        })
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&');
}

function cleanText(str) {
    return decodeHtmlEntities(str)
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function extractTag(block, tagName) {
    const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
    const match = block.match(regex);
    return match ? decodeHtmlEntities(match[1]).trim() : '';
}

function parseRssItems(xml, limit = MAX_ITEMS_RETURNED, extraFields = {}) {
    const items = [];
    const seenLinks = new Set();
    const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];

    for (const block of itemMatches) {
        if (items.length >= limit) break;

        const title = extractTag(block, 'title');
        const link = extractTag(block, 'link');
        if (!title || !link || seenLinks.has(link)) continue;

        seenLinks.add(link);
        const pubDate = extractTag(block, 'pubDate');
        const description = extractTag(block, 'description');
        const source = extractTag(block, 'source') || extractTag(block, 'category');

        const mediaMatch = block.match(/<(?:media:content|media:thumbnail|enclosure)[^>]+url=["']([^"']+)["']/i);
        const newsImgTag = extractTag(block, 'News:Image');
        const thumbnail = mediaMatch ? decodeHtmlEntities(mediaMatch[1]) : newsImgTag;

        items.push({
            title,
            link,
            pubDate,
            description,
            author: source,
            thumbnail,
            ...extraFields
        });
    }

    return items;
}

function getCacheKey(prefix, category, query = '') {
    return `${prefix}:${category}:${String(query).trim().toLowerCase()}`;
}

function setCache(key, items, ttlMs) {
    if (!Array.isArray(items) || items.length === 0) return;

    if (responseCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = responseCache.keys().next().value;
        responseCache.delete(oldestKey);
    }
    responseCache.set(key, {
        items,
        ttlMs,
        timestamp: Date.now()
    });
}

async function resolveWithCache(key, ttlMs, forceRefresh, fetcher) {
    const cached = responseCache.get(key);
    const isFresh = cached && (Date.now() - cached.timestamp < (cached.ttlMs || ttlMs));

    if (!forceRefresh && isFresh) {
        return { items: cached.items, cacheState: 'HIT' };
    }

    if (inFlightRequests.has(key)) {
        const items = await inFlightRequests.get(key);
        return { items, cacheState: 'COALESCED' };
    }

    const promise = (async () => {
        try {
            const items = await fetcher();
            if (Array.isArray(items) && items.length > 0) {
                setCache(key, items, ttlMs);
            }
            return items;
        } finally {
            inFlightRequests.delete(key);
        }
    })();

    inFlightRequests.set(key, promise);

    try {
        const items = await promise;
        if ((!items || items.length === 0) && cached && cached.items.length > 0) {
            return { items: cached.items, cacheState: 'STALE' };
        }
        return { items: items || [], cacheState: 'MISS' };
    } catch (error) {
        if (cached && cached.items.length > 0) {
            return { items: cached.items, cacheState: 'STALE' };
        }
        throw error;
    }
}

async function fetchRssFeed(rssUrl, limit = MAX_ITEMS_RETURNED, extraFields = {}) {
    const response = await fetch(rssUrl, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            'Accept': 'application/rss+xml, application/xml, text/xml'
        },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
    });

    if (!response.ok) {
        const err = new Error(`Upstream RSS responded with status ${response.status}`);
        err.statusCode = response.status;
        throw err;
    }

    const xml = await response.text();
    return parseRssItems(xml, limit, extraFields);
}

function buildSearchRssUrl(query) {
    return `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
}

async function fetchSpotlightItems(topic) {
    if (topic === 'all' || !SPOTLIGHT_TOPICS[topic]) {
        const entries = Object.entries(SPOTLIGHT_TOPICS);
        const results = await Promise.allSettled(
            entries.map(([key, cfg]) =>
                fetchRssFeed(buildSearchRssUrl(cfg.query), 4, {
                    topicKey: key,
                    topicLabel: cfg.label
                })
            )
        );

        const buckets = results
            .filter((r) => r.status === 'fulfilled' && Array.isArray(r.value) && r.value.length > 0)
            .map((r) => r.value);

        const seen = new Set();
        const items = [];
        const maxLen = Math.max(0, ...buckets.map((b) => b.length));

        for (let i = 0; i < maxLen; i++) {
            for (const bucket of buckets) {
                const item = bucket[i];
                if (item && !seen.has(item.link)) {
                    seen.add(item.link);
                    items.push(item);
                }
            }
        }

        if (items.length > 0) {
            return items.slice(0, 8);
        }

        // Fallback if Google search RSS blocked/empty across all 4 queries
        const fallbackItems = await fetchRssFeed(
            buildSearchRssUrl('India technology exams movies'),
            8,
            { topicKey: 'changes', topicLabel: 'Trending' }
        ).catch(() => []);

        if (fallbackItems.length > 0) {
            return fallbackItems.slice(0, 8);
        }

        return fetchRssFeed(FEEDS.top, 8, {
            topicKey: 'changes',
            topicLabel: 'Trending'
        });
    }

    const cfg = SPOTLIGHT_TOPICS[topic];
    let items = await fetchRssFeed(buildSearchRssUrl(cfg.query), 8, {
        topicKey: topic,
        topicLabel: cfg.label
    }).catch(() => []);

    if (!items.length && cfg.fallbackQuery) {
        items = await fetchRssFeed(buildSearchRssUrl(cfg.fallbackQuery), 8, {
            topicKey: topic,
            topicLabel: cfg.label
        });
    }

    return items;
}

function normalizeAniListMedia(media) {
    const title = media.title?.english || media.title?.romaji || media.title?.native || 'Untitled Anime';
    const altTitle = media.title?.romaji && media.title.romaji !== title ? media.title.romaji : '';
    const studio = media.studios?.nodes?.[0]?.name || 'Anime Studio';
    const rawDesc = cleanText(media.description || '');
    const cleanDesc = rawDesc.replace(/\(Source:[^)]+\)\s*$/i, '').trim();

    return {
        kind: 'anime',
        id: media.id,
        title,
        altTitle,
        siteUrl: media.siteUrl || `https://anilist.co/anime/${media.id}`,
        coverImage: media.coverImage?.extraLarge || media.coverImage?.large || '',
        bannerImage: media.bannerImage || '',
        accentColor: media.coverImage?.color || '',
        format: media.format || 'TV',
        status: media.status || 'UNKNOWN',
        episodes: media.episodes || null,
        duration: media.duration || null,
        season: media.season || '',
        seasonYear: media.seasonYear || null,
        averageScore: media.averageScore || null,
        genres: Array.isArray(media.genres) ? media.genres.slice(0, 3) : [],
        studio,
        nextAiringEpisode: media.nextAiringEpisode || null,
        description: cleanDesc || 'No synopsis available yet.'
    };
}

async function fetchAniListAnime(mode, query = '') {
    const variables = {
        page: 1,
        perPage: 12
    };

    if (mode === 'search' && query) {
        variables.search = query;
        variables.sort = ['POPULARITY_DESC', 'SCORE_DESC'];
    } else if (mode === 'airing') {
        variables.status = 'RELEASING';
        variables.sort = ['POPULARITY_DESC', 'TRENDING_DESC'];
    } else if (mode === 'upcoming') {
        variables.status = 'NOT_YET_RELEASED';
        variables.sort = ['POPULARITY_DESC'];
    } else if (mode === 'top') {
        variables.sort = ['SCORE_DESC', 'POPULARITY_DESC'];
    } else {
        variables.sort = ['TRENDING_DESC', 'POPULARITY_DESC'];
    }

    const response = await fetch(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'User-Agent': 'DailyNewsDashboard/1.0'
        },
        body: JSON.stringify({ query: ANILIST_QUERY, variables }),
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
    });

    if (!response.ok) {
        throw new Error(`AniList responded with status ${response.status}`);
    }

    const payload = await response.json();
    if (payload.errors?.length) {
        throw new Error(payload.errors[0].message || 'AniList GraphQL error');
    }

    const mediaList = payload?.data?.Page?.media || [];
    return mediaList.map(normalizeAniListMedia);
}

async function fetchAnimeNews() {
    let items = await fetchRssFeed(ANN_NEWS_RSS, 12, { kind: 'anime-news', sourceLabel: 'Anime News Network' }).catch(() => []);
    if (!items.length) {
        items = await fetchRssFeed(ANN_ALL_RSS, 12, { kind: 'anime-news', sourceLabel: 'Anime News Network' }).catch(() => []);
    }
    if (!items.length) {
        items = await fetchRssFeed(
            buildSearchRssUrl('anime news OR Crunchyroll OR new anime season'),
            12,
            { kind: 'anime-news', sourceLabel: 'Google News Anime' }
        );
    }
    return items.map((item) => ({
        ...item,
        kind: 'anime-news',
        description: cleanText(item.description || '')
    }));
}

function sendApiResponse(res, items, cacheState, forceRefresh) {
    res.setHeader('X-Cache', cacheState);
    if (!forceRefresh) {
        res.setHeader('Cache-Control', 'public, max-age=60');
    } else {
        res.setHeader('Cache-Control', 'no-cache');
    }
    res.json({ status: 'ok', cached: cacheState === 'HIT' || cacheState === 'STALE', items });
}

app.get('/', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'dashboard.html'));
});

app.get('/api/news', async (req, res) => {
    const category = String(req.query.category || 'top');
    const query = String(req.query.q || '').trim();
    const forceRefresh = req.query.refresh === '1';

    const cacheKey = getCacheKey('news', category, query);
    let rssUrl = FEEDS[category] || FEEDS.top;
    if (category === 'search' && query) {
        rssUrl = buildSearchRssUrl(query);
    }

    try {
        const { items, cacheState } = await resolveWithCache(
            cacheKey,
            NEWS_CACHE_TTL_MS,
            forceRefresh,
            () => fetchRssFeed(rssUrl)
        );
        sendApiResponse(res, items, cacheState, forceRefresh);
    } catch (error) {
        console.error('Error fetching RSS feed:', error.message);
        res.status(502).json({
            status: 'error',
            message: 'Unable to fetch live news feed right now.'
        });
    }
});

app.get('/api/spotlight', async (req, res) => {
    const topic = String(req.query.topic || 'all').toLowerCase();
    const forceRefresh = req.query.refresh === '1';
    const cacheKey = getCacheKey('spotlight', topic);

    try {
        const { items, cacheState } = await resolveWithCache(
            cacheKey,
            NEWS_CACHE_TTL_MS,
            forceRefresh,
            () => fetchSpotlightItems(topic)
        );

        if (!items.length) {
            return res.status(502).json({
                status: 'error',
                message: 'Spotlight feeds returned no stories right now.'
            });
        }

        sendApiResponse(res, items, cacheState, forceRefresh);
    } catch (error) {
        console.error('Error fetching spotlight feed:', error.message);
        res.status(502).json({
            status: 'error',
            message: 'Unable to fetch spotlight updates right now.'
        });
    }
});

app.get('/api/anime', async (req, res) => {
    const mode = String(req.query.mode || 'trending').toLowerCase();
    const query = String(req.query.q || '').trim();
    const forceRefresh = req.query.refresh === '1';

    const effectiveMode = mode === 'search' && !query ? 'trending' : mode;
    const cacheKey = getCacheKey('anime', effectiveMode, query);
    const ttlMs = effectiveMode === 'news' ? NEWS_CACHE_TTL_MS : ANIME_CACHE_TTL_MS;

    try {
        const { items, cacheState } = await resolveWithCache(
            cacheKey,
            ttlMs,
            forceRefresh,
            () => (effectiveMode === 'news' ? fetchAnimeNews() : fetchAniListAnime(effectiveMode, query))
        );
        sendApiResponse(res, items, cacheState, forceRefresh);
    } catch (error) {
        console.error('Error fetching anime data:', error.message);
        res.status(502).json({
            status: 'error',
            message: 'Unable to fetch anime data right now.'
        });
    }
});

app.use(express.static(__dirname, {
    maxAge: '1h',
    setHeaders(res, filePath) {
        if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
        }
    }
}));

function prewarmCaches() {
    Promise.allSettled([
        resolveWithCache(getCacheKey('news', 'top'), NEWS_CACHE_TTL_MS, false, () => fetchRssFeed(FEEDS.top)),
        resolveWithCache(getCacheKey('spotlight', 'all'), NEWS_CACHE_TTL_MS, false, () => fetchSpotlightItems('all')),
        resolveWithCache(getCacheKey('anime', 'trending'), ANIME_CACHE_TTL_MS, false, () => fetchAniListAnime('trending'))
    ]).catch(() => {});
}

app.listen(PORT, () => {
    console.log(`\nDailyNews server running at http://localhost:${PORT}`);
    prewarmCaches();
});
