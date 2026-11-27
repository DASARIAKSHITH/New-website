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
        query: 'CBSE OR JEE OR NEET OR board exam OR university results OR scholarship India'
    },
    entertainment: {
        label: 'Gaming & Movies',
        query: 'upcoming video games OR GTA 6 OR Marvel OR upcoming movie OTT release'
    },
    tech: {
        label: 'Tech, AI & Space',
        query: 'AI breakthrough OR new smartphone launch OR ISRO space mission OR tech launch'
    },
    changes: {
        label: 'Big Changes & Rules',
        query: 'new rules India OR education policy changes OR exam pattern change OR major update'
    }
};

// In-memory TTL cache to avoid repeated upstream RSS fetches
const CACHE_TTL_MS = 2 * 60 * 1000;
const MAX_CACHE_ENTRIES = 60;
const MAX_ITEMS_RETURNED = 18;
const newsCache = new Map();

app.disable('x-powered-by');
app.use(cors());
app.use(express.json());

function decodeHtmlEntities(str) {
    if (!str) return '';
    return str
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&');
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
        const source = extractTag(block, 'source');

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

function getCacheKey(prefix, category, query) {
    return `${prefix}:${category}:${query.trim().toLowerCase()}`;
}

function setCache(key, items) {
    if (newsCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = newsCache.keys().next().value;
        newsCache.delete(oldestKey);
    }
    newsCache.set(key, {
        items,
        timestamp: Date.now()
    });
}

async function fetchRssFeed(rssUrl, limit = MAX_ITEMS_RETURNED, extraFields = {}) {
    const response = await fetch(rssUrl, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'application/rss+xml, application/xml, text/xml'
        },
        signal: AbortSignal.timeout(10000)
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

app.get('/', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(__dirname, 'dashboard.html'));
});

app.get('/api/news', async (req, res) => {
    const category = String(req.query.category || 'top');
    const query = String(req.query.q || '').trim();
    const forceRefresh = req.query.refresh === '1';

    const cacheKey = getCacheKey('news', category, query);
    const cached = newsCache.get(cacheKey);
    const isFresh = cached && (Date.now() - cached.timestamp < CACHE_TTL_MS);

    if (!forceRefresh && isFresh) {
        res.setHeader('X-Cache', 'HIT');
        return res.json({ status: 'ok', cached: true, items: cached.items });
    }

    let rssUrl = FEEDS[category] || FEEDS.top;
    if (category === 'search' && query) {
        rssUrl = buildSearchRssUrl(query);
    }

    try {
        const items = await fetchRssFeed(rssUrl);
        setCache(cacheKey, items);
        res.setHeader('X-Cache', 'MISS');
        res.json({ status: 'ok', cached: false, items });
    } catch (error) {
        console.error('Error fetching RSS feed:', error.message);
        if (cached) {
            res.setHeader('X-Cache', 'STALE');
            return res.json({ status: 'ok', cached: true, items: cached.items });
        }
        res.status(502).json({
            status: 'error',
            message: 'Unable to fetch live news feed right now.'
        });
    }
});

app.get('/api/spotlight', async (req, res) => {
    const topic = String(req.query.topic || 'all').toLowerCase();
    const forceRefresh = req.query.refresh === '1';

    const cacheKey = getCacheKey('spotlight', topic, '');
    const cached = newsCache.get(cacheKey);
    const isFresh = cached && (Date.now() - cached.timestamp < CACHE_TTL_MS);

    if (!forceRefresh && isFresh) {
        res.setHeader('X-Cache', 'HIT');
        return res.json({ status: 'ok', cached: true, items: cached.items });
    }

    try {
        let items = [];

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
                .filter((r) => r.status === 'fulfilled')
                .map((r) => r.value);

            // Interleave items across Exams, GTA 6, Doomsday/Releases, and Changes
            const seen = new Set();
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
            items = items.slice(0, 8);
        } else {
            const cfg = SPOTLIGHT_TOPICS[topic];
            items = await fetchRssFeed(buildSearchRssUrl(cfg.query), 8, {
                topicKey: topic,
                topicLabel: cfg.label
            });
        }

        if (!items.length && cached) {
            res.setHeader('X-Cache', 'STALE');
            return res.json({ status: 'ok', cached: true, items: cached.items });
        }

        setCache(cacheKey, items);
        res.setHeader('X-Cache', 'MISS');
        res.json({ status: 'ok', cached: false, items });
    } catch (error) {
        console.error('Error fetching spotlight feed:', error.message);
        if (cached) {
            res.setHeader('X-Cache', 'STALE');
            return res.json({ status: 'ok', cached: true, items: cached.items });
        }
        res.status(502).json({
            status: 'error',
            message: 'Unable to fetch spotlight updates right now.'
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

app.listen(PORT, () => {
    console.log(`\nDailyNews server running at http://localhost:${PORT}`);
});
