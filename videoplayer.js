/* ScoreHub in-page highlight player.
   Highlight clips used to open espn.com (or a YouTube *search* page) in a new
   tab, sending the visitor off-site. ESPN syndicates nearly every clip to
   YouTube and the news/summary payloads carry that address as
   videos[].links.source.href — this player parses it and embeds the clip in a
   modal right here (youtube-nocookie: no cookies set until playback). The
   highlights hub also feeds stored clips straight from the Hyper highlights
   feed: those rows carry the clip's own MP4 (and HLS) rendition, which the
   modal plays in a plain <video> with the feed thumbnail as its poster. When a
   clip genuinely has no playable source — or the CDN refuses the file — the
   modal says so and offers the clip's own page as an explicit escape hatch
   instead of a dead player. Shared by the homepage strip (app.js) and the
   highlights hub (highlights.js); the modal DOM is built on first open, so no
   page markup is needed. */
window.VideoPlayer = (function () {
    "use strict";

    let dom = null;      // lazily built modal nodes
    let opener = null;   // element to refocus when the modal closes
    let escBound = false;

    function esc(s) {
        return String(s == null ? "" : s)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
    function attr(s) { return esc(s).replace(/"/g, "&quot;"); }

    /* The Hyper highlights feed hands the page the clip's own CDN addresses.
       Only absolute http(s) URLs are allowed into a media element. */
    function mediaUrl(value) {
        if (typeof value !== "string" || !value.trim()) return null;
        try {
            const u = new URL(value);
            return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
        } catch (e) {
            return null;
        }
    }

    // i18n.js may not be loaded on every page that includes the player.
    function label(key, fallback) {
        try {
            if (typeof t === "function") {
                const s = t(key);
                if (s && s !== key) return s;
            }
        } catch (e) { /* no i18n here */ }
        return fallback;
    }

    function validId(id) {
        return typeof id === "string" && /^[A-Za-z0-9_-]{6,}$/.test(id) ? id : null;
    }

    /* YouTube address → embeddable video id. Deliberately strict: a
       /results?search_query= page (what the old hub linked to) has no single
       video behind it and must never be treated as playable. */
    function youTubeId(url) {
        if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return null;
        let u;
        try { u = new URL(url); } catch (e) { return null; }
        const host = u.hostname.toLowerCase().replace(/^(www|m)\./, "");
        if (host === "youtu.be") return validId(decodeURIComponent(u.pathname.slice(1)).split("/")[0]);
        if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
        if (u.pathname === "/watch") return validId(u.searchParams.get("v"));
        const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/?#]+)/);
        return m ? validId(m[1]) : null;
    }

    /* ESPN video-page address → numeric clip id, for the espn.com/core/video
       iframe used only when a clip has no YouTube source. Article pages
       (/soccer/story/_/id/…) are deliberately NOT clips: only /video/ paths
       and ?id= queries (core/video/iframe, watch/player) qualify. */
    function espnClipId(url) {
        if (typeof url !== "string") return null;
        let u;
        try { u = new URL(url); } catch (e) { return null; }
        if (!/(^|\.)espn\.com?$/.test(u.hostname.toLowerCase())) return null;
        const q = u.searchParams.get("id");
        if (/^\d{5,}$/.test(q || "")) return q;
        const m = u.pathname.match(/^\/video\/.*?(\d{5,})(?:\/|$)/);
        return m ? m[1] : null;
    }

    // Every address a highlight item might carry, best source first.
    function linkHrefs(item) {
        const hrefs = [];
        const push = (h) => { if (typeof h === "string" && h) hrefs.push(h); };
        const raw = (item && item.raw) || {};
        const vids = Array.isArray(raw.videos) ? raw.videos : [];
        vids.forEach((v) => {
            const l = (v && v.links) || {};
            push(l.source && l.source.href);      // the syndicated YouTube upload
            push(l.web && l.web.href);
            push(l.mobile && l.mobile.href);
            push(l.api && l.api.self && l.api.self.href);
        });
        push(item && item.link);
        push(item && item.embedUrl);
        return hrefs;
    }

    /* Returns { youtubeId, espnClipId, thumbnail } for a highlight item
       (homepage strip item, or { raw: { videos } } from a match summary). */
    function sourcesOf(item) {
        const out = { youtubeId: null, espnClipId: null, thumbnail: null };
        if (!item || typeof item !== "object") return out;
        const raw = item.raw || {};
        const vids = Array.isArray(raw.videos) ? raw.videos : [];
        vids.forEach((v) => {
            if (!out.thumbnail && v && typeof v.thumbnail === "string" && v.thumbnail) out.thumbnail = v.thumbnail;
        });
        if (typeof item.youtubeId === "string") out.youtubeId = validId(item.youtubeId);
        linkHrefs(item).forEach((h) => {
            if (!out.youtubeId) out.youtubeId = youTubeId(h);
            if (!out.espnClipId) out.espnClipId = espnClipId(h);
        });
        return out;
    }

    function canEmbed(item) {
        const s = sourcesOf(item);
        return !!(s.youtubeId || s.espnClipId);
    }

    function ensureDom() {
        if (dom) return dom;
        const overlay = document.createElement("div");
        overlay.className = "modal-overlay";
        overlay.id = "video-modal";
        const card = document.createElement("div");
        card.className = "modal-card video-modal-card";
        card.setAttribute("role", "dialog");
        card.setAttribute("aria-modal", "true");
        card.setAttribute("aria-labelledby", "video-modal-title");
        card.innerHTML = `
            <button type="button" class="close-modal-btn" id="video-modal-close" aria-label="Close player">&times;</button>
            <div class="modal-body">
                <h3 class="video-modal-title" id="video-modal-title"></h3>
                <div class="video-container video-modal-frame" id="video-modal-frame"></div>
                <p class="video-modal-meta" id="video-modal-meta"></p>
                <div class="video-modal-actions" id="video-modal-actions"></div>
            </div>`;
        overlay.appendChild(card);
        document.body.appendChild(overlay);
        overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
        card.querySelector("#video-modal-close").addEventListener("click", close);
        if (!escBound) {
            escBound = true;
            document.addEventListener("keydown", (e) => {
                if (e.key === "Escape" && overlay.classList.contains("active")) close();
            });
        }
        dom = {
            overlay,
            title: card.querySelector("#video-modal-title"),
            frame: card.querySelector("#video-modal-frame"),
            meta: card.querySelector("#video-modal-meta"),
            actions: card.querySelector("#video-modal-actions"),
            closeBtn: card.querySelector("#video-modal-close")
        };
        return dom;
    }

    /* The clip's own file (from the Hyper highlights feed), with the feed
       thumbnail as poster. `mp4` is the widely-supported rendition; `hls` is
       offered as an additional <source> and the browser picks what it can
       decode — Safari plays HLS natively, everything else takes the MP4.
       preload="metadata" keeps a board of cards from pulling streams on open;
       the file itself is only fetched when the reader presses play. If every
       rendition fails (ESPN geo-restricts some per competition), the player
       gives way to the poster and a labelled external link. */
    function mountDirectVideo(frame, o) {
        const mp4 = mediaUrl(o.mp4);
        const hls = mediaUrl(o.hls);
        const poster = mediaUrl(o.image);
        if (!mp4 && !hls) return false;

        frame.innerHTML = "";
        const video = document.createElement("video");
        video.className = "video-modal-media";
        video.setAttribute("controls", "");
        video.setAttribute("playsinline", "");
        video.setAttribute("preload", "metadata");
        video.setAttribute("aria-label", o.title || label("video.title", "Highlight video"));
        if (poster) video.setAttribute("poster", poster);

        const sources = [];
        if (mp4) sources.push({ src: mp4, type: "video/mp4" });
        if (hls) sources.push({ src: hls, type: "application/x-mpegURL" });

        let failed = false;
        const fail = () => {
            if (failed) return;
            failed = true;
            const img = poster
                ? `<img class="video-modal-fallback-img" src="${attr(poster)}" alt="" width="640" height="360">`
                : "";
            frame.innerHTML = `${img}<span class="video-modal-loading">${esc(label("video.mediaerror", "This clip's video file could not be loaded here. Use the link below to watch it on the broadcaster's page."))}</span>`;
        };

        /* A <source> error is not a dead clip: the browser moves on to the
           next source (MP4 first, then HLS on Safari), so the player only gives
           way once every rendition has failed. A media-level error (no source
           could be decoded at all) is already fatal on its own. */
        const nodes = sources.map((source) => {
            const el = document.createElement("source");
            el.setAttribute("src", source.src);
            el.setAttribute("type", source.type);
            el.addEventListener("error", () => {
                el.dataset.failed = "1";
                if (nodes.length && nodes.every((n) => n.dataset.failed === "1")) fail();
            });
            video.appendChild(el);
            return el;
        });
        video.addEventListener("error", fail);
        frame.appendChild(video);
        return true;
    }

    /* opts: { title, meta, image, loading?, message?, youtubeId?, espnClipId?,
               mp4?, hls?, externalUrl?, externalLabel? }
       Calling open() again while the modal is up just swaps the content — the
       highlights hub uses that for its loading → playing handoff. */
    function open(opts) {
        const o = opts || {};
        const d = ensureDom();
        if (document.activeElement && document.activeElement !== document.body) opener = document.activeElement;
        d.title.textContent = o.title || label("video.title", "Highlights");
        d.meta.textContent = o.meta || "";
        d.meta.hidden = !o.meta;
        d.closeBtn.setAttribute("aria-label", label("video.close", "Close player"));
        d.frame.innerHTML = "";
        d.actions.innerHTML = "";

        const ytId = validId(o.youtubeId);
        const espnId = /^\d{5,}$/.test(String(o.espnClipId || "")) ? String(o.espnClipId) : null;
        if (mountDirectVideo(d.frame, o)) {
            /* the stored rendition from the Hyper feed */
        } else if (ytId) {
            d.frame.innerHTML = `<iframe title="${attr(o.title || "Highlight video")}" src="https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&amp;rel=0&amp;modestbranding=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe>`;
        } else if (espnId) {
            d.frame.innerHTML = `<iframe title="${attr(o.title || "Highlight video")}" src="https://www.espn.com/core/video/iframe?id=${espnId}&amp;autoplay=true" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe>`;
        } else if (o.loading) {
            d.frame.innerHTML = `<span class="video-modal-loading">${esc(label("video.loading", "Loading highlight…"))}</span>`;
        } else {
            const img = o.image
                ? `<img class="video-modal-fallback-img" src="${attr(o.image)}" alt="" width="640" height="360">`
                : "";
            d.frame.innerHTML = `${img}<span class="video-modal-loading">${esc(o.message || label("video.noembed", "No embeddable clip for this match yet."))}</span>`;
        }

        if (o.externalUrl) {
            const a = document.createElement("a");
            a.href = o.externalUrl;
            a.target = "_blank";
            a.rel = "noopener";
            a.className = "video-modal-link";
            a.textContent = o.externalLabel || label("video.openLink", "Open the clip's own page ↗");
            d.actions.appendChild(a);
        }

        d.overlay.classList.add("active");
        try { d.closeBtn.focus(); } catch (e) {}
    }

    function close() {
        if (!dom) return;
        dom.overlay.classList.remove("active");
        const video = dom.frame.querySelector("video");
        if (video) {
            try { video.pause(); } catch (e) { /* nothing playing */ }
            video.removeAttribute("src");
        }
        dom.frame.innerHTML = "";    // dropping the iframe/video stops playback (audio too)
        dom.actions.innerHTML = "";
        if (opener && typeof opener.focus === "function") {
            try { opener.focus(); } catch (e) {}
        }
        opener = null;
    }

    return { open, close, youTubeId, espnClipId, sourcesOf, canEmbed, mediaUrl };
})();
