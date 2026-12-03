/* ScoreHub News Centre — live headlines across sports, powered by ESPN news
   feeds with a curated football fallback when the feeds are unavailable. */

const NEWS_FEEDS = [
    // Football
    { path: "soccer/eng.1", sportCode: "football", sportName: "Football", leagueCode: "EPL", leagueName: "Premier League" },
    { path: "soccer/esp.1", sportCode: "football", sportName: "Football", leagueCode: "LaLiga", leagueName: "La Liga" },
    { path: "soccer/ita.1", sportCode: "football", sportName: "Football", leagueCode: "SerieA", leagueName: "Serie A" },
    { path: "soccer/ger.1", sportCode: "football", sportName: "Football", leagueCode: "Bundesliga", leagueName: "Bundesliga" },
    { path: "soccer/fra.1", sportCode: "football", sportName: "Football", leagueCode: "Ligue1", leagueName: "Ligue 1" },
    { path: "soccer/uefa.champions", sportCode: "football", sportName: "Football", leagueCode: "UCL", leagueName: "Champions League" },
    { path: "soccer/usa.1", sportCode: "football", sportName: "Football", leagueCode: "MLS", leagueName: "MLS" },
    { path: "soccer/mex.1", sportCode: "football", sportName: "Football", leagueCode: "LigaMX", leagueName: "Liga MX" },
    // Other sports — these are the same ESPN feeds already used by the homepage.
    { path: "football/nfl", sportCode: "nfl", sportName: "NFL", leagueCode: "NFL", leagueName: "NFL" },
    { path: "basketball/nba", sportCode: "basketball", sportName: "Basketball", leagueCode: "NBA", leagueName: "NBA" },
    { path: "basketball/wnba", sportCode: "basketball", sportName: "Basketball", leagueCode: "WNBA", leagueName: "WNBA" },
    { path: "basketball/mens-college-basketball", sportCode: "basketball", sportName: "Basketball", leagueCode: "NCAAM", leagueName: "NCAA Men's Basketball" },
    { path: "tennis/atp", sportCode: "tennis", sportName: "Tennis", leagueCode: "ATP", leagueName: "ATP Tour" },
    { path: "tennis/wta", sportCode: "tennis", sportName: "Tennis", leagueCode: "WTA", leagueName: "WTA Tour" },
    { path: "baseball/mlb", sportCode: "baseball", sportName: "Baseball", leagueCode: "MLB", leagueName: "MLB" },
    { path: "hockey/nhl", sportCode: "icehockey", sportName: "Ice Hockey", leagueCode: "NHL", leagueName: "NHL" },
    { path: "racing/f1", sportCode: "f1", sportName: "Formula 1", leagueCode: "F1", leagueName: "Formula 1" }
];

const FALLBACK_NEWS = [
    {
        id: "fb-news-1",
        headline: "Champions League Power Rankings: Elite contenders battle for supremacy",
        description: "As European nights return, we analyze which clubs have the squad depth, form and tactical edge to conquer Europe this season.",
        published: new Date(Date.now() - 3600000 * 2).toISOString(),
        league: "UCL",
        image: "https://images.unsplash.com/photo-1431324155629-1a6deb1dec8d?auto=format&fit=crop&w=800&q=80",
        byline: "ScoreHub European Desk"
    },
    {
        id: "fb-news-2",
        headline: "Haaland hits milestone brace as Man City keep title pressure boiling",
        description: "The Norwegian striker delivered another ruthless masterclass to punish defensive lapses and secure three vital points at the top.",
        published: new Date(Date.now() - 3600000 * 4).toISOString(),
        league: "EPL",
        image: "https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=800&q=80",
        byline: "ScoreHub Premier League Desk"
    },
    {
        id: "fb-news-3",
        headline: "El Clasico Preview: Midfield battle set to decide summit showdown",
        description: "Both giants enter in formidable form, but tactical battles in central transition zones will dictate who claims top spot in Spain.",
        published: new Date(Date.now() - 3600000 * 6).toISOString(),
        league: "LaLiga",
        image: "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=800&q=80",
        byline: "ScoreHub LaLiga Desk"
    },
    {
        id: "fb-news-4",
        headline: "Harry Kane keeps shattering records as Bayern Munich surge clear",
        description: "The England captain's extraordinary goal ratio continues to dominate Bundesliga scoreboards, powering Bayern toward another title triumph.",
        published: new Date(Date.now() - 3600000 * 9).toISOString(),
        league: "Bundesliga",
        image: "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=800&q=80",
        byline: "ScoreHub Bundesliga Desk"
    },
    {
        id: "fb-news-5",
        headline: "Lautaro Martínez leads Inter Milan's resilient charge across Italy",
        description: "Inter's talismanic captain delivers once again as defensive solidity and clinical finishing keep the Nerazzurri at the summit.",
        published: new Date(Date.now() - 3600000 * 14).toISOString(),
        league: "SerieA",
        image: "https://images.unsplash.com/photo-1518091043644-c1d4457512c6?auto=format&fit=crop&w=800&q=80",
        byline: "ScoreHub Serie A Desk"
    },
    {
        id: "fb-news-6",
        headline: "Dembélé inspires PSG in dominant Classique victory over Marseille",
        description: "Pacy wing play and sharp link-up proved too much to handle as the Parisian side swept past their traditional rivals with flair.",
        published: new Date(Date.now() - 3600000 * 20).toISOString(),
        league: "Ligue1",
        image: "https://images.unsplash.com/photo-1517466787929-bc90951d0974?auto=format&fit=crop&w=800&q=80",
        byline: "ScoreHub Ligue 1 Desk"
    }
].map(item => ({
    ...item,
    sportCode: "football",
    sportName: "Football",
    leagueCode: item.league,
    leagueName: item.league
}));

let allNews = [];
let activeNewsFilter = "all";
let newsSearchQuery = "";

function escapeHtml(s) {
    return String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function formatRelativeTime(dateStr) {
    if (!dateStr) return "";
    const ms = Date.now() - new Date(dateStr).getTime();
    if (isNaN(ms) || ms < 0) return "Just now";
    const mins = Math.floor(ms / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

function articleImageURL(a) {
    if (a && a.images && a.images.length && a.images[0] && a.images[0].url) {
        return a.images[0].url;
    }
    return (a && a.image) || "icon-512.png";
}

function matchesNewsFilter(item, filter = activeNewsFilter) {
    if (!filter || filter === "all") return true;
    const [kind, value] = filter.split(":");
    if (kind === "sport") return item.sportCode === value;
    if (kind === "league") return (item.leagueCode || item.league) === value;
    return false;
}

function renderNewsList() {
    const listEl = document.getElementById("news-list");
    if (!listEl) return;

    let items = allNews.filter(item => matchesNewsFilter(item));
    if (newsSearchQuery.trim()) {
        const q = newsSearchQuery.toLowerCase();
        items = items.filter(a => {
            const searchable = [a.headline, a.title, a.description, a.sportName, a.leagueName, a.leagueCode]
                .filter(Boolean).join(" ").toLowerCase();
            return searchable.includes(q);
        });
    }

    if (!items.length) {
        listEl.innerHTML = `<p class="loading-note">No stories found matching your filter.</p>`;
        return;
    }

    listEl.innerHTML = items.map((item, index) => {
        const title = escapeHtml(item.headline || item.title);
        const desc = escapeHtml(item.description || "");
        const league = escapeHtml(item.leagueName || item.leagueCode || item.league || item.sportName || "Sport");
        const time = formatRelativeTime(item.published);
        const img = escapeHtml(articleImageURL(item));
        const byline = escapeHtml(item.byline || "ESPN / ScoreHub");

        return `
            <div class="news-hub-card" data-idx="${index}" style="cursor:pointer;">
                <div class="news-hub-thumb-wrap">
                    <img class="news-hub-thumb" src="${img}" alt="${title}" width="140" height="96" loading="lazy" decoding="async" onerror="this.src='icon-512.png';" />
                </div>
                <div class="news-hub-body">
                    <div class="news-hub-meta">
                        <span class="news-badge">${league}</span>
                        <span>${time}</span>
                        <span>&middot;</span>
                        <span>${byline}</span>
                    </div>
                    <h3>${title}</h3>
                    <p class="news-hub-desc">${desc}</p>
                </div>
            </div>
        `;
    }).join("");

    listEl.querySelectorAll(".news-hub-card").forEach((card, i) => {
        card.addEventListener("click", () => {
            const item = items[i];
            if (item) {
                try {
                    const article = item.raw || item;
                    sessionStorage.setItem("scorehub-story", JSON.stringify({
                        ...article,
                        scorehubSportCode: item.sportCode || "football",
                        scorehubSportName: item.sportName || "Football",
                        scorehubLeagueCode: item.leagueCode || item.league || "",
                        scorehubLeagueName: item.leagueName || item.league || "",
                        scorehubFeedPath: item.feedPath || "soccer/eng.1"
                    }));
                } catch (e) {}
                window.location.href = "story.html";
            }
        });
    });
}

async function fetchLiveNews() {
    const listEl = document.getElementById("news-list");
    const errorEl = document.getElementById("news-error");
    if (listEl) listEl.innerHTML = `<p class="loading-note">Loading latest sports news…</p>`;
    if (errorEl) errorEl.hidden = true;

    const results = await Promise.allSettled(NEWS_FEEDS.map(async feed => {
        const response = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${feed.path}/news?limit=8`);
        if (!response.ok) throw new Error(`ESPN news request failed: ${feed.path}`);
        const data = await response.json();
        if (!data || !Array.isArray(data.articles)) throw new Error(`Invalid ESPN news response: ${feed.path}`);
        return data.articles.map(article => ({
            ...article,
            id: `${feed.path}-${article.id || article.headline || "untitled"}`,
            headline: article.headline || article.description || "Untitled",
            description: article.description || "",
            sportCode: feed.sportCode,
            sportName: feed.sportName,
            feedPath: feed.path,
            leagueCode: feed.leagueCode,
            leagueName: feed.leagueName,
            league: feed.leagueCode,
            published: article.published || "",
            image: articleImageURL(article),
            byline: typeof article.byline === "string" ? article.byline : "ESPN",
            link: (article.links && article.links.web && article.links.web.href) || "https://www.espn.com/",
            raw: article
        }));
    }));

    const successfulFeeds = results.filter(result => result.status === "fulfilled");
    const flattened = successfulFeeds.flatMap(result => result.value);
    const seen = new Set();
    const unique = [];
    flattened.sort((a, b) => (Date.parse(b.published) || 0) - (Date.parse(a.published) || 0)).forEach(item => {
        const headline = (item.headline || item.id).toLowerCase().replace(/\s+/g, " ").trim();
        const key = `${item.sportCode || "unknown"}:${headline}`;
        if (!headline || seen.has(key)) return;
        seen.add(key);
        unique.push(item);
    });

    if (errorEl) errorEl.hidden = successfulFeeds.length > 0;
    allNews = unique.length ? unique : FALLBACK_NEWS;
    renderNewsList();
}

function initNewsHub() {
    const searchInput = document.getElementById("news-search");
    if (searchInput) {
        searchInput.addEventListener("input", (e) => {
            newsSearchQuery = e.target.value;
            renderNewsList();
        });
    }

    const chips = document.querySelectorAll("#news-chips button");
    chips.forEach(btn => {
        btn.addEventListener("click", () => {
            chips.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            activeNewsFilter = btn.getAttribute("data-filter") || "all";
            renderNewsList();
        });
    });

    const retryBtn = document.getElementById("news-retry");
    if (retryBtn) {
        retryBtn.addEventListener("click", fetchLiveNews);
    }

    return fetchLiveNews();
}

document.addEventListener("DOMContentLoaded", initNewsHub);
