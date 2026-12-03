/* ScoreHub Highlights Hub — video highlights, match recaps & goal roundups.
   Primary source: the public Hyper highlights feed
   (https://hyper.co.ke/api/highlights/feed, version 1). It is a stored index of
   real ESPN clips, cross-origin readable and key-less, so the page renders
   actual clip thumbnails and plays the stored MP4/HLS rendition in-page.
   If the feed is unreachable the page falls back to its old ESPN scoreboard
   sweep, and finally to labelled illustrative samples. */

const FEED = window.ScoreHubHighlightsFeed;
const HIGHLIGHTS_FEED = FEED.FEED;
const HIGHLIGHTS_PAGE_SIZE = 60;
const FEED_ALL_KEY = "All";      // feedCache entry for the unfiltered first page
const FEED_LEAGUE_SLUGS = FEED.LEAGUE_SLUGS;
const FEED_CODE_BY_SLUG = FEED.CODE_BY_SLUG;

/* The six football chips the page has always shown, plus the competitions that
   actually carry clips in the stored index. */
const FEED_LEAGUE_CODES = Object.keys(FEED_LEAGUE_SLUGS);

function matchHighlightUrl(homeTeam, awayTeam, leagueName, title) {
    const teams = [homeTeam, awayTeam].filter(Boolean).join(" vs ");
    const q = teams
        ? `${teams} highlights ${leagueName || ""}`.trim()
        : (title || `${leagueName || ""} highlights`).trim();
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
}

const HIGHLIGHTS_LEAGUES = [
    { slug: "eng.1", code: "EPL", name: "Premier League" },
    { slug: "esp.1", code: "LaLiga", name: "La Liga" },
    { slug: "ita.1", code: "SerieA", name: "Serie A" },
    { slug: "ger.1", code: "Bundesliga", name: "Bundesliga" },
    { slug: "fra.1", code: "Ligue1", name: "Ligue 1" },
    { slug: "uefa.champions", code: "UCL", name: "Champions League" }
];

const CURATED_HIGHLIGHTS = [
    {
        id: "hl-1",
        title: "Arsenal vs Chelsea 2-1: Late Saka winner seals London derby",
        homeTeam: "Arsenal",
        awayTeam: "Chelsea",
        score: "2 - 1",
        leagueCode: "EPL",
        leagueName: "Premier League",
        time: "Yesterday",
        image: "https://images.unsplash.com/photo-1431324155629-1a6deb1dec8d?auto=format&fit=crop&w=600&q=80",
        youtubeQuery: "Arsenal vs Chelsea highlights Premier League"
    },
    {
        id: "hl-2",
        title: "Real Madrid vs Barcelona 3-2: Bellingham stoppage-time decider",
        homeTeam: "Real Madrid",
        awayTeam: "Barcelona",
        score: "3 - 2",
        leagueCode: "LaLiga",
        leagueName: "La Liga",
        time: "Yesterday",
        image: "https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=600&q=80",
        youtubeQuery: "Real Madrid vs Barcelona highlights La Liga"
    },
    {
        id: "hl-3",
        title: "Bayern Munich vs Dortmund 4-1: Kane hat-trick in Der Klassiker",
        homeTeam: "Bayern Munich",
        awayTeam: "Borussia Dortmund",
        score: "4 - 1",
        leagueCode: "Bundesliga",
        leagueName: "Bundesliga",
        time: "2d ago",
        image: "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=600&q=80",
        youtubeQuery: "Bayern Munich vs Dortmund highlights Bundesliga"
    },
    {
        id: "hl-4",
        title: "PSG vs Marseille 2-0: Dembélé masterclass dominates Le Classique",
        homeTeam: "Paris Saint-Germain",
        awayTeam: "Marseille",
        score: "2 - 0",
        leagueCode: "Ligue1",
        leagueName: "Ligue 1",
        time: "2d ago",
        image: "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=600&q=80",
        youtubeQuery: "PSG vs Marseille highlights Ligue 1"
    },
    {
        id: "hl-5",
        title: "Inter Milan vs AC Milan 1-0: Martínez derby strike sends San Siro wild",
        homeTeam: "Inter Milan",
        awayTeam: "AC Milan",
        score: "1 - 0",
        leagueCode: "SerieA",
        leagueName: "Serie A",
        time: "3d ago",
        image: "https://images.unsplash.com/photo-1518091043644-c1d4457512c6?auto=format&fit=crop&w=600&q=80",
        youtubeQuery: "Inter Milan vs AC Milan highlights Serie A"
    },
    {
        id: "hl-6",
        title: "Man City vs Liverpool 2-2: Haaland and Salah trade goals in epic clash",
        homeTeam: "Manchester City",
        awayTeam: "Liverpool",
        score: "2 - 2",
        leagueCode: "EPL",
        leagueName: "Premier League",
        time: "3d ago",
        image: "https://images.unsplash.com/photo-1517466787929-bc90951d0974?auto=format&fit=crop&w=600&q=80",
        youtubeQuery: "Manchester City vs Liverpool highlights Premier League"
    }
];

let allHighlights = [];
let activeHighlightsLeague = "All";
let highlightsSearchQuery = "";
let highlightsVisible = HIGHLIGHTS_PAGE_SIZE;
let highlightsEmptyMessage = "";
let highlightsSelection = 0;
let feedMode = false;

function escapeHtml(s) {
    return String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

/* Thin wrappers over the shared feed module, so the hub and the homepage
   strip always parse the same rows the same way. */
const httpUrl = FEED.httpUrl;
const feedUrlFor = FEED.feedUrlFor;
const feedNextUrl = FEED.feedNextUrl;
const formatDuration = FEED.formatDuration;
const normalizeFeedClip = FEED.normalizeClip;

/* Merge feed pages, dropping a clip that appears twice. The feed already answers
   newest-first across both kinds (a league video is published after the matches
   it follows), so the first page's order is kept and later pages append — a
   client-side re-sort would let a late-published league clip jump the queue. */
function mergeFeedEntries(entries) {
    const byId = new Map();
    (entries || []).forEach(entry => {
        const items = entry && Array.isArray(entry.items) ? entry.items : [];
        items.forEach(item => { if (!byId.has(item.id)) byId.set(item.id, item); });
    });
    return Array.from(byId.values());
}

function loadFeedLeague(code, force) {
    return FEED.load(code, force);
}

function loadMoreFeedLeague(code) {
    return FEED.loadMore(code);
}

/* "All" is one unfiltered request for the newest clips in the store (the feed
   answers newest first); a chip is the same request scoped to its competition.
   Both are cached for the feed's own max-age. */
const feedEntryFor = code => FEED.cache.get(code);

function filteredHighlights() {
    let items = allHighlights;
    if (activeHighlightsLeague !== "All") {
        items = items.filter(h => h.leagueCode === activeHighlightsLeague);
    }
    const q = highlightsSearchQuery.trim().toLowerCase();
    if (q) {
        items = items.filter(h => [
            h.title, h.homeTeam, h.awayTeam, h.leagueName, h.eventName, h.sport,
            Array.isArray(h.teams) ? h.teams.join(" ") : ""
        ].some(v => String(v || "").toLowerCase().includes(q)));
    }
    return items;
}

function showHighlightsLoading(message) {
    const gridEl = document.getElementById("highlights-grid");
    if (gridEl) {
        gridEl.innerHTML = `<p class="loading-note" style="grid-column:1/-1;">${escapeHtml(message)}</p>`;
    }
    const row = document.getElementById("highlights-more-row");
    if (row) row.hidden = true;
}

function updateHighlightsSource(mode) {
    const el = document.getElementById("highlights-source");
    if (!el) return;
    const key = mode === "feed" ? "highlights.feedsource"
        : mode === "espn" ? "highlights.espnsource"
        : "highlights.samplesource";
    el.textContent = t(key);
}

function updateHighlightsMore(total) {
    const row = document.getElementById("highlights-more-row");
    const btn = document.getElementById("highlights-more");
    if (!row || !btn) return;
    const moreLocal = total > highlightsVisible;
    const entry = feedMode ? feedEntryFor(activeHighlightsLeague) : null;
    const moreRemote = !!(entry && entry.next);
    row.hidden = !(moreLocal || moreRemote);
    btn.disabled = false;
    btn.textContent = t("highlights.loadmore");
}

function renderHighlightsGrid() {
    const gridEl = document.getElementById("highlights-grid");
    if (!gridEl) return;

    const items = filteredHighlights();
    if (!items.length) {
        gridEl.innerHTML = `<p class="loading-note" style="grid-column:1/-1;">${escapeHtml(highlightsEmptyMessage || t("highlights.empty"))}</p>`;
        updateHighlightsMore(0);
        return;
    }

    const shown = items.slice(0, highlightsVisible);
    gridEl.innerHTML = shown.map(item => {
        const title = escapeHtml(item.title);
        const league = escapeHtml(item.leagueName || item.leagueCode);
        const time = escapeHtml(item.time || "Recent");
        const img = escapeHtml(httpUrl(item.image) || "icon-512.png");
        const hlUrl = escapeHtml(httpUrl(item.page) || matchHighlightUrl(item.homeTeam, item.awayTeam, item.leagueName || item.leagueCode, item.title));
        const sample = item.isSample ? `<span class="news-badge" title="Illustrative example — live highlights are unavailable">Sample</span>` : "";
        const live = item.status === "live" ? `<span class="news-badge highlight-hub-live">${escapeHtml(t("highlights.live"))}</span>` : "";
        const duration = item.duration ? `<span class="highlight-hub-duration">${escapeHtml(formatDuration(item.duration))}</span>` : "";
        const watch = item.fromFeed
            ? `<span>▶ ${escapeHtml(t("highlights.play"))}</span>`
            : `<span>🎥 ${escapeHtml(t("highlights.watch"))} ↗</span>`;

        return `
            <div class="highlight-hub-card">
                <a href="${hlUrl}" target="_blank" rel="noopener" class="highlight-hub-thumb" aria-label="${escapeHtml(`Watch ${item.title}`)}">
                    <img src="${img}" alt="${title}" width="600" height="338" loading="lazy" decoding="async" class="${item.imageIsCrest ? "is-crest" : ""}" onerror="this.src='icon-512.png';" />
                    <span class="highlight-hub-play">&#9658;</span>
                    ${duration}
                </a>
                <div class="highlight-hub-info">
                    <h3 class="highlight-hub-title">${title}</h3>
                    <div class="highlight-hub-meta">
                        <span class="highlight-hub-badges"><span class="news-badge">${league}</span>${live}${sample}</span>
                        <span>${time}</span>
                    </div>
                    <a href="${hlUrl}" target="_blank" rel="noopener" class="highlight-btn-watch">
                        ${watch}
                    </a>
                </div>
            </div>
        `;
    }).join("");

    wireHubCards(gridEl, shown);
    updateHighlightsMore(items.length);
}

/* In-page playback for the hub. Feed clips already carry the stored MP4/HLS
   rendition, so they play straight away; an ESPN scoreboard card has no clip of
   its own and asks the match summary for ESPN's highlight video. A clip with no
   file but an ESPN page is embedded through the ESPN iframe. Nothing embeddable
   → the modal says so and offers the external page / YouTube search instead. */
function wireHubCards(grid, items) {
    if (!window.VideoPlayer) return;
    Array.from(grid.children).forEach((card, i) => {
        const item = items[i];
        if (!item) return;
        card.querySelectorAll("a[href]").forEach((a) => {
            a.addEventListener("click", (e) => {
                e.preventDefault();
                playHubItem(item, a.getAttribute("href"));
            });
        });
    });
}

async function playHubItem(item, searchUrl) {
    const meta = [item.leagueName || item.leagueCode || "", item.time || ""].filter(Boolean).join(" · ");
    const externalUrl = httpUrl(item.page) || searchUrl;
    const externalLabel = item.page ? t("video.openEspn") : t("video.searchYoutube");

    if (item.mp4 || item.hls) {
        VideoPlayer.open({
            title: item.title,
            meta,
            image: item.image,
            mp4: item.mp4,
            hls: item.hls,
            externalUrl,
            externalLabel
        });
        return;
    }

    if (item.page && !item.fromFeed) {
        VideoPlayer.open({
            title: item.title,
            meta,
            image: item.image,
            espnClipId: VideoPlayer.espnClipId(item.page),
            message: t("video.noembed"),
            externalUrl,
            externalLabel
        });
        return;
    }
    // A stored clip with no playable rendition (ESPN reports the clip but no
    // MP4): show its poster and a labelled link to the clip's own page instead
    // of a player the CDN may refuse.
    if (item.fromFeed) {
        VideoPlayer.open({
            title: item.title,
            meta,
            image: item.image,
            message: t("video.noembed"),
            externalUrl,
            externalLabel
        });
        return;
    }

    VideoPlayer.open({ title: item.title, meta, image: item.image, loading: true });
    let sources = null;
    if (item.slug && item.id) {
        try { sources = await summaryVideoSources(item.slug, item.id); } catch (e) { sources = null; }
    }
    if (sources && (sources.youtubeId || sources.espnClipId)) {
        VideoPlayer.open({
            title: item.title,
            meta,
            image: sources.thumbnail || item.image,
            youtubeId: sources.youtubeId,
            espnClipId: sources.espnClipId,
            externalUrl: sources.youtubeId ? `https://www.youtube.com/watch?v=${sources.youtubeId}` : searchUrl,
            externalLabel: t("video.openYoutube")
        });
    } else {
        VideoPlayer.open({
            title: item.title,
            meta,
            image: item.image,
            message: t("video.noembed"),
            externalUrl: searchUrl,
            externalLabel: t("video.searchYoutube")
        });
    }
}

/* The match summary's own highlight clip. espnJSON() below insists on an
   events array (scoreboard shape); a summary is a different document, so this
   walks the same mirrors with a plain ok/json gate. An answered summary with
   no videos is an answer too — "no clip yet" — and must not fall through to
   the next mirror as if it had failed. */
async function summaryVideoSources(slug, eventId) {
    for (const host of ESPN_MIRRORS) {
        try {
            const ctl = new AbortController();
            const timer = setTimeout(() => ctl.abort(), 9000);
            const r = await fetch(`${host}/apis/site/v2/sports/soccer/${slug}/summary?event=${encodeURIComponent(eventId)}`, { signal: ctl.signal });
            clearTimeout(timer);
            if (!r.ok) continue;
            const data = await r.json();
            const vids = data && Array.isArray(data.videos) ? data.videos : [];
            return VideoPlayer.sourcesOf({ raw: { videos: vids } });
        } catch (e) { /* next mirror */ }
    }
    return null;
}

/* ESPN mirrors, tried in order: site.web.api first (the one the dashboard itself
   prefers), then site.api. One mirror being blocked or slow no longer means "no data". */
const ESPN_MIRRORS = ["https://site.web.api.espn.com", "https://site.api.espn.com"];
const HIGHLIGHT_DAYS_BACK = 3;      // today + the three days before it
const HIGHLIGHT_MAX_ITEMS = 60;

async function espnJSON(path) {
    for (const host of ESPN_MIRRORS) {
        try {
            const ctl = new AbortController();
            const timer = setTimeout(() => ctl.abort(), 9000);
            const r = await fetch(host + path, { signal: ctl.signal });
            clearTimeout(timer);
            if (!r.ok) continue;
            const data = await r.json();
            if (data && Array.isArray(data.events)) return data;
        } catch (e) { /* next mirror */ }
    }
    return null;
}

function ymd(d) {
    const p = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

// "Today" / "Yesterday" / "2d ago" — the old toLocaleDateString() was an unreadable 10/1/2026
function relativeDay(iso) {
    const d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) return "Recent";
    const a = new Date(); a.setHours(0, 0, 0, 0);
    const b = new Date(d); b.setHours(0, 0, 0, 0);
    const days = Math.round((a - b) / 86400000);
    if (days <= 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days}d ago`;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function eventToHighlight(e, l) {
    const comp = (e.competitions && e.competitions[0]) || {};
    const comps = comp.competitors || [];
    const home = comps.find(c => c.homeAway === "home") || comps[0] || {};
    const away = comps.find(c => c.homeAway === "away") || comps[1] || {};
    const homeName = (home.team && home.team.displayName) || "Home";
    const awayName = (away.team && away.team.displayName) || "Away";
    const homeScore = home.score || "0";
    const awayScore = away.score || "0";
    // ESPN scoreboards carry no match photo, so the best image available is the home
    // club's crest: a square, transparent PNG, flagged so the card shows it whole.
    const crest = (home.team && home.team.logo) || "";
    return {
        id: e.id,
        slug: l.slug,   // league slug — the summary call that finds the match's own clip
        kind: "match",
        title: `${homeName} ${homeScore} - ${awayScore} ${awayName}: Match Highlights`,
        homeTeam: homeName,
        awayTeam: awayName,
        score: `${homeScore} - ${awayScore}`,
        leagueCode: l.code,
        leagueName: l.name,
        date: e.date || "",
        time: relativeDay(e.date),
        image: crest,
        imageIsCrest: !!crest,
        page: null,
        mp4: null,
        hls: null,
        duration: null,
        fromFeed: false,
        isSample: false
    };
}

async function fetchScoreboardHighlights() {
    // One request per league per day: ESPN rejects ?dates=FROM-TO ranges
    const days = [];
    for (let i = 0; i <= HIGHLIGHT_DAYS_BACK; i++) {
        const d = new Date(); d.setDate(d.getDate() - i);
        days.push(ymd(d));
    }
    const jobs = [];
    HIGHLIGHTS_LEAGUES.forEach(l => days.forEach(day => jobs.push({ l, day })));

    let answered = 0;
    const byId = new Map();
    await Promise.all(jobs.map(async ({ l, day }) => {
        const data = await espnJSON(`/apis/site/v2/sports/soccer/${l.slug}/scoreboard?dates=${day}`);
        if (!data) return;
        answered++;
        data.events
            .filter(e => e.status && e.status.type && e.status.type.state === "post" && e.status.type.completed !== false)
            .forEach(e => {
                const item = eventToHighlight(e, l);
                if (!byId.has(item.id)) byId.set(item.id, item);
            });
    }));

    const live = Array.from(byId.values())
        .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))
        .slice(0, HIGHLIGHT_MAX_ITEMS);
    return { live, answered };
}

async function fetchLiveHighlights(force) {
    const errorEl = document.getElementById("highlights-error");
    showHighlightsLoading(t("highlights.loading"));
    if (errorEl) errorEl.hidden = true;
    highlightsVisible = HIGHLIGHTS_PAGE_SIZE;
    highlightsEmptyMessage = "";

    // Primary: the stored Hyper feed.
    let entry = null;
    try { entry = await loadFeedLeague(FEED_ALL_KEY, force); } catch (e) { entry = null; }
    if (entry) {
        feedMode = true;
        allHighlights = mergeFeedEntries([entry]);
        highlightsEmptyMessage = t("highlights.empty");
        updateHighlightsSource("feed");
        renderHighlightsGrid();
        return;
    }

    // Fallback: the old ESPN scoreboard sweep (real finished matches, clips
    // resolved per match from its summary when one is pressed).
    feedMode = false;
    const { live, answered } = await fetchScoreboardHighlights();
    if (live.length) {
        allHighlights = live;
        updateHighlightsSource("espn");
    } else if (answered) {
        // ESPN answered: there simply are no finished matches in the window (international break…)
        allHighlights = [];
        highlightsEmptyMessage = `No finished matches in the last ${HIGHLIGHT_DAYS_BACK} days. Check back after the next round of fixtures.`;
        updateHighlightsSource("espn");
        renderHighlightsGrid();
        return;
    } else {
        // Nothing reachable. The curated cards are illustrative, not real results, so they
        // are labelled as samples and the error banner (with Retry) is shown.
        allHighlights = CURATED_HIGHLIGHTS.map(h => ({ ...h, isSample: true, fromFeed: false }));
        updateHighlightsSource("sample");
        if (errorEl) errorEl.hidden = false;
    }
    renderHighlightsGrid();
}

/* Chip click: query the feed for that competition (cached for a minute), so a
   league with more than one page of clips is not limited to the All view. */
async function selectHighlightsLeague(code) {
    const token = ++highlightsSelection;
    activeHighlightsLeague = code;
    highlightsVisible = HIGHLIGHTS_PAGE_SIZE;
    highlightsEmptyMessage = "";
    const errorEl = document.getElementById("highlights-error");
    if (errorEl) errorEl.hidden = true;

    if (!feedMode) {
        renderHighlightsGrid();
        return;
    }

    showHighlightsLoading(t("highlights.loading"));
    const key = code === "All" ? FEED_ALL_KEY : code;
    try {
        const entry = await loadFeedLeague(key, false);
        if (token !== highlightsSelection) return;
        allHighlights = mergeFeedEntries([entry]);
        highlightsEmptyMessage = code === "All" ? t("highlights.empty") : t("highlights.emptyLeague");
    } catch (e) {
        if (token !== highlightsSelection) return;
        allHighlights = mergeFeedEntries([FEED.cache.get(key)].filter(Boolean));
        highlightsEmptyMessage = t("highlights.emptyLeague");
        if (errorEl) errorEl.hidden = false;
    }
    renderHighlightsGrid();
}

async function loadMoreHighlights() {
    const btn = document.getElementById("highlights-more");
    const errorEl = document.getElementById("highlights-error");
    const items = filteredHighlights();
    if (items.length > highlightsVisible) {
        highlightsVisible += HIGHLIGHTS_PAGE_SIZE;
        renderHighlightsGrid();
        return;
    }
    if (!feedMode) return;

    if (btn) {
        btn.disabled = true;
        btn.textContent = t("highlights.loadingmore");
    }
    try {
        const key = activeHighlightsLeague === "All" ? FEED_ALL_KEY : activeHighlightsLeague;
        await loadMoreFeedLeague(key);
        allHighlights = mergeFeedEntries([FEED.cache.get(key)].filter(Boolean));
        highlightsVisible += HIGHLIGHTS_PAGE_SIZE;
        if (errorEl) errorEl.hidden = true;
    } catch (e) {
        if (errorEl) errorEl.hidden = false;
    }
    renderHighlightsGrid();
}

function initHighlightsHub() {
    const searchInput = document.getElementById("highlights-search");
    if (searchInput) {
        searchInput.addEventListener("input", (e) => {
            highlightsSearchQuery = e.target.value;
            highlightsVisible = HIGHLIGHTS_PAGE_SIZE;
            renderHighlightsGrid();
        });
    }

    const chips = document.querySelectorAll("#highlights-chips button");
    chips.forEach(btn => {
        btn.addEventListener("click", () => {
            chips.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            selectHighlightsLeague(btn.getAttribute("data-league") || "All");
        });
    });

    const retryBtn = document.getElementById("highlights-retry");
    if (retryBtn) {
        retryBtn.addEventListener("click", () => fetchLiveHighlights(true));
    }

    const moreBtn = document.getElementById("highlights-more");
    if (moreBtn) {
        moreBtn.addEventListener("click", loadMoreHighlights);
    }

    fetchLiveHighlights(false);
}

document.addEventListener("DOMContentLoaded", initHighlightsHub);