document.addEventListener('DOMContentLoaded', () => {
    const newsGrid = document.getElementById('news-grid');
    const spotlightGrid = document.getElementById('spotlight-grid');
    const scrollProgressEl = document.getElementById('scroll-progress');
    const lastUpdatedEl = document.getElementById('last-updated');
    const storyCountEl = document.getElementById('story-count');
    const refreshBtn = document.getElementById('refresh-btn');
    const searchForm = document.getElementById('search-form');
    const searchInput = document.getElementById('search-input');
    const pills = document.querySelectorAll('.pill');
    const spotTabs = document.querySelectorAll('.spot-tab');
    const hintChips = document.querySelectorAll('.hint-chip');
    const sectionTitle = document.getElementById('section-title');

    const RSS2JSON_BASE = 'https://api.rss2json.com/v1/api.json?rss_url=';
    const FEEDS = {
        top: 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en',
        global: 'https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-IN&gl=IN&ceid=IN:en',
        national: 'https://news.google.com/rss/headlines/section/topic/NATION?hl=en-IN&gl=IN&ceid=IN:en'
    };

    const SPOTLIGHT_FALLBACK_QUERIES = {
        all: 'CBSE JEE NEET OR upcoming video games OR AI breakthrough OR new rules India',
        exams: 'CBSE OR JEE OR NEET OR board exam OR university results OR scholarship India',
        entertainment: 'upcoming video games OR GTA 6 OR Marvel OR upcoming movie OTT release',
        tech: 'AI breakthrough OR new smartphone launch OR ISRO space mission OR tech launch',
        changes: 'new rules India OR education policy changes OR exam pattern change OR major update'
    };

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
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const htmlParser = new DOMParser();

    let currentCategory = 'top';
    let currentQuery = '';
    let currentSpotlightTopic = 'all';
    let newsData = [];
    let spotlightData = [];
    let fetchInterval = null;
    let activeController = null;
    let activeSpotlightController = null;

    function applyKineticText(element, text) {
        if (!element) return;
        if (prefersReducedMotion) {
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
        let sourceName = item.author || '';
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

    function showStatusMessage(container, message, isError = false, updateCount = true) {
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

    async function fetchFromLocalApi(category, query, forceRefresh, signal) {
        const params = new URLSearchParams({ category });
        if (query) params.set('q', query);
        if (forceRefresh) params.set('refresh', '1');

        const response = await fetch(`/api/news?${params.toString()}`, { signal });
        if (!response.ok) {
            throw new Error(`Server returned ${response.status}`);
        }
        const data = await response.json();
        if (data.status !== 'ok' || !Array.isArray(data.items)) {
            throw new Error(data.message || 'Invalid news response');
        }
        return data.items;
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

    async function fetchSpotlight(topic = 'all', forceRefresh = false) {
        if (!spotlightGrid) return;
        if (activeSpotlightController) {
            activeSpotlightController.abort();
        }
        activeSpotlightController = new AbortController();
        const { signal } = activeSpotlightController;

        showSpotlightSkeletons(4);

        try {
            let items;
            if (window.location.protocol.startsWith('http')) {
                const params = new URLSearchParams({ topic });
                if (forceRefresh) params.set('refresh', '1');
                const response = await fetch(`/api/spotlight?${params.toString()}`, { signal });
                if (!response.ok) throw new Error(`Spotlight returned ${response.status}`);
                const data = await response.json();
                if (data.status !== 'ok' || !Array.isArray(data.items)) {
                    throw new Error(data.message || 'Invalid spotlight response');
                }
                items = data.items;
            } else {
                const q = SPOTLIGHT_FALLBACK_QUERIES[topic] || SPOTLIGHT_FALLBACK_QUERIES.all;
                items = await fetchFromRss2Json('search', q, signal);
            }

            if (signal.aborted) return;
            spotlightData = items;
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
            const thumbUrl = resolveCardImage(item, topicKey, title);

            const card = document.createElement('article');
            card.className = 'spot-card';
            card.style.animationDelay = `${index * 0.055}s`;

            const thumbWrapper = document.createElement('div');
            thumbWrapper.className = 'spot-thumb-wrapper';

            const thumbImg = document.createElement('img');
            thumbImg.className = 'spot-thumb';
            thumbImg.src = thumbUrl;
            thumbImg.alt = title;
            thumbImg.loading = index < 4 ? 'eager' : 'lazy';
            thumbImg.decoding = 'async';
            thumbImg.addEventListener('error', () => {
                if (thumbImg.src !== FALLBACK_IMAGE) {
                    thumbImg.src = FALLBACK_IMAGE;
                } else {
                    thumbWrapper.replaceChildren(createCoverPlaceholder(sourceName));
                }
            });
            thumbWrapper.appendChild(thumbImg);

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

            const linkEl = document.createElement('a');
            linkEl.className = 'spot-link';
            linkEl.target = '_blank';
            linkEl.rel = 'noopener noreferrer';
            linkEl.textContent = 'Explore →';
            linkEl.href = /^https?:\/\//i.test(item.link || '') ? item.link : '#';

            footer.appendChild(sourceEl);
            footer.appendChild(linkEl);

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

    async function fetchNews(category, query = '', forceRefresh = false) {
        if (activeController) {
            activeController.abort();
        }
        activeController = new AbortController();
        const { signal } = activeController;

        setRefreshingState(true);
        showSkeletons(6);

        try {
            let items;
            if (window.location.protocol.startsWith('http')) {
                try {
                    items = await fetchFromLocalApi(category, query, forceRefresh, signal);
                } catch (localErr) {
                    if (localErr.name === 'AbortError') return;
                    console.warn('Local /api/news failed, trying RSS2JSON fallback:', localErr);
                    items = await fetchFromRss2Json(category, query, signal);
                }
            } else {
                items = await fetchFromRss2Json(category, query, signal);
            }

            if (signal.aborted) return;
            newsData = items;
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
        if (/\b(game|gta|movie|film|ott|netflix|trailer|marvel|series|release)\b/.test(lower)) return 'entertainment';
        if (/\b(ai|tech|space|isro|smartphone|app|apple|google|openai|robot)\b/.test(lower)) return 'tech';
        if (/\b(rule|policy|court|law|government|pattern|ban|new)\b/.test(lower)) return 'changes';
        return fallbackTopic;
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

    function resolveCardImage(item, topicKey, title) {
        const real = extractRealImageUrl(item);
        if (real) return real;

        const headlineQuery = cleanHeadlineForImage(title);
        if (headlineQuery) {
            return `https://tse2.mm.bing.net/th?q=${encodeURIComponent(headlineQuery)}&w=480&h=240&c=7&rs=1&p=0`;
        }

        const inferredTopic = pickTopicFromText(title, topicKey);
        const pool = TOPIC_IMAGES[inferredTopic] || TOPIC_IMAGES.general;
        return pool[0] || FALLBACK_IMAGE;
    }

    function createCoverPlaceholder(sourceName) {
        const placeholder = document.createElement('div');
        placeholder.className = 'news-cover-placeholder';

        const kicker = document.createElement('span');
        kicker.className = 'cover-kicker';
        kicker.textContent = currentQuery || currentCategory.toUpperCase();

        const monogram = document.createElement('div');
        monogram.className = 'cover-monogram';
        monogram.textContent = sourceName.slice(0, 22);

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
            const imageUrl = resolveCardImage(item, fallbackTopic, title);
            const cleanDesc = simplifyNewsData(item.description);
            const timeStr = formatTime(item.pubDate);

            const card = document.createElement('article');
            card.className = 'news-card scroll-reveal';
            card.style.transitionDelay = `${(index % 3) * 0.06}s`;

            const imageWrapper = document.createElement('div');
            imageWrapper.className = 'news-image-wrapper';

            const img = document.createElement('img');
            img.src = imageUrl;
            img.alt = title;
            img.className = 'news-image';
            img.loading = index < 3 ? 'eager' : 'lazy';
            img.decoding = 'async';
            img.addEventListener('error', () => {
                if (img.src !== FALLBACK_IMAGE) {
                    img.src = FALLBACK_IMAGE;
                } else {
                    imageWrapper.replaceChildren(createCoverPlaceholder(sourceName));
                }
            });
            imageWrapper.appendChild(img);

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

            const linkEl = document.createElement('a');
            linkEl.className = 'read-more';
            linkEl.target = '_blank';
            linkEl.rel = 'noopener noreferrer';
            linkEl.textContent = 'Read Full →';
            linkEl.href = /^https?:\/\//i.test(item.link || '') ? item.link : '#';

            metaEl.appendChild(dateEl);
            metaEl.appendChild(linkEl);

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

        pills.forEach((p) => {
            p.classList.remove('active');
            p.setAttribute('aria-pressed', 'false');
        });
        currentCategory = 'search';
        currentQuery = trimmed;
        searchInput.value = trimmed;

        applyKineticText(sectionTitle, `Search: ${trimmed}`);
        fetchNews('search', trimmed);
        setupPolling();
    }

    function setupPolling() {
        if (fetchInterval) clearInterval(fetchInterval);
        fetchInterval = setInterval(() => {
            fetchNews(currentCategory, currentQuery);
            fetchSpotlight(currentSpotlightTopic);
        }, POLL_INTERVAL_MS);
    }

    async function initDashboard() {
        applyKineticText(sectionTitle, sectionTitle.textContent);
        await Promise.all([
            fetchSpotlight(currentSpotlightTopic),
            fetchNews('top')
        ]);
        setupPolling();
    }

    initDashboard();

    // Spotlight topic tabs
    spotTabs.forEach((tab) => {
        tab.addEventListener('click', (e) => {
            const target = e.currentTarget;
            spotTabs.forEach((t) => {
                t.classList.remove('active');
                t.setAttribute('aria-pressed', 'false');
            });
            target.classList.add('active');
            target.setAttribute('aria-pressed', 'true');

            currentSpotlightTopic = target.dataset.topic || 'all';
            fetchSpotlight(currentSpotlightTopic);
        });
    });

    // Main category pills
    pills.forEach((pill) => {
        pill.addEventListener('click', (e) => {
            const target = e.currentTarget;
            pills.forEach((p) => {
                p.classList.remove('active');
                p.setAttribute('aria-pressed', 'false');
            });
            target.classList.add('active');
            target.setAttribute('aria-pressed', 'true');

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
            const q = e.currentTarget.dataset.query || '';
            runSearchQuery(q);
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

    // Refresh both sections
    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => {
            fetchNews(currentCategory, currentQuery, true);
            fetchSpotlight(currentSpotlightTopic, true);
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
