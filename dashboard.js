document.addEventListener('DOMContentLoaded', () => {
    const newsGrid = document.getElementById('news-grid');
    const spotlightGrid = document.getElementById('spotlight-grid');
    const animeGrid = document.getElementById('anime-grid');
    const scrollProgressEl = document.getElementById('scroll-progress');
    const lastUpdatedEl = document.getElementById('last-updated');
    const storyCountEl = document.getElementById('story-count');
    const refreshBtn = document.getElementById('refresh-btn');
    const searchForm = document.getElementById('search-form');
    const searchInput = document.getElementById('search-input');
    const animeSearchForm = document.getElementById('anime-search-form');
    const animeSearchInput = document.getElementById('anime-search-input');
    const pills = document.querySelectorAll('.pill');
    const spotTabs = document.querySelectorAll('.spot-tab');
    const animeTabs = document.querySelectorAll('.anime-tab');
    const animeChips = document.querySelectorAll('.anime-chip');
    const hintChips = document.querySelectorAll('.hint-chip');
    const sectionTitle = document.getElementById('section-title');

    const RSS2JSON_BASE = 'https://api.rss2json.com/v1/api.json?rss_url=';
    const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
    const FEEDS = {
        top: 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en',
        global: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-IN&gl=IN&ceid=IN:en',
        national: 'https://news.google.com/rss/headlines/section/topic/NATION?hl=en-IN&gl=IN&ceid=IN:en'
    };

    const SPOTLIGHT_FALLBACK_QUERIES = {
        all: 'technology OR exams OR gaming OR AI',
        exams: 'CBSE JEE NEET exam results',
        entertainment: 'upcoming games movies OTT',
        tech: 'AI smartphone ISRO space',
        changes: 'India policy rules update'
    };

    const ANILIST_CLIENT_QUERY = `
    query ($page: Int, $perPage: Int, $search: String, $sort: [MediaSort], $status: MediaStatus) {
      Page(page: $page, perPage: $perPage) {
        media(type: ANIME, isAdult: false, search: $search, sort: $sort, status: $status) {
          id
          siteUrl
          title { english romaji native }
          coverImage { large extraLarge }
          bannerImage
          format
          status
          episodes
          season
          seasonYear
          averageScore
          genres
          studios(isMain: true) { nodes { name } }
          nextAiringEpisode { episode airingAt timeUntilAiring }
          description(asHtml: false)
        }
      }
    }`;

    const SEARCH_HINTS = [
        'Search news (e.g. Exams, Gaming, Tech...)',
        'Try: Scholarships, Results, Careers...',
        'Try: New movie releases, Gaming...',
        'Try: AI breakthroughs, Space, Rules...'
    ];

    const TOPIC_IMAGES = {
        exams: [
            'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=480&h=240&q=75',
            'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=480&h=240&q=75'
        ],
        entertainment: [
            'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=480&h=240&q=75',
            'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=480&h=240&q=75'
        ],
        tech: [
            'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=480&h=240&q=75',
            'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=480&h=240&q=75',
            'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=480&h=240&q=75'
        ],
        changes: [
            'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=480&h=240&q=75',
            'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=480&h=240&q=75'
        ],
        anime: [
            'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=480&h=240&q=75',
            'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?auto=format&fit=crop&w=480&h=240&q=75'
        ],
        global: [
            'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=480&h=240&q=75',
            'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=480&h=240&q=75'
        ],
        general: [
            'https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=480&h=240&q=75',
            'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?auto=format&fit=crop&w=480&h=240&q=75',
            'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=480&h=240&q=75',
            'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=480&h=240&q=75',
            'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=480&h=240&q=75'
        ]
    };
    const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=480&h=240&q=75';

    const MAX_DISPLAY_CARDS = 12;
    const POLL_INTERVAL_MS = 5 * 60 * 1000;
    const CLIENT_CACHE_TTL_MS = 90 * 1000;
    const ANIME_CLIENT_CACHE_TTL_MS = 3 * 60 * 1000;
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const htmlParser = new DOMParser();

    // Local memory cache so switching tabs/categories is instant
    const clientCache = new Map();

    let currentCategory = 'top';
    let currentQuery = '';
    let currentSpotlightTopic = 'all';
    let currentAnimeMode = 'trending';
    let currentAnimeQuery = '';
    let newsData = [];
    let spotlightData = [];
    let animeData = [];
    let fetchInterval = null;
    let lastPollAt = Date.now();
    let activeController = null;
    let activeSpotlightController = null;
    let activeAnimeController = null;

    function getClientCache(key) {
        const entry = clientCache.get(key);
        if (!entry) return null;
        if (Date.now() - entry.timestamp > entry.ttl) {
            clientCache.delete(key);
            return null;
        }
        return entry.items;
    }

    function setClientCache(key, items, ttl) {
        if (!Array.isArray(items) || items.length === 0) return;
        clientCache.set(key, { items, ttl, timestamp: Date.now() });
    }

    function getLocalApiOrigins() {
        const origins = [];
        if (window.location.protocol.startsWith('http')) {
            origins.push('');
            if (window.location.port !== '3000') {
                origins.push('http://localhost:3000');
            }
        } else {
            origins.push('http://localhost:3000');
        }
        return origins;
    }

    function setActiveGroupItem(items, activeEl) {
        items.forEach((item) => {
            const isActive = item === activeEl;
            item.classList.toggle('active', isActive);
            item.setAttribute('aria-pressed', String(isActive));
        });
    }

    function applyKineticText(element, text) {
        if (!element) return;
        if (prefersReducedMotion || text.length > 36) {
            element.textContent = text;
            return;
        }
        const fragment = document.createDocumentFragment();
        [...text].forEach((char, i) => {
            const span = document.createElement('span');
            span.textContent = char === ' ' ? '\u00A0' : char;
            span.style.animationDelay = `${Math.min(i * 0.025, 0.4)}s`;
            span.className = 'kinetic-char';
            fragment.appendChild(span);
        });
        element.textContent = '';
        element.appendChild(fragment);
    }

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.05, rootMargin: '0px' });

    function simplifyNewsData(htmlString, maxLength = 180) {
        const doc = htmlParser.parseFromString(htmlString || '', 'text/html');
        const cleanText = (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
        if (!cleanText) {
            return 'No summary available. Click to read the full story.';
        }

        const sentences = cleanText.match(/[^.!?]+[.!?]+/g) || [cleanText];
        let simplified = sentences[0].trim();
        if (sentences.length > 1 && simplified.length < 80) {
            simplified += ' ' + sentences[1].trim();
        }
        if (simplified.length > maxLength) {
            simplified = simplified.substring(0, maxLength).trimEnd() + '...';
        }
        return simplified || 'No summary available. Click to read the full story.';
    }

    function splitTitleAndSource(item) {
        const rawTitle = item.title || 'Untitled Story';
        let sourceName = item.author || item.sourceLabel || '';
        let title = rawTitle;

        if (title.includes(' - ')) {
            const parts = title.split(' - ');
            const extractedSource = parts.pop();
            if (!sourceName) sourceName = extractedSource;
            title = parts.join(' - ');
        }
        if (!sourceName) sourceName = 'News Source';
        return { title, sourceName };
    }

    function formatTime(pubDateStr) {
        const pubDate = pubDateStr ? new Date(pubDateStr) : null;
        return pubDate && !Number.isNaN(pubDate.getTime())
            ? pubDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : 'Recent';
    }

    function formatAiringCountdown(airingAt) {
        if (!airingAt) return '';
        const diffSec = Math.floor(airingAt - Date.now() / 1000);
        if (diffSec <= 0) return 'Aired recently';
        const days = Math.floor(diffSec / 86400);
        const hours = Math.floor((diffSec % 86400) / 3600);
        const mins = Math.floor((diffSec % 3600) / 60);
        if (days > 0) return `${days}d ${hours}h`;
        if (hours > 0) return `${hours}h ${mins}m`;
        return `${Math.max(1, mins)}m`;
    }

    function formatSeasonLabel(season, year) {
        if (!season && !year) return '';
        const s = season ? season.charAt(0) + season.slice(1).toLowerCase() : '';
        return [s, year].filter(Boolean).join(' ');
    }

    function createSafeExternalLink(url, className, text) {
        const linkEl = document.createElement('a');
        linkEl.className = className;
        linkEl.target = '_blank';
        linkEl.rel = 'noopener noreferrer';
        linkEl.textContent = text;
        linkEl.href = /^https?:\/\//i.test(url || '') ? url : '#';
        return linkEl;
    }

    function createImageWithFallback({ src, fallbackSrc, alt, className, eager, wrapper, sourceName }) {
        const img = document.createElement('img');
        img.className = className;
        img.src = src || fallbackSrc;
        img.alt = alt;
        img.loading = eager ? 'eager' : 'lazy';
        img.decoding = 'async';

        let triedFallback = img.src === fallbackSrc;
        img.addEventListener('error', () => {
            if (!triedFallback && fallbackSrc && img.src !== fallbackSrc) {
                triedFallback = true;
                img.src = fallbackSrc;
            } else {
                wrapper.replaceChildren(createCoverPlaceholder(sourceName));
            }
        });
        return img;
    }

    function showSkeletons(count = 6) {
        const fragment = document.createDocumentFragment();
        for (let i = 0; i < count; i++) {
            const card = document.createElement('div');
            card.className = 'skeleton-card';
            card.setAttribute('aria-hidden', 'true');
            card.innerHTML = `
                <div class="skeleton-media"></div>
                <div class="skeleton-body">
                    <div class="skeleton-line short"></div>
                    <div class="skeleton-line title"></div>
                    <div class="skeleton-line"></div>
                    <div class="skeleton-line medium"></div>
                </div>
            `;
            fragment.appendChild(card);
        }
        newsGrid.textContent = '';
        newsGrid.appendChild(fragment);
    }

    function showSpotlightSkeletons(count = 4) {
        if (!spotlightGrid) return;
        const fragment = document.createDocumentFragment();
        for (let i = 0; i < count; i++) {
            const card = document.createElement('div');
            card.className = 'spot-skeleton';
            card.setAttribute('aria-hidden', 'true');
            card.innerHTML = `
                <div class="skeleton-line short"></div>
                <div class="skeleton-line title"></div>
                <div class="skeleton-line"></div>
                <div class="skeleton-line medium"></div>
            `;
            fragment.appendChild(card);
        }
        spotlightGrid.textContent = '';
        spotlightGrid.appendChild(fragment);
    }

    function showAnimeSkeletons(count = 4) {
        if (!animeGrid) return;
        const fragment = document.createDocumentFragment();
        for (let i = 0; i < count; i++) {
            const card = document.createElement('div');
            card.className = 'anime-skeleton';
            card.setAttribute('aria-hidden', 'true');
            card.innerHTML = `
                <div class="anime-skeleton-media"></div>
                <div class="skeleton-body">
                    <div class="skeleton-line short"></div>
                    <div class="skeleton-line title"></div>
                    <div class="skeleton-line"></div>
                    <div class="skeleton-line medium"></div>
                </div>
            `;
            fragment.appendChild(card);
        }
        animeGrid.textContent = '';
        animeGrid.appendChild(fragment);
    }

    function showStatusMessage(container, message, isError = false, updateCount = true) {
        if (!container) return;
        container.textContent = '';
        const loader = document.createElement('div');
        loader.className = isError ? 'loader is-error' : 'loader';
        loader.textContent = message;
        container.appendChild(loader);
        if (updateCount && storyCountEl) {
            storyCountEl.textContent = isError ? 'Offline' : '0 stories';
        }
    }

    function setRefreshingState(isLoading) {
        if (!refreshBtn) return;
        refreshBtn.disabled = isLoading;
        refreshBtn.classList.toggle('loading', isLoading);
    }

    async function fetchFromLocalEndpoint(path, params, signal) {
        const queryString = params.toString();
        let lastError = null;

        for (const origin of getLocalApiOrigins()) {
            try {
                const response = await fetch(`${origin}${path}?${queryString}`, { signal });
                if (!response.ok) {
                    throw new Error(`Server returned ${response.status}`);
                }
                const data = await response.json();
                if (data.status !== 'ok' || !Array.isArray(data.items)) {
                    throw new Error(data.message || 'Invalid API response');
                }
                return data.items;
            } catch (err) {
                if (err.name === 'AbortError') throw err;
                lastError = err;
            }
        }
        throw lastError || new Error('Local API unavailable');
    }

    async function fetchFromRss2Json(category, query, signal) {
        let rssUrl = FEEDS[category] || FEEDS.top;
        if (category === 'search' && query) {
            rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
        }

        const response = await fetch(RSS2JSON_BASE + encodeURIComponent(rssUrl), { signal });
        if (!response.ok) {
            throw new Error(`RSS2JSON returned ${response.status}`);
        }
        const data = await response.json();
        if (data.status !== 'ok' || !Array.isArray(data.items)) {
            throw new Error(data.message || 'Failed to load news');
        }
        return data.items;
    }

    // CORS-safe live fallback when opening static HTML without Node backend
    async function fetchPublicSpotlightFallback(topic, signal) {
        const q = SPOTLIGHT_FALLBACK_QUERIES[topic] || SPOTLIGHT_FALLBACK_QUERIES.all;
        try {
            const rssItems = await fetchFromRss2Json('top', '', signal);
            if (rssItems.length) {
                return rssItems.slice(0, 8).map((item) => ({
                    ...item,
                    topicKey: topic === 'all' ? 'changes' : topic,
                    topicLabel: topic === 'all' ? 'Trending' : topic
                }));
            }
        } catch {
            // Fall through to Hacker News Algolia API
        }

        const hnUrl = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=8`;
        const response = await fetch(hnUrl, { signal });
        if (!response.ok) throw new Error('Public spotlight fallback failed');
        const data = await response.json();
        return (data.hits || [])
            .filter((h) => h.title && (h.url || h.objectID))
            .map((h) => ({
                title: h.title,
                link: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
                pubDate: h.created_at,
                author: 'Hacker News',
                description: `${h.points || 0} points · ${h.num_comments || 0} comments — trending discussion in tech & global news.`,
                topicKey: topic === 'all' ? 'tech' : topic,
                topicLabel: 'Trending Tech'
            }));
    }

    async function fetchAniListDirect(mode, query, signal) {
        const variables = { page: 1, perPage: 12 };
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
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ query: ANILIST_CLIENT_QUERY, variables }),
            signal
        });
        if (!response.ok) throw new Error(`AniList returned ${response.status}`);
        const payload = await response.json();
        const mediaList = payload?.data?.Page?.media || [];

        return mediaList.map((m) => ({
            kind: 'anime',
            id: m.id,
            title: m.title?.english || m.title?.romaji || m.title?.native || 'Untitled Anime',
            siteUrl: m.siteUrl || `https://anilist.co/anime/${m.id}`,
            coverImage: m.coverImage?.extraLarge || m.coverImage?.large || '',
            bannerImage: m.bannerImage || '',
            format: m.format || 'TV',
            status: m.status || 'UNKNOWN',
            episodes: m.episodes || null,
            season: m.season || '',
            seasonYear: m.seasonYear || null,
            averageScore: m.averageScore || null,
            genres: Array.isArray(m.genres) ? m.genres.slice(0, 3) : [],
            studio: m.studios?.nodes?.[0]?.name || 'Anime Studio',
            nextAiringEpisode: m.nextAiringEpisode || null,
            description: (m.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        }));
    }

    async function fetchSpotlight(topic = 'all', forceRefresh = false) {
        if (!spotlightGrid) return;
        if (activeSpotlightController) activeSpotlightController.abort();
        activeSpotlightController = new AbortController();
        const { signal } = activeSpotlightController;

        const cacheKey = `spotlight:${topic}`;
        if (!forceRefresh) {
            const cached = getClientCache(cacheKey);
            if (cached) {
                spotlightData = cached;
                renderSpotlight(topic);
                return;
            }
        }

        showSpotlightSkeletons(4);

        try {
            let items;
            try {
                const params = new URLSearchParams({ topic });
                if (forceRefresh) params.set('refresh', '1');
                items = await fetchFromLocalEndpoint('/api/spotlight', params, signal);
            } catch (localErr) {
                if (localErr.name === 'AbortError') return;
                console.warn('Local /api/spotlight unavailable, using fallback:', localErr.message);
                items = await fetchPublicSpotlightFallback(topic, signal);
            }

            if (signal.aborted) return;
            spotlightData = items;
            setClientCache(cacheKey, items, CLIENT_CACHE_TTL_MS);
            renderSpotlight(topic);
        } catch (error) {
            if (error.name === 'AbortError') return;
            console.error('Error fetching spotlight:', error);
            showStatusMessage(spotlightGrid, 'Unable to load spotlight stories right now.', true, false);
        }
    }

    function renderSpotlight(activeTopic) {
        if (!spotlightData || !spotlightData.length) {
            showStatusMessage(spotlightGrid, 'No spotlight stories found for this topic.', false, false);
            return;
        }

        const fragment = document.createDocumentFragment();
        const topicFallbackLabels = {
            exams: 'Exams & Careers',
            entertainment: 'Gaming & Movies',
            tech: 'Tech, AI & Space',
            changes: 'Big Changes & Rules'
        };

        spotlightData.slice(0, 8).forEach((item, index) => {
            const { title, sourceName } = splitTitleAndSource(item);
            const topicKey = item.topicKey || (activeTopic === 'all' ? 'changes' : activeTopic);
            const topicLabel = item.topicLabel || topicFallbackLabels[topicKey] || 'Trending';
            const summary = simplifyNewsData(item.description, 125);
            const thumbUrl = resolveCardImage(item, topicKey, title, index);
            const topicFallback = getTopicFallbackImage(topicKey, index);

            const card = document.createElement('article');
            card.className = 'spot-card';
            card.style.animationDelay = `${index * 0.05}s`;

            const thumbWrapper = document.createElement('div');
            thumbWrapper.className = 'spot-thumb-wrapper';
            thumbWrapper.appendChild(createImageWithFallback({
                src: thumbUrl,
                fallbackSrc: topicFallback,
                alt: title,
                className: 'spot-thumb',
                eager: index < 4,
                wrapper: thumbWrapper,
                sourceName
            }));

            const body = document.createElement('div');
            body.className = 'spot-body';

            const topRow = document.createElement('div');
            topRow.className = 'spot-card-top';

            const badge = document.createElement('span');
            badge.className = `spot-badge topic-${topicKey}`;
            badge.textContent = topicLabel;

            const timeEl = document.createElement('span');
            timeEl.className = 'spot-time';
            timeEl.textContent = formatTime(item.pubDate);

            topRow.appendChild(badge);
            topRow.appendChild(timeEl);

            const titleEl = document.createElement('h3');
            titleEl.className = 'spot-title';
            titleEl.textContent = title;

            const descEl = document.createElement('p');
            descEl.className = 'spot-desc';
            descEl.textContent = summary;

            const footer = document.createElement('div');
            footer.className = 'spot-footer';

            const sourceEl = document.createElement('span');
            sourceEl.className = 'spot-source';
            sourceEl.textContent = sourceName;

            footer.appendChild(sourceEl);
            footer.appendChild(createSafeExternalLink(item.link, 'spot-link', 'Explore →'));

            body.appendChild(topRow);
            body.appendChild(titleEl);
            body.appendChild(descEl);
            body.appendChild(footer);

            card.appendChild(thumbWrapper);
            card.appendChild(body);
            fragment.appendChild(card);
        });

        spotlightGrid.textContent = '';
        spotlightGrid.appendChild(fragment);
    }

    async function fetchAnime(mode = 'trending', query = '', forceRefresh = false) {
        if (!animeGrid) return;
        if (activeAnimeController) activeAnimeController.abort();
        activeAnimeController = new AbortController();
        const { signal } = activeAnimeController;

        const cacheKey = `anime:${mode}:${query.trim().toLowerCase()}`;
        if (!forceRefresh) {
            const cached = getClientCache(cacheKey);
            if (cached) {
                animeData = cached;
                renderAnime(mode);
                return;
            }
        }

        showAnimeSkeletons(4);

        try {
            let items;
            try {
                const params = new URLSearchParams({ mode });
                if (query) params.set('q', query);
                if (forceRefresh) params.set('refresh', '1');
                items = await fetchFromLocalEndpoint('/api/anime', params, signal);
            } catch (localErr) {
                if (localErr.name === 'AbortError') return;
                console.warn('Local /api/anime unavailable, querying AniList/ANN directly:', localErr.message);
                if (mode === 'news') {
                    items = await fetchFromRss2Json('search', 'anime news Crunchyroll', signal);
                } else {
                    items = await fetchAniListDirect(mode, query, signal);
                }
            }

            if (signal.aborted) return;
            animeData = items;
            setClientCache(cacheKey, items, ANIME_CLIENT_CACHE_TTL_MS);
            renderAnime(mode);
        } catch (error) {
            if (error.name === 'AbortError') return;
            console.error('Error fetching anime:', error);
            showStatusMessage(animeGrid, 'Unable to load live anime data right now.', true, false);
        }
    }

    function renderAnime(mode) {
        if (!animeData || !animeData.length) {
            showStatusMessage(animeGrid, 'No anime found for that query.', false, false);
            return;
        }

        const fragment = document.createDocumentFragment();

        if (mode === 'news') {
            animeData.slice(0, 8).forEach((item, index) => {
                const { title, sourceName } = splitTitleAndSource(item);
                const summary = simplifyNewsData(item.description, 130);
                const thumbUrl = resolveCardImage(item, 'anime', title, index);

                const card = document.createElement('article');
                card.className = 'spot-card';
                card.style.animationDelay = `${index * 0.05}s`;

                const thumbWrapper = document.createElement('div');
                thumbWrapper.className = 'spot-thumb-wrapper';
                thumbWrapper.appendChild(createImageWithFallback({
                    src: thumbUrl,
                    fallbackSrc: getTopicFallbackImage('anime', index),
                    alt: title,
                    className: 'spot-thumb',
                    eager: index < 4,
                    wrapper: thumbWrapper,
                    sourceName
                }));

                const body = document.createElement('div');
                body.className = 'spot-body';

                const topRow = document.createElement('div');
                topRow.className = 'spot-card-top';

                const badge = document.createElement('span');
                badge.className = 'spot-badge topic-entertainment';
                badge.textContent = 'Anime News';

                const timeEl = document.createElement('span');
                timeEl.className = 'spot-time';
                timeEl.textContent = formatTime(item.pubDate);

                topRow.appendChild(badge);
                topRow.appendChild(timeEl);

                const titleEl = document.createElement('h3');
                titleEl.className = 'spot-title';
                titleEl.textContent = title;

                const descEl = document.createElement('p');
                descEl.className = 'spot-desc';
                descEl.textContent = summary;

                const footer = document.createElement('div');
                footer.className = 'spot-footer';

                const sourceEl = document.createElement('span');
                sourceEl.className = 'spot-source';
                sourceEl.textContent = sourceName;

                footer.appendChild(sourceEl);
                footer.appendChild(createSafeExternalLink(item.link, 'spot-link', 'Read Story →'));

                body.appendChild(topRow);
                body.appendChild(titleEl);
                body.appendChild(descEl);
                body.appendChild(footer);

                card.appendChild(thumbWrapper);
                card.appendChild(body);
                fragment.appendChild(card);
            });

            animeGrid.textContent = '';
            animeGrid.appendChild(fragment);
            return;
        }

        animeData.slice(0, 12).forEach((anime, index) => {
            const card = document.createElement('article');
            card.className = 'anime-card';
            card.style.animationDelay = `${index * 0.045}s`;

            const posterWrap = document.createElement('div');
            posterWrap.className = 'anime-poster-wrap';

            const posterSrc = anime.coverImage || anime.bannerImage || getTopicFallbackImage('anime', index);
            posterWrap.appendChild(createImageWithFallback({
                src: posterSrc,
                fallbackSrc: getTopicFallbackImage('anime', index),
                alt: anime.title,
                className: 'anime-poster',
                eager: index < 4,
                wrapper: posterWrap,
                sourceName: anime.studio || 'Anime'
            }));

            const formatBadge = document.createElement('span');
            formatBadge.className = 'anime-format-badge';
            formatBadge.textContent = anime.format || 'TV';
            posterWrap.appendChild(formatBadge);

            if (anime.averageScore) {
                const scoreBadge = document.createElement('span');
                scoreBadge.className = 'anime-score-badge';
                scoreBadge.textContent = `★ ${(anime.averageScore / 10).toFixed(1)}`;
                posterWrap.appendChild(scoreBadge);
            }

            if (anime.nextAiringEpisode?.episode) {
                const countdown = formatAiringCountdown(anime.nextAiringEpisode.airingAt);
                const countdownEl = document.createElement('span');
                countdownEl.className = 'anime-countdown';
                countdownEl.textContent = countdown
                    ? `Ep ${anime.nextAiringEpisode.episode} in ${countdown}`
                    : `Next: Ep ${anime.nextAiringEpisode.episode}`;
                posterWrap.appendChild(countdownEl);
            }

            const body = document.createElement('div');
            body.className = 'anime-body';

            const metaRow = document.createElement('div');
            metaRow.className = 'anime-meta-row';

            const seasonText = formatSeasonLabel(anime.season, anime.seasonYear) || (anime.status === 'RELEASING' ? 'Airing' : 'Anime');
            const epText = anime.episodes ? `${anime.episodes} eps` : (anime.status === 'NOT_YET_RELEASED' ? 'Upcoming' : 'Ongoing');

            const seasonEl = document.createElement('span');
            seasonEl.textContent = seasonText;
            const epEl = document.createElement('span');
            epEl.textContent = epText;
            metaRow.appendChild(seasonEl);
            metaRow.appendChild(epEl);

            const titleEl = document.createElement('h3');
            titleEl.className = 'anime-title';
            titleEl.textContent = anime.title;

            const genresEl = document.createElement('div');
            genresEl.className = 'anime-genres';
            (anime.genres || []).slice(0, 3).forEach((genre) => {
                const chip = document.createElement('span');
                chip.className = 'anime-genre-chip';
                chip.textContent = genre;
                genresEl.appendChild(chip);
            });

            const descEl = document.createElement('p');
            descEl.className = 'anime-desc';
            descEl.textContent = simplifyNewsData(anime.description, 115);

            const footer = document.createElement('div');
            footer.className = 'anime-footer';

            const studioEl = document.createElement('span');
            studioEl.className = 'anime-studio';
            studioEl.textContent = anime.studio || 'Studio TBA';

            footer.appendChild(studioEl);
            footer.appendChild(createSafeExternalLink(anime.siteUrl, 'anime-link', 'AniList →'));

            body.appendChild(metaRow);
            body.appendChild(titleEl);
            if (genresEl.childElementCount > 0) body.appendChild(genresEl);
            body.appendChild(descEl);
            body.appendChild(footer);

            card.appendChild(posterWrap);
            card.appendChild(body);
            fragment.appendChild(card);
        });

        animeGrid.textContent = '';
        animeGrid.appendChild(fragment);
    }

    async function fetchNews(category, query = '', forceRefresh = false) {
        if (activeController) activeController.abort();
        activeController = new AbortController();
        const { signal } = activeController;

        const cacheKey = `news:${category}:${query.trim().toLowerCase()}`;
        if (!forceRefresh) {
            const cached = getClientCache(cacheKey);
            if (cached) {
                newsData = cached;
                renderNews();
                return;
            }
        }

        setRefreshingState(true);
        showSkeletons(6);

        try {
            let items;
            try {
                const params = new URLSearchParams({ category });
                if (query) params.set('q', query);
                if (forceRefresh) params.set('refresh', '1');
                items = await fetchFromLocalEndpoint('/api/news', params, signal);
            } catch (localErr) {
                if (localErr.name === 'AbortError') return;
                console.warn('Local /api/news failed, trying RSS2JSON fallback:', localErr.message);
                items = await fetchFromRss2Json(category, query, signal);
            }

            if (signal.aborted) return;
            newsData = items;
            setClientCache(cacheKey, items, CLIENT_CACHE_TTL_MS);
            renderNews();
        } catch (error) {
            if (error.name === 'AbortError') return;
            console.error('Error fetching news:', error);
            showStatusMessage(newsGrid, 'Failed to load news. Please check your connection and try again.', true);
        } finally {
            if (!signal.aborted) {
                setRefreshingState(false);
            }
        }
    }

    function extractRealImageUrl(item) {
        let imageUrl = item.thumbnail || (item.enclosure && item.enclosure.link) || '';
        if (!imageUrl && item.description) {
            const imgMatch = item.description.match(/<img[^>]+src=["']([^"']+)["']/i);
            if (imgMatch) imageUrl = imgMatch[1];
        }
        return /^https?:\/\//i.test(imageUrl) ? imageUrl : '';
    }

    function pickTopicFromText(text, fallbackTopic) {
        const lower = (text || '').toLowerCase();
        if (/\b(exam|cbse|jee|neet|result|university|student|school|upsc|cet)\b/.test(lower)) return 'exams';
        if (/\b(anime|manga|crunchyroll|studio|season)\b/.test(lower)) return 'anime';
        if (/\b(game|gta|movie|film|ott|netflix|trailer|marvel|series|release)\b/.test(lower)) return 'entertainment';
        if (/\b(ai|tech|space|isro|smartphone|app|apple|google|openai|robot)\b/.test(lower)) return 'tech';
        if (/\b(rule|policy|court|law|government|pattern|ban|new)\b/.test(lower)) return 'changes';
        return fallbackTopic;
    }

    function getTopicFallbackImage(topicKey, index = 0) {
        const pool = TOPIC_IMAGES[topicKey] || TOPIC_IMAGES.general;
        return pool[index % pool.length] || FALLBACK_IMAGE;
    }

    function cleanHeadlineForImage(title) {
        return (title || '')
            .replace(/['"“”‘’|–—:;,!?()[\]{}]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .split(' ')
            .slice(0, 8)
            .join(' ');
    }

    function resolveCardImage(item, topicKey, title, index = 0) {
        const real = extractRealImageUrl(item);
        if (real) return real;

        const headlineQuery = cleanHeadlineForImage(title);
        if (headlineQuery) {
            return `https://tse2.mm.bing.net/th?q=${encodeURIComponent(headlineQuery)}&w=480&h=240&c=7&rs=1&p=0`;
        }

        const inferredTopic = pickTopicFromText(title, topicKey);
        return getTopicFallbackImage(inferredTopic, index);
    }

    function createCoverPlaceholder(sourceName) {
        const placeholder = document.createElement('div');
        placeholder.className = 'news-cover-placeholder';

        const kicker = document.createElement('span');
        kicker.className = 'cover-kicker';
        kicker.textContent = currentQuery || currentCategory.toUpperCase();

        const monogram = document.createElement('div');
        monogram.className = 'cover-monogram';
        monogram.textContent = (sourceName || 'News').slice(0, 22);

        placeholder.appendChild(kicker);
        placeholder.appendChild(monogram);
        return placeholder;
    }

    function renderNews() {
        observer.disconnect();

        if (!newsData || !newsData.length) {
            showStatusMessage(newsGrid, 'No news found for this category/search.');
            return;
        }

        const itemsToRender = newsData.slice(0, MAX_DISPLAY_CARDS);
        const fragment = document.createDocumentFragment();

        itemsToRender.forEach((item, index) => {
            const { title, sourceName } = splitTitleAndSource(item);
            const fallbackTopic = currentCategory === 'global' ? 'global' : 'general';
            const imageUrl = resolveCardImage(item, fallbackTopic, title, index);
            const cleanDesc = simplifyNewsData(item.description);
            const timeStr = formatTime(item.pubDate);

            const card = document.createElement('article');
            card.className = 'news-card scroll-reveal';
            card.style.transitionDelay = `${(index % 3) * 0.06}s`;

            const imageWrapper = document.createElement('div');
            imageWrapper.className = 'news-image-wrapper';
            imageWrapper.appendChild(createImageWithFallback({
                src: imageUrl,
                fallbackSrc: getTopicFallbackImage(pickTopicFromText(title, fallbackTopic), index),
                alt: title,
                className: 'news-image',
                eager: index < 3,
                wrapper: imageWrapper,
                sourceName
            }));

            const content = document.createElement('div');
            content.className = 'news-content';

            const sourceEl = document.createElement('span');
            sourceEl.className = 'news-source';
            sourceEl.textContent = sourceName;

            const titleEl = document.createElement('h2');
            titleEl.className = 'news-title';
            titleEl.textContent = title;

            const descEl = document.createElement('p');
            descEl.className = 'news-desc';

            const badge = document.createElement('span');
            badge.className = 'simplified-badge';
            badge.textContent = '✨ Simplified';

            descEl.appendChild(badge);
            descEl.appendChild(document.createTextNode(cleanDesc));

            const metaEl = document.createElement('div');
            metaEl.className = 'news-meta';

            const dateEl = document.createElement('span');
            dateEl.className = 'news-date';
            dateEl.textContent = timeStr;

            metaEl.appendChild(dateEl);
            metaEl.appendChild(createSafeExternalLink(item.link, 'read-more', 'Read Full →'));

            content.appendChild(sourceEl);
            content.appendChild(titleEl);
            content.appendChild(descEl);
            content.appendChild(metaEl);

            card.appendChild(imageWrapper);
            card.appendChild(content);
            fragment.appendChild(card);
        });

        newsGrid.textContent = '';
        newsGrid.appendChild(fragment);

        newsGrid.querySelectorAll('.news-card').forEach((card) => {
            observer.observe(card);
        });

        if (storyCountEl) {
            storyCountEl.textContent = `${itemsToRender.length} stories`;
        }
        lastUpdatedEl.textContent = `Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }

    function runSearchQuery(query) {
        const trimmed = query.trim();
        if (!trimmed) return;

        setActiveGroupItem(pills, null);
        currentCategory = 'search';
        currentQuery = trimmed;
        searchInput.value = trimmed;

        applyKineticText(sectionTitle, `Search: ${trimmed}`);
        fetchNews('search', trimmed);
        setupPolling();
    }

    function runAnimeSearch(query) {
        const trimmed = query.trim();
        if (!trimmed) return;

        setActiveGroupItem(animeTabs, null);
        currentAnimeMode = 'search';
        currentAnimeQuery = trimmed;
        if (animeSearchInput) animeSearchInput.value = trimmed;
        fetchAnime('search', trimmed);
    }

    function refreshAllSections(forceRefresh = false) {
        lastPollAt = Date.now();
        return Promise.all([
            fetchSpotlight(currentSpotlightTopic, forceRefresh),
            fetchAnime(currentAnimeMode, currentAnimeQuery, forceRefresh),
            fetchNews(currentCategory, currentQuery, forceRefresh)
        ]);
    }

    function setupPolling() {
        if (fetchInterval) clearInterval(fetchInterval);
        fetchInterval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                refreshAllSections(false);
            }
        }, POLL_INTERVAL_MS);
    }

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && Date.now() - lastPollAt > POLL_INTERVAL_MS) {
            refreshAllSections(false);
        }
    });

    async function initDashboard() {
        applyKineticText(sectionTitle, sectionTitle.textContent);
        await refreshAllSections(false);
        setupPolling();
    }

    initDashboard();

    // Spotlight topic tabs
    spotTabs.forEach((tab) => {
        tab.addEventListener('click', (e) => {
            const target = e.currentTarget;
            setActiveGroupItem(spotTabs, target);
            currentSpotlightTopic = target.dataset.topic || 'all';
            fetchSpotlight(currentSpotlightTopic);
        });
    });

    // Anime tabs
    animeTabs.forEach((tab) => {
        tab.addEventListener('click', (e) => {
            const target = e.currentTarget;
            setActiveGroupItem(animeTabs, target);
            currentAnimeMode = target.dataset.mode || 'trending';
            currentAnimeQuery = '';
            if (animeSearchInput) animeSearchInput.value = '';
            fetchAnime(currentAnimeMode);
        });
    });

    // Anime search & quick chips
    if (animeSearchForm) {
        animeSearchForm.addEventListener('submit', (e) => {
            e.preventDefault();
            runAnimeSearch(animeSearchInput.value);
        });
    }

    animeChips.forEach((chip) => {
        chip.addEventListener('click', (e) => {
            runAnimeSearch(e.currentTarget.dataset.animeQuery || '');
        });
    });

    // Main category pills
    pills.forEach((pill) => {
        pill.addEventListener('click', (e) => {
            const target = e.currentTarget;
            setActiveGroupItem(pills, target);

            const category = target.dataset.category;
            const query = target.dataset.query || '';
            currentCategory = category;
            currentQuery = query;
            searchInput.value = '';

            const newTitle = query ? `${query} News` : target.textContent;
            applyKineticText(sectionTitle, newTitle);

            fetchNews(category, query);
            setupPolling();
        });
    });

    // Quick search hint chips
    hintChips.forEach((chip) => {
        chip.addEventListener('click', (e) => {
            runSearchQuery(e.currentTarget.dataset.query || '');
        });
    });

    // Search form
    searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        runSearchQuery(searchInput.value);
    });

    // Cycle inviting search placeholder hints when input is empty
    let hintIndex = 0;
    setInterval(() => {
        if (document.activeElement !== searchInput && !searchInput.value) {
            hintIndex = (hintIndex + 1) % SEARCH_HINTS.length;
            searchInput.placeholder = SEARCH_HINTS[hintIndex];
        }
    }, 3500);

    // Refresh all sections
    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            refreshAllSections(true);
            setupPolling();
        });
    }

    // Scroll progress bar
    let progressRaf = null;
    const updateScrollProgress = () => {
        progressRaf = null;
        if (!scrollProgressEl) return;
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        const progress = maxScroll > 0 ? Math.min(window.scrollY / maxScroll, 1) : 0;
        scrollProgressEl.style.transform = `scaleX(${progress})`;
    };

    window.addEventListener('scroll', () => {
        if (progressRaf === null) {
            progressRaf = window.requestAnimationFrame(updateScrollProgress);
        }
    }, { passive: true });

    // RequestAnimationFrame-throttled parallax (disabled for reduced motion or coarse pointers)
    const hasFinePointer = window.matchMedia('(pointer: fine)').matches;
    if (!prefersReducedMotion && hasFinePointer) {
        const shapes = document.querySelectorAll('.shape');
        let currentX = 0;
        let currentY = 0;
        let rafId = null;

        const scheduleParallax = () => {
            if (rafId !== null) return;
            rafId = window.requestAnimationFrame(() => {
                rafId = null;
                const scrolled = window.scrollY;
                shapes.forEach((shape, index) => {
                    const speed = (index + 1) * 1.2;
                    const scrollSpeed = (index + 1) * 0.25;
                    shape.style.transform = `translate3d(${currentX * speed}px, ${(currentY * speed) + (scrolled * scrollSpeed)}px, 0)`;
                });
            });
        };

        document.addEventListener('mousemove', (e) => {
            currentX = (window.innerWidth - e.clientX * 2) / 120;
            currentY = (window.innerHeight - e.clientY * 2) / 120;
            scheduleParallax();
        }, { passive: true });

        window.addEventListener('scroll', scheduleParallax, { passive: true });
    }
});
