/* ScoreHub — the public Hyper highlights feed, shared by the homepage strip
   and the highlights hub.

   `https://hyper.co.ke/api/highlights/feed` (version 1) is a stored index of
   real ESPN clips that is cross-origin readable and needs no key. It is the
   one place a clip's own MP4/HLS rendition, thumbnail and metadata come from,
   so both surfaces render and play the same rows.

   The module is pure until a load function is called: it needs a global
   `fetch` and `AbortController`, and nothing else. It is loaded (deferred)
   before app.js on the homepage and before highlights.js on the hub, so
   `window.ScoreHubHighlightsFeed` is always available by the time either
   page renders. */
(function () {
    "use strict";

    const FEED = {
        url: "https://hyper.co.ke/api/highlights/feed",
        version: 1,
        pageSize: 60,          // the feed clamps limit to 1-60
        cacheMs: 60000,        // matches the feed's Cache-Control max-age
        timeoutMs: 12000
    };

    /* Chip code -> the feed's competition slug (ESPN_LEAGUES in the feed's
       catalog). These are the slugs the stored index actually carries. */
    const LEAGUE_SLUGS = {
        EPL: "epl",
        LaLiga: "laliga",
        SerieA: "seriea",
        Bundesliga: "bundesliga",
        Ligue1: "ligue1",
        UCL: "ucl",
        MLS: "mls",
        NBA: "nba",
        NFL: "nfl",
        NHL: "nhl",
        NCAAM: "ncaam",
        NCAAW: "ncaaw"
    };
    const CODE_BY_SLUG = Object.keys(LEAGUE_SLUGS).reduce((map, code) => {
        map[LEAGUE_SLUGS[code]] = code;
        return map;
    }, {});

    /* Only absolute http(s) addresses from the feed are allowed into href/src. */
    function httpUrl(value) {
        if (typeof value !== "string" || !value.trim()) return null;
        try {
            const u = new URL(value);
            return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
        } catch (e) {
            return null;
        }
    }

    function feedUrlFor(code) {
        const params = new URLSearchParams();
        const slug = code && code !== "All" ? LEAGUE_SLUGS[code] : null;
        if (slug) params.set("league", slug);
        params.set("limit", String(FEED.pageSize));
        // League videos carry no rendition on the row; media=1 resolves the
        // stored MP4/HLS so a clip can play in this page instead of ESPN.
        params.set("media", "1");
        return `${FEED.url}?${params.toString()}`;
    }

    /* links.next is followed only when it points back at the feed endpoint. */
    function feedNextUrl(value) {
        const safe = httpUrl(value);
        if (!safe) return null;
        try {
            const next = new URL(safe);
            const base = new URL(FEED.url);
            if (next.origin !== base.origin || next.pathname !== base.pathname) return null;
            return next.href;
        } catch (e) {
            return null;
        }
    }

    function formatDuration(seconds) {
        const n = Math.round(Number(seconds));
        if (!Number.isFinite(n) || n <= 0) return "";
        return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
    }

    // "Today" / "Yesterday" / "2d ago", shared by both surfaces.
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

    /* Feed row -> the card shape both surfaces render. Match clips carry their
       rendition on the row; league videos carry it under media (media=1). */
    function normalizeClip(clip) {
        if (!clip || typeof clip !== "object") return null;
        const kind = clip.kind === "match" || clip.kind === "league" ? clip.kind : null;
        if (!kind) return null;
        const id = typeof clip.id === "string" || typeof clip.id === "number" ? String(clip.id) : "";
        const title = typeof clip.title === "string" ? clip.title.trim() : "";
        if (!id || !title) return null;

        const leagueSlug = typeof clip.league === "string" ? clip.league : "";
        const leagueCode = CODE_BY_SLUG[leagueSlug] || (leagueSlug ? leagueSlug.toUpperCase() : "");
        const media = kind === "league" && clip.media && typeof clip.media === "object" ? clip.media : null;

        const mp4 = httpUrl(kind === "match" ? clip.mp4 : media && media.mp4);
        const hls = httpUrl(kind === "match" ? clip.hls : media && media.hls);
        const page = httpUrl(clip.page) || httpUrl(media && media.page);

        let image = httpUrl(clip.thumbnail) || httpUrl(media && media.thumbnail);
        let imageIsCrest = false;
        if (!image && kind === "match") {
            image = httpUrl(clip.homeLogo) || httpUrl(clip.awayLogo);
            imageIsCrest = !!image;
        }

        const when = kind === "match" ? clip.startAt : clip.publishedAt;
        const date = typeof when === "string" ? when : "";
        const rawDuration = clip.duration != null ? clip.duration : media && media.duration;
        const duration = Number.isFinite(Number(rawDuration)) && Number(rawDuration) > 0 ? Number(rawDuration) : null;
        const teams = Array.isArray(clip.teams) ? clip.teams.filter((t) => typeof t === "string") : [];

        return {
            id: `${kind}:${id}`,
            clipId: kind === "league" ? String(clip.clipId || "") : id,
            kind,
            title,
            description: typeof clip.description === "string" ? clip.description : "",
            homeTeam: kind === "match" && typeof clip.home === "string" ? clip.home : "",
            awayTeam: kind === "match" && typeof clip.away === "string" ? clip.away : "",
            eventName: kind === "match" && typeof clip.eventName === "string" ? clip.eventName : "",
            teams,
            leagueCode,
            leagueSlug,
            leagueName: typeof clip.leagueName === "string" && clip.leagueName ? clip.leagueName : leagueSlug,
            sport: typeof clip.sport === "string" ? clip.sport : "",
            status: typeof clip.status === "string" ? clip.status : "",
            date,
            time: relativeDay(date),
            image: image || "icon-512.png",
            imageIsCrest,
            duration,
            mp4,
            hls,
            page,
            playable: kind === "match" ? clip.playable === true && !!mp4 : !!(mp4 || hls),
            fromFeed: true,
            isSample: false
        };
    }

    function normalizeClips(clips) {
        return (Array.isArray(clips) ? clips : []).map(normalizeClip).filter(Boolean);
    }

    async function fetchPage(url) {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), FEED.timeoutMs);
        try {
            const r = await fetch(url, { signal: ctl.signal, headers: { Accept: "application/json" } });
            if (!r.ok) throw new Error(`highlights feed answered ${r.status}`);
            const data = await r.json();
            if (!data || data.version !== FEED.version || !Array.isArray(data.clips)) {
                throw new Error("highlights feed payload was not version 1");
            }
            return data;
        } finally {
            clearTimeout(timer);
        }
    }

    /* A small cache shared by every caller on the page, keyed by chip code.
       Each entry is { at, items, next } and expires after the feed's own
       max-age. `force` bypasses it (Retry). */
    const cache = new Map();

    async function load(code, force) {
        const key = code || "All";
        const cached = cache.get(key);
        if (!force && cached && Date.now() - cached.at < FEED.cacheMs) return cached;
        const data = await fetchPage(feedUrlFor(key));
        const entry = {
            at: Date.now(),
            items: normalizeClips(data.clips),
            next: feedNextUrl(data.links && data.links.next)
        };
        cache.set(key, entry);
        return entry;
    }

    async function loadMore(code) {
        const key = code || "All";
        const entry = cache.get(key);
        if (!entry || !entry.next) return entry || null;
        const data = await fetchPage(entry.next);
        entry.items = entry.items.concat(normalizeClips(data.clips));
        entry.next = feedNextUrl(data.links && data.links.next);
        entry.at = Date.now();
        return entry;
    }

    /* Which feed competitions belong to a homepage sport tab. The store is
       dominated by NBA / NFL / NHL / college basketball / MLS, so those tabs
       get real clips; football tabs get the soccer competitions. */
    const SPORT_LEAGUES = {
        all: null,          // the unfiltered feed (newest across every sport)
        worldwide: null,
        football: ["EPL", "LaLiga", "SerieA", "Bundesliga", "Ligue1", "UCL", "MLS"],
        basketball: ["NBA", "NCAAM", "NCAAW"],
        nfl: ["NFL"],
        icehockey: ["NHL"]
    };

    /* Clips for a homepage sport tab. One unfiltered request for the All /
       worldwide views; the sport tabs ask for their competitions in parallel
       and merge them in the feed's own newest-first order. A competition that
       fails does not sink the strip. */
    async function loadForSport(sport, force) {
        const codes = SPORT_LEAGUES[sport];
        // Only All / worldwide are intentionally unfiltered. An unmapped sport
        // (tennis, baseball, F1, rugby, etc.) must not inherit football or every
        // other sport's clips from the unfiltered feed.
        if (codes === null) {
            const entry = await load("All", force);
            return entry.items;
        }
        if (!Array.isArray(codes)) return [];
        const results = await Promise.allSettled(codes.map((code) => load(code, force)));
        const entries = results.filter((r) => r.status === "fulfilled").map((r) => r.value);
        if (!entries.length) throw new Error("highlights feed unavailable");
        const seen = new Set();
        const merged = [];
        entries.forEach((entry) => entry.items.forEach((item) => {
            if (seen.has(item.id)) return;
            seen.add(item.id);
            merged.push(item);
        }));
        // The feed answers each competition newest-first; keep each entry's
        // order but interleave by the clip's own date.
        return merged.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
    }

    window.ScoreHubHighlightsFeed = {
        FEED,
        LEAGUE_SLUGS,
        CODE_BY_SLUG,
        SPORT_LEAGUES,
        httpUrl,
        feedUrlFor,
        feedNextUrl,
        formatDuration,
        relativeDay,
        normalizeClip,
        normalizeClips,
        fetchPage,
        load,
        loadMore,
        loadForSport,
        cache
    };
})();