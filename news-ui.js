/* =========================================================
   NEWS QUALITY + TITLE CLEANUP
========================================================= */

function isLowQualityNewsArticle(article) {
    const title = String(article?.title || "").trim();
    const description = String(article?.description || "").trim();
    const text = `${title} ${description}`.toLowerCase();

    if (!title) return true;

    const junkTitlePatterns = [
        /^environmental-management-[a-z0-9-]+$/i,
        /^french-irish-[a-z0-9-]+$/i,
        /^english-[a-z-]+-[a-z0-9]+$/i,
        /^politics-philosophy-economics-[a-z0-9-]+$/i,
        /^accounting-major-[a-z0-9-]+$/i,
        /^social-policy-sociology-[a-z0-9-]+$/i,
        /^law-senior-status-[a-z0-9-]+$/i,
        /^international-business-major-[a-z0-9-]+$/i,
        /^daily buzz:/i,
        /^commission some research$/i,
        /^pacnews one,/i
    ];

    if (junkTitlePatterns.some(pattern => pattern.test(title))) {
        return true;
    }

    if (/\bshort interest\b/i.test(text)) return true;
    if (/\binsider selling\b/i.test(text)) return true;
    if (/\bpatch \d+(?:\.\d+)* .*ptr\b/i.test(title)) return true;
    if (/\bat no reserve\b/i.test(title)) return true;
    if (/\bno reserve\b/i.test(title) && /\b\d{4}\b/.test(title)) return true;

    return false;
}

function cleanNewsTitle(title) {
    let value = String(title || "")
        .replace(/\s+/g, " ")
        .trim();

    if (!value) return "Untitled story";

    const letters = value.replace(/[^A-Za-z]/g, "");
    if (
        letters.length >= 12 &&
        letters === letters.toUpperCase() &&
        letters !== letters.toLowerCase()
    ) {
        value = value
            .toLowerCase()
            .replace(/(^|[.!?]\s+)([a-z])/g, (_, prefix, letter) =>
                prefix + letter.toUpperCase()
            );
    }

    const MAX_LENGTH = 120;

    if (value.length <= MAX_LENGTH) {
        return value;
    }

    const shortened = value.slice(0, MAX_LENGTH);

    const punctuationCut = Math.max(
        shortened.lastIndexOf(". "),
        shortened.lastIndexOf(" — "),
        shortened.lastIndexOf(" – "),
        shortened.lastIndexOf(": "),
        shortened.lastIndexOf(" - ")
    );

    if (punctuationCut >= 55) {
        return shortened.slice(0, punctuationCut).trim();
    }

    const wordCut = shortened.lastIndexOf(" ");
    return (wordCut >= 70 ? shortened.slice(0, wordCut) : shortened).trim() + "…";
}

/* =========================================================
   NEWS CATEGORY RENDER
========================================================= */

function renderNewsCategory(
    container,
    articles,
    limit = null,
    categoryName = "",
    emptyMessage = "No stories available."
) {
    if (!container) return;

    const visibleArticles = Array.isArray(articles)
        ? (limit === null ? articles : articles.slice(0, limit))
        : [];

    const category = container.closest(".news-category");
    if (category) {
        const count = category.querySelector(".news-category-header span");
        if (count) {
            count.textContent = visibleArticles.length === 1
                ? "1 story"
                : `${visibleArticles.length} stories`;
        }
    }

    container.innerHTML = "";
    newsRenderedArticles.clear();

    if (!visibleArticles.length) {
        container.innerHTML = `
            <div class="news-loading">${escapeNewsHtml(emptyMessage)}</div>
        `;
        return;
    }

    const savedKeys = new Set(
        readSavedNewsArticles().map(newsArticleStorageKey).filter(Boolean)
    );

    visibleArticles.forEach(article => {
        if (article && !article.newsCategory) {
            article.newsCategory = String(categoryName || "").trim().toLowerCase();
        }

        const card = document.createElement("article");
        card.className = "news-card";
        card.dataset.newsCategory = String(
            article?.newsCategory || ""
        ).trim().toLowerCase();

        const key = newsArticleStorageKey(article);
        if (key) {
            newsRenderedArticles.set(key, article);
        }

        const isSaved = key && savedKeys.has(key);
        const image = newsCategoryVisualHtml(card.dataset.newsCategory);
        const source = article.source || "Unknown source";
        const title = cleanNewsTitle(article.title);
        const description = article.description || "";
        const publishedAt = article.publishedAt || article.pubDate || article.date || "";
        const relativeTime = publishedAt
            ? formatNewsRelativeTime(publishedAt)
            : "";
        const absoluteTime = publishedAt
            ? formatNewsTime(publishedAt)
            : "";
        const timeLabel = [
            article.dateLabel || "",
            relativeTime || absoluteTime
        ].filter(Boolean).join(" · ") || "Date unavailable";
        const isoTime = publishedAt && !Number.isNaN(new Date(publishedAt).getTime())
            ? new Date(publishedAt).toISOString()
            : "";

        card.innerHTML = `
            <a
                class="news-card-main-link"
                href="${escapeNewsHtml(article.url || "#")}"
                target="_blank"
                rel="noopener noreferrer"
            >
                ${image}
                <div class="news-card-source">
                    ${escapeNewsHtml(source)}
                </div>
                <div class="news-card-title">
                    ${escapeNewsHtml(title)}
                </div>
                ${description
                    ? `<div class="news-card-description">${escapeNewsHtml(description)}</div>`
                    : ""}
                <time
                    class="news-card-time"
                    ${isoTime ? `datetime="${escapeNewsHtml(isoTime)}"` : ""}
                    ${absoluteTime ? `title="${escapeNewsHtml(absoluteTime)}"` : ""}
                >${escapeNewsHtml(timeLabel)}</time>
            </a>

            <button
                type="button"
                class="news-card-save${isSaved ? " is-saved" : ""}"
                data-news-key="${escapeNewsHtml(key)}"
                aria-label="${isSaved ? "Remove saved article" : "Save article"}"
                aria-pressed="${isSaved ? "true" : "false"}"
                title="${isSaved ? "Saved locally in this browser" : "Save article locally"}"
                ${key ? "" : "disabled"}
            >🔖</button>

            ${article.storyUrl
                ? `<div class="news-card-attribution"><a href="${escapeNewsHtml(article.storyUrl)}" target="_blank" rel="noopener noreferrer">Coverage via CheckNews</a></div>`
                : ""}
        `;

        container.appendChild(card);
    });
}


/* =========================================================
   NEWS CATEGORY VISUALS
========================================================= */

function newsCategoryVisualHtml(categoryName = "") {
    const category = String(categoryName || "world")
        .trim()
        .toLowerCase();
    const icon = String(
        NEWS_CATEGORY_LABELS?.[category] || "📰"
    ).split(/\s+/)[0] || "📰";

    return (
        '<div class="news-card-image news-card-placeholder news-card-fallback-visual news-fallback-category-' +
        escapeNewsHtml(category) +
        '" aria-hidden="true">' +
            '<div class="news-fallback-art">' +
                '<div class="news-fallback-orbit news-fallback-orbit-one"></div>' +
                '<div class="news-fallback-orbit news-fallback-orbit-two"></div>' +
                '<div class="news-fallback-icon">' +
                    escapeNewsHtml(icon) +
                '</div>' +
                '<div class="news-fallback-accent"></div>' +
            '</div>' +
        '</div>'
    );
}


/* =========================================================
   NEWS HTML ESCAPE
========================================================= */


/* =========================================================
   NEWS HTML ESCAPE
========================================================= */

function escapeNewsHtml(value) {

    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");

}


/* =========================================================
   NEWS TIME FORMAT
========================================================= */

function formatNewsTime(date) {

    const time = new Date(date);

    if (Number.isNaN(time.getTime())) {
        return "";
    }

    return time.toLocaleString("en-US", {
        dateStyle: "medium",
        timeStyle: "short"
    });
}

function formatNewsRelativeTime(date, now = Date.now()) {
    const timestamp = new Date(date).getTime();

    if (!Number.isFinite(timestamp)) {
        return "";
    }

    const differenceSeconds = Math.round((timestamp - now) / 1000);
    const absoluteSeconds = Math.abs(differenceSeconds);

    if (absoluteSeconds < 45) {
        return differenceSeconds > 0 ? "in less than a minute" : "just now";
    }

    const units = [
        { unit: "year", seconds: 31536000 },
        { unit: "month", seconds: 2592000 },
        { unit: "week", seconds: 604800 },
        { unit: "day", seconds: 86400 },
        { unit: "hour", seconds: 3600 },
        { unit: "minute", seconds: 60 }
    ];

    const selected = units.find(item => absoluteSeconds >= item.seconds) ||
        { unit: "minute", seconds: 60 };

    const value = Math.round(differenceSeconds / selected.seconds);

    return new Intl.RelativeTimeFormat("en", {
        numeric: "auto"
    }).format(value, selected.unit);
}

function normalizeNewsSearchValue(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function newsArticleMatchesSearch(article, query) {
    const normalizedQuery = normalizeNewsSearchValue(query);

    if (!normalizedQuery) {
        return true;
    }

    const searchableText = normalizeNewsSearchValue([
        article?.title,
        article?.source,
        article?.description,
        article?.newsCategory
    ].filter(Boolean).join(" "));

    return normalizedQuery
        .split(/\s+/)
        .filter(Boolean)
        .every(term => searchableText.includes(term));
}



function getNewsSavedStorageKey() {
    return NEWS_SAVED_STORAGE_PREFIX + String(newsFeedAccountScope || "guest");
}

function newsArticleStorageKey(article) {
    const url = canonicalNewsUrl(article?.url);

    if (url) {
        return "url:" + url;
    }

    const title = normalizeNewsSearchValue(article?.title);

    return title ? "title:" + title : "";
}

function readSavedNewsArticles() {
    try {
        const raw = localStorage.getItem(getNewsSavedStorageKey());
        if (!raw) return [];

        const parsed = JSON.parse(raw);

        return Array.isArray(parsed)
            ? parsed.filter(article =>
                article &&
                typeof article === "object" &&
                String(article.title || "").trim()
            )
            : [];
    } catch (error) {
        console.debug("Saved News articles could not be read:", error);
        return [];
    }
}

function toggleSavedNewsArticle(article) {
    const key = newsArticleStorageKey(article);

    if (!key) return false;

    try {
        const saved = readSavedNewsArticles();
        const existingIndex = saved.findIndex(
            savedArticle => newsArticleStorageKey(savedArticle) === key
        );

        let nextSaved;

        if (existingIndex >= 0) {
            nextSaved = saved.filter(
                savedArticle => newsArticleStorageKey(savedArticle) !== key
            );
        } else {
            const snapshot = {
                title: String(article.title || "").slice(0, 500),
                url: String(article.url || "").slice(0, 2048),
                source: String(article.source || "Unknown source").slice(0, 160),
                description: String(article.description || "").slice(0, 800),
                publishedAt: String(
                    article.publishedAt || article.pubDate || article.date || ""
                ).slice(0, 80),
                dateLabel: String(article.dateLabel || "").slice(0, 40),
                newsCategory: String(article.newsCategory || "").slice(0, 60),
                storyUrl: String(article.storyUrl || "").slice(0, 2048)
            };

            nextSaved = [...saved, snapshot].slice(-NEWS_SAVED_ARTICLES_MAX);
        }

        localStorage.setItem(
            getNewsSavedStorageKey(),
            JSON.stringify(nextSaved)
        );

        return true;
    } catch (error) {
        console.debug("Saved News articles could not be updated:", error);
        return false;
    }
}

/* =========================================================
   NEWS DATA
========================================================= */

let newsData = {};
let newsCurrentCategory = "all";
let newsShowSavedOnly = false;
let newsSearchQuery = "";
const newsRenderedArticles = new Map();
const NEWS_SAVED_STORAGE_PREFIX = "worth-it-news-saved-v1:";
const NEWS_SAVED_ARTICLES_MAX = 200;

/*
 * Avoid refetching the same news payload every time visitors switch
 * away from and back to News. The snapshot remains available locally;
 * a fresh API check is allowed at most once per five minutes per tab.
 */
let newsLoadInProgress = false;
let newsLastSuccessfulLoadAt = 0;
const NEWS_MIN_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const NEWS_MAX_AGE_MS = 96 * 60 * 60 * 1000;
const NEWS_UNDERFILLED_CATEGORY_RETENTION_MS = 48 * 60 * 60 * 1000;
const NEWS_MAX_CATEGORY_ARTICLES = 12;
const NEWS_MAX_FUTURE_SKEW_MS = 6 * 60 * 60 * 1000;

function newsPublishedAtTimestamp(article) {
    const raw =
        article?.publishedAt ||
        article?.pubDate ||
        article?.date ||
        "";
    const timestamp = Date.parse(String(raw).trim());
    return Number.isFinite(timestamp) ? timestamp : null;
}

function isRecentNewsArticle(article, now = Date.now()) {
    const timestamp = newsPublishedAtTimestamp(article);
    if (timestamp === null) return false;

    const age = now - timestamp;
    return age <= NEWS_MAX_AGE_MS &&
        age >= -NEWS_MAX_FUTURE_SKEW_MS;
}

function isWithinUnderfilledNewsRetention(article, now = Date.now()) {
    const timestamp = newsPublishedAtTimestamp(article);
    if (timestamp === null) return false;

    const age = now - timestamp;
    return age <= NEWS_UNDERFILLED_CATEGORY_RETENTION_MS &&
        age >= -NEWS_MAX_FUTURE_SKEW_MS;
}

function filterRecentNewsArticles(articles, now = Date.now()) {
    return (Array.isArray(articles) ? articles : [])
        .filter(article => isRecentNewsArticle(article, now));
}

function filterUnderfilledNewsArticles(articles, now = Date.now()) {
    return (Array.isArray(articles) ? articles : [])
        .filter(article => isWithinUnderfilledNewsRetention(article, now));
}

function filterRecentNewsData(data, now = Date.now()) {
    const filtered = { ...(data || {}) };

    Object.entries(filtered).forEach(([category, articles]) => {
        if (!Array.isArray(articles)) {
            return;
        }

        const articlesWithoutSourceImages = articles.map(article => {
            if (!article || typeof article !== "object") {
                return article;
            }

            const { newsImage, ...cleanArticle } = article;
            return cleanArticle;
        });

        // All News is not age-filtered, but legacy image metadata is discarded.
        if (category === "all") {
            filtered[category] = articlesWithoutSourceImages;
            return;
        }

        const recentArticles = removeNewsDuplicates(
            filterRecentNewsArticles(articlesWithoutSourceImages, now)
        );
        const hasFullCategory = recentArticles.length >= NEWS_MAX_CATEGORY_ARTICLES;
        const retainedArticles = hasFullCategory
            ? recentArticles
            : removeNewsDuplicates(
                filterUnderfilledNewsArticles(articlesWithoutSourceImages, now)
            );

        filtered[category] = retainedArticles.slice(
            0,
            NEWS_MAX_CATEGORY_ARTICLES
        );
    });

    return filtered;
}

const NEWS_FEED_CACHE_PREFIX =
    "worth-it-news-feed-v9:";


let newsFeedAccountScope =
    "guest";

function getNewsFeedStorageKey(
    scope
) {
    return NEWS_FEED_CACHE_PREFIX +
        String(
            scope || "guest"
        );
}

async function getNewsAccountScope() {
    try {
        /*
         * Reuse the main app's resolved session instead of making a separate
         * getUser() request when News opens. That extra request can trigger
         * token revalidation and is not needed just to choose a cache key.
         */
        if (
            window.worthItAuthStateResolved !== true &&
            window.worthItAuthReady &&
            typeof window.worthItAuthReady.then === "function"
        ) {
            await Promise.resolve(window.worthItAuthReady);
        }

        const id =
            window.worthItCurrentAuthUser?.id || "";

        return id
            ? "user:" + id
            : "guest";

    } catch (error) {
        console.debug(
            "News account scope unavailable:",
            error
        );

        const id =
            window.worthItCurrentAuthUser?.id || "";

        return id
            ? "user:" + id
            : "guest";
    }
}

function readNewsFeedSnapshot(
    scope
) {
    try {
        const raw =
            localStorage.getItem(
                getNewsFeedStorageKey(
                    scope
                )
            );

        if (!raw) {
            return null;
        }

        const parsed =
            JSON.parse(raw);

        if (
            !parsed ||
            typeof parsed !== "object" ||
            !parsed.data ||
            typeof parsed.data !== "object"
        ) {
            return null;
        }

        parsed.data = filterRecentNewsData(parsed.data);

        const hasRecentStories = Object.values(parsed.data)
            .some(categoryArticles =>
                Array.isArray(categoryArticles) && categoryArticles.length > 0
            );

        if (!hasRecentStories) {
            localStorage.removeItem(
                getNewsFeedStorageKey(scope)
            );
            return null;
        }


        return parsed;

    } catch (error) {
        console.debug(
            "News snapshot read skipped:",
            error
        );
        return null;
    }
}

function writeNewsFeedSnapshot(
    scope,
    generatedAt
) {
    try {
        localStorage.setItem(
            getNewsFeedStorageKey(
                scope
            ),
            JSON.stringify({
                generatedAt:
                    generatedAt ||
                    new Date().toISOString(),
                savedAt:
                    Date.now(),                data:
                    filterRecentNewsData(newsData)
            })
        );
    } catch (error) {
        console.debug(
            "News snapshot write skipped:",
            error
        );
    }
}


/*
 * Prevent duplicate category event listeners
 * when News is opened multiple times.
 */

let newsCategoryButtonsInitialized =
    false;


/* =========================================================
   NEWS CATEGORY LABELS
========================================================= */

const NEWS_CATEGORY_LABELS = {

    all:
        "📰 All News",

    world:
        "🌍 World",

    technology:
        "💻 Technology",

    business:
        "💼 Business",

    science:
        "🔬 Science",

    weird:
        "🤯 Weird",

    awesome:
        "✨ Awesome",

    underrated:
        "💎 Underrated",

    sports:
        "🏆 Sports",

    gaming:
        "🎮 Gaming",

    crime:
        "🕵️ Crime",

    entertainment:
        "🎬 Entertainment",

    culture:
        "🎨 Culture",

    health:
        "❤️ Health",

    environment:
        "🌱 Environment",

    food:
        "🍽️ Food",

    education:
        "🎓 Education"

};


/* =========================================================
   REMOVE DUPLICATE NEWS
========================================================= */

function canonicalNewsUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";

    try {
        const parsed = new URL(raw);
        if (!/^https?:$/i.test(parsed.protocol)) {
            return raw.toLowerCase().split("#")[0];
        }

        const hostname = parsed.hostname
            .toLowerCase()
            .replace(/^www\./, "");
        const port = parsed.port && !["80", "443"].includes(parsed.port)
            ? ":" + parsed.port
            : "";
        const pathname = (parsed.pathname || "/")
            .replace(/\/{2,}/g, "/")
            .replace(/\/+$/, "") || "/";
        const trackingParameter = /^(?:utm_[a-z0-9_]+|fbclid|gclid|dclid|gbraid|wbraid|msclkid|mc_cid|mc_eid|igshid|mkt_tok|_hsenc|_hsmi|vero_id|oly_anon_id|oly_enc_id|s_cid|yclid)$/i;

        for (const key of Array.from(parsed.searchParams.keys())) {
            if (trackingParameter.test(key)) {
                parsed.searchParams.delete(key);
            }
        }

        parsed.searchParams.sort();

        return hostname + port + pathname + parsed.search;
    } catch {
        return raw.toLowerCase().split("#")[0];
    }
}

function normalizeNewsTitleKey(value) {
    return String(value || "")
        .replace(/&amp;/gi, " and ")
        .replace(/&#39;|&apos;/gi, " ")
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
        .replace(/\s+/g, " ");
}

function newsTitleTokens(value) {
    const commonHeadlineWords = new Set([
        "a", "an", "and", "are", "as", "at", "be", "been", "before",
        "but", "by", "for", "from", "had", "has", "have", "how", "in",
        "into", "is", "it", "its", "of", "on", "or", "our", "said",
        "says", "the", "their", "this", "to", "was", "were", "what",
        "when", "where", "which", "who", "why", "with", " after ",
        "will", "would", "could", "should", "live", "latest", "update",
        "updates", "after"
    ]);
    return normalizeNewsTitleKey(value)
        .split(" ")
        .filter(token => token.length > 1 && !commonHeadlineWords.has(token));
}

function areNewsTitlesNearDuplicates(firstTitle, secondTitle) {
    const firstTokens = newsTitleTokens(firstTitle);
    const secondTokens = newsTitleTokens(secondTitle);

    if (firstTokens.length < 6 || secondTokens.length < 6) {
        return false;
    }

    const firstSet = new Set(firstTokens);
    const secondSet = new Set(secondTokens);
    let shared = 0;

    firstSet.forEach(token => {
        if (secondSet.has(token)) shared += 1;
    });

    const smallestSet = Math.min(firstSet.size, secondSet.size);
    const diceSimilarity =
        (2 * shared) / (firstSet.size + secondSet.size);

    return shared >= Math.max(5, Math.ceil(smallestSet * 0.8)) &&
        diceSimilarity >= 0.82;
}

function isNearDuplicateNewsArticle(article, retainedArticles) {
    const title = String(article?.title || "").trim();
    if (newsTitleTokens(title).length < 6) return false;

    const publishedAt = Date.parse(String(article?.publishedAt || ""));
    if (!Number.isFinite(publishedAt)) return false;

    const MAX_NEAR_DUPLICATE_AGE_GAP_MS = 36 * 60 * 60 * 1000;

    return retainedArticles.some(existing => {
        const existingPublishedAt = Date.parse(
            String(existing?.publishedAt || "")
        );

        if (
            !Number.isFinite(existingPublishedAt) ||
            Math.abs(publishedAt - existingPublishedAt) > MAX_NEAR_DUPLICATE_AGE_GAP_MS
        ) {
            return false;
        }

        return areNewsTitlesNearDuplicates(title, existing?.title);
    });
}

function removeNewsDuplicates(articles) {
    if (!Array.isArray(articles)) return [];

    const seenUrls = new Set();
    const seenTitles = new Set();
    const retained = [];

    for (const article of articles) {
        if (!article || typeof article !== "object") continue;

        const url = canonicalNewsUrl(article.url);
        const rawTitle = String(article.title || "")
            .trim()
            .toLowerCase()
            .replace(/\s+/g, " ");
        const title = normalizeNewsTitleKey(article.title) || rawTitle;

        if (url && seenUrls.has(url)) continue;
        if (title && seenTitles.has(title)) continue;
        if (isNearDuplicateNewsArticle(article, retained)) continue;

        if (url) seenUrls.add(url);
        if (title) seenTitles.add(title);
        retained.push(article);
    }

    return retained;
}


/* =========================================================
   RENDER SELECTED NEWS CATEGORY
========================================================= */

/* =========================================================
   ALL NEWS SOURCE BALANCE
========================================================= */

function newsSourceKey(article) {
    const raw =
        String(
            article?.source ||
            article?.source_name ||
            ""
        )
            .trim()
            .toLowerCase();

    if (raw) {
        return raw.replace(
            /^www\./,
            ""
        );
    }

    try {
        return new URL(
            article?.url || ""
        ).hostname
            .toLowerCase()
            .replace(
                /^www\./,
                ""
            );
    } catch {
        return "unknown-source";
    }
}

function newsCountryKey(article) {
    const country = String(
        article?.sourceCountry ||
        article?.source_country ||
        ""
    ).trim().toUpperCase();

    return /^[A-Z]{2}$/.test(country) ? country : "";
}

function balanceCategoryNewsSources(
    articles,
    limit = 12,
    repeatPublisherPenaltyMs = 45 * 60 * 1000
) {
    const remaining = [...(Array.isArray(articles) ? articles : [])].sort(
        (a, b) => {
            const aTime = Date.parse(a?.publishedAt || "") || 0;
            const bTime = Date.parse(b?.publishedAt || "") || 0;
            return bTime - aTime;
        }
    );
    const selected = [];
    const publisherCounts = new Map();

    while (remaining.length && selected.length < limit) {
        let bestIndex = 0;
        let bestScore = -Infinity;

        remaining.forEach((article, index) => {
            const publisher = newsSourceKey(article);
            const publisherCount = publisherCounts.get(publisher) || 0;
            const publishedAt = Date.parse(article?.publishedAt || "") || 0;
            const score = publishedAt - publisherCount * repeatPublisherPenaltyMs;

            if (score > bestScore) {
                bestScore = score;
                bestIndex = index;
            }
        });

        const [article] = remaining.splice(bestIndex, 1);
        const publisher = newsSourceKey(article);
        publisherCounts.set(
            publisher,
            (publisherCounts.get(publisher) || 0) + 1
        );
        selected.push(article);
    }

    return selected;
}

function balanceAllNewsSources(
    articles,
    maxPerSource = 3,
    maxPerCountry = 8
) {
    const selected = [];
    const publisherCounts = new Map();
    const countryCounts = new Map();

    for (const article of articles) {
        const publisher = newsSourceKey(article);
        const country = newsCountryKey(article);
        const publisherCount = publisherCounts.get(publisher) || 0;
        const countryCount = country ? (countryCounts.get(country) || 0) : 0;

        if (
            publisherCount >= maxPerSource ||
            (country && countryCount >= maxPerCountry)
        ) {
            continue;
        }

        selected.push(article);
        publisherCounts.set(publisher, publisherCount + 1);

        if (country) {
            countryCounts.set(country, countryCount + 1);
        }
    }

    return selected;
}


function showNewsCategory(categoryName) {
    const grid = document.getElementById("newsGrid");
    const title = document.getElementById("newsCategoryTitle");
    const count = document.getElementById("newsCategoryCount");

    if (!grid) return;

    newsCurrentCategory = categoryName || "all";

    let articles = [];

    if (newsShowSavedOnly) {
        articles = sortNewsByPublishedAt(readSavedNewsArticles());
    } else if (newsCurrentCategory === "all") {
        Object.entries(newsData).forEach(([sourceCategory, categoryArticles]) => {
            if (!Array.isArray(categoryArticles)) return;

            categoryArticles.forEach(article => {
                if (
                    article &&
                    !article.newsCategory &&
                    sourceCategory !== "__meta"
                ) {
                    article.newsCategory = String(sourceCategory).trim().toLowerCase();
                }

                articles.push(article);
            });
        });

        articles = removeNewsDuplicates(articles);
        articles = balanceAllNewsSources(
            sortNewsByPublishedAt(
                articles.filter(article => !isLowQualityNewsArticle(article))
            ),
            3,
            12
        );
    } else {
        articles = Array.isArray(newsData[newsCurrentCategory])
            ? newsData[newsCurrentCategory]
            : [];

        articles = removeNewsDuplicates(articles);
        articles = articles.filter(
            article => !isLowQualityNewsArticle(article)
        );
        articles = balanceCategoryNewsSources(articles, 12);
    }

    if (newsShowSavedOnly) {
        articles = articles.filter(
            article => !isLowQualityNewsArticle(article)
        );
    }

    if (newsSearchQuery) {
        articles = articles.filter(
            article => newsArticleMatchesSearch(article, newsSearchQuery)
        );
    }

    if (title) {
        title.textContent = newsShowSavedOnly
            ? "🔖 Saved Articles"
            : (NEWS_CATEGORY_LABELS[newsCurrentCategory] || "📰 News");
    }

    if (count) {
        count.textContent = articles.length === 1
            ? "1 story"
            : `${articles.length} stories`;
    }

    const emptyMessage = newsShowSavedOnly
        ? (newsSearchQuery
            ? "No saved articles match your search."
            : "No saved articles yet. Use the bookmark on a story to save it here.")
        : (newsSearchQuery
            ? "No stories match your search."
            : "No stories available.");

    renderNewsCategory(
        grid,
        articles,
        null,
        newsCurrentCategory,
        emptyMessage
    );

    document.querySelectorAll(".news-category-btn").forEach(button => {
        button.classList.toggle(
            "active",
            !newsShowSavedOnly &&
                button.dataset.newsCategory === newsCurrentCategory
        );
    });

    const savedToggle = document.getElementById("newsSavedToggle");
    if (savedToggle) {
        savedToggle.classList.toggle("active", newsShowSavedOnly);
        savedToggle.setAttribute(
            "aria-pressed",
            newsShowSavedOnly ? "true" : "false"
        );
    }
}


/* =========================================================
   NEWS CATEGORY BUTTONS
========================================================= */

function initNewsCategoryButtons() {
    if (newsCategoryButtonsInitialized) return;

    document.querySelectorAll(".news-category-btn").forEach(button => {
        button.addEventListener("click", () => {
            const category = button.dataset.newsCategory;
            if (!category) return;

            newsShowSavedOnly = false;
            showNewsCategory(category);
        });
    });

    const searchInput = document.getElementById("newsSearchInput");
    if (searchInput) {
        searchInput.value = newsSearchQuery;
        searchInput.addEventListener("input", () => {
            newsSearchQuery = searchInput.value || "";
            showNewsCategory(newsCurrentCategory);
        });
    }

    const savedToggle = document.getElementById("newsSavedToggle");
    if (savedToggle) {
        savedToggle.addEventListener("click", () => {
            newsShowSavedOnly = !newsShowSavedOnly;
            showNewsCategory("all");
        });
    }

    const grid = document.getElementById("newsGrid");
    if (grid) {
        grid.addEventListener("click", event => {
            const target = event.target?.closest?.(".news-card-save");
            if (!target || target.disabled) return;

            event.preventDefault();
            event.stopPropagation();

            const key = target.dataset.newsKey || "";
            const article = newsRenderedArticles.get(key);

            if (article && toggleSavedNewsArticle(article)) {
                showNewsCategory(newsCurrentCategory);
            }
        });
    }

    newsCategoryButtonsInitialized = true;
}


/* =========================================================
   ROLLING NEWS SNAPSHOT
========================================================= */

function newsArticleMergeKey(article) {
    const url = canonicalNewsUrl(article?.url);

    if (url) {
        return "url:" + url;
    }

    const title = normalizeNewsTitleKey(article?.title);

    return title
        ? "title:" + title
        : "";
}

function sortNewsByPublishedAt(articles) {
    return [...articles].sort(
        (a, b) => {
            const aTime =
                Date.parse(
                    a?.publishedAt || ""
                ) || 0;

            const bTime =
                Date.parse(
                    b?.publishedAt || ""
                ) || 0;

            return bTime - aTime;
        }
    );
}

function mergeRollingNewsCategory(
    previousArticles,
    freshArticles,
    limit = NEWS_MAX_CATEGORY_ARTICLES,
    now = Date.now()
) {
    const freshRecentArticles = removeNewsDuplicates(
        filterRecentNewsArticles(freshArticles, now)
    );
    const previousRecentArticles = removeNewsDuplicates(
        filterRecentNewsArticles(previousArticles, now)
    );
    const wasCategoryAlreadyFull =
        previousRecentArticles.length >= limit;
    const hasFullFreshCategory =
        freshRecentArticles.length >= limit;
    const shouldUseFullCategoryWindow =
        wasCategoryAlreadyFull || hasFullFreshCategory;

    /*
     * Full categories keep rolling on the normal 96-hour News window:
     * combine fresh and saved stories, sort newest-first, and keep 12.
     * This also recognizes a category that reached 12 by combining
     * fresh stories with retained stories during the previous refresh.
     *
     * Only underfilled categories use the stricter 48-hour window.
     */
    const freshForMerge = shouldUseFullCategoryWindow
        ? freshRecentArticles
        : removeNewsDuplicates(
            filterUnderfilledNewsArticles(freshArticles, now)
        );
    const previousForMerge = shouldUseFullCategoryWindow
        ? previousRecentArticles
        : filterUnderfilledNewsArticles(previousArticles, now);

    const merged = new Map();

    [
        ...freshForMerge,
        ...previousForMerge
    ].forEach(
        article => {
            const key =
                newsArticleMergeKey(
                    article
                );

            if (!key) {
                return;
            }

            const existing =
                merged.get(key);

            if (!existing) {
                merged.set(
                    key,
                    article
                );
                return;
            }

            /*
             * Prefer the fresh article metadata, but retain a
             * previously verified image decision when the article
             * itself is the same story.
             */
            merged.set(
                key,
                {
                    ...existing,
                    ...article
                }
            );
        }
    );

    return removeNewsDuplicates(
        sortNewsByPublishedAt(
            [...merged.values()]
        )
    ).slice(
        0,
        limit
    );
}

function mergeRollingNewsData(
    previousData,
    freshData
) {
    const merged = {
        ...(freshData || {})
    };

    const categoryNames =
        Object.keys(
            NEWS_CATEGORY_LABELS || {}
        ).filter(
            category =>
                category !== "all"
        );

    categoryNames.forEach(
        category => {
            merged[category] =
                mergeRollingNewsCategory(
                    previousData?.[category],
                    freshData?.[category],
                    12
                );
        }
    );

    /*
     * Metadata always comes from the newest upstream refresh.
     */
    merged.__meta =
        freshData?.__meta ||
        previousData?.__meta ||
        {};

    return merged;
}


function updateNewsDataAttribution(meta = {}) {
    const attribution = document.getElementById("newsDataAttribution");
    if (!attribution) return;

    const providers = {
        "GDELT DOC 2.0": {
            label: "The GDELT Project",
            url: "https://www.gdeltproject.org/"
        },
        "CheckNews API": {
            label: "CheckNews",
            url: "https://www.checknews.org/desarrolladores.php?ui=en"
        }
    };
    const provider = providers[String(meta?.provider || "").trim()];

    attribution.replaceChildren(
        document.createTextNode("Headlines and article metadata provided by ")
    );

    if (provider) {
        const link = document.createElement("a");
        link.href = provider.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = provider.label;
        attribution.append(link);
    } else {
        attribution.append(
            document.createTextNode("the active news provider")
        );
    }

    attribution.append(
        document.createTextNode(
            ". Stories link to their original publishers; third-party article text and images are not republished."
        )
    );
}


/* =========================================================
   LAST SUCCESSFUL NEWS FEED UPDATE
========================================================= */

function updateNewsLastUpdated(timestamp) {
    const element = document.getElementById("newsLastUpdated");
    if (!element) return;

    const value = Date.parse(String(timestamp || ""));
    if (!Number.isFinite(value) || value <= 0) {
        element.textContent = "Last updated: unavailable";
        element.removeAttribute("datetime");
        element.removeAttribute("title");
        return;
    }

    const date = new Date(value);
    element.textContent = "Last updated: " + date.toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short"
    });
    element.setAttribute("datetime", date.toISOString());
    element.title = "Time when the shared News feed was last successfully generated, shown in your local time zone.";
}


/* =========================================================
   LOAD NEWS
========================================================= */

async function loadNews() {

    const grid =
        document.getElementById(
            "newsGrid"
        );

    if (!grid) {
        return;
    }

    if (newsLoadInProgress) {
        return;
    }

    newsLoadInProgress = true;

    const previousAccountScope =
        newsFeedAccountScope;

    newsFeedAccountScope =
        await getNewsAccountScope();

    if (
        newsFeedAccountScope !==
        previousAccountScope
    ) {
        // Never reuse a previous account's in-memory snapshot after switching
        // accounts in the same browser tab.
        newsData = {};
        newsLastSuccessfulLoadAt = 0;
    }

    if (
        Object.keys(newsData || {}).length &&
        newsLastSuccessfulLoadAt &&
        Date.now() - newsLastSuccessfulLoadAt <
            NEWS_MIN_REFRESH_INTERVAL_MS
    ) {
        showNewsCategory("all");
        newsLoadInProgress = false;
        return;
    }

    const snapshot =
        readNewsFeedSnapshot(
            newsFeedAccountScope
        );

    if (snapshot?.data) {

        newsData =
            snapshot.data;

        updateNewsDataAttribution(newsData?.__meta);
        updateNewsLastUpdated(snapshot.generatedAt || newsData?.__meta?.generatedAt);

        showNewsCategory(
            "all"
        );

    } else {

        grid.innerHTML =
            '<div class="news-loading">Loading news...</div>';

    }

    try {

        const response =
            await fetch(
                "/api/news",
                {
                    cache:
                        "default"
                }
            );

        if (!response.ok) {
            throw new Error(
                "News API error: " +
                response.status
            );
        }

        const generatedAt =
            response.headers.get(
                "X-News-Generated-At"
            );

        if (generatedAt) {
            updateNewsLastUpdated(generatedAt);
        }

        if (
            snapshot?.generatedAt &&
            generatedAt &&
            snapshot.generatedAt ===
                generatedAt
        ) {
            newsLastSuccessfulLoadAt = Date.now();
            return;
        }

        const data =
            await response.json();

        if (!data || typeof data !== "object") {
            throw new Error(
                "News API returned invalid data."
            );
        }

        newsData =
            mergeRollingNewsData(
                snapshot?.data || {},
                data
            );

        updateNewsDataAttribution(newsData?.__meta);
        updateNewsLastUpdated(newsData?.__meta?.generatedAt || generatedAt);

        writeNewsFeedSnapshot(
            newsFeedAccountScope,
            newsData?.__meta?.generatedAt ||
                generatedAt ||
                new Date().toISOString()
        );

        newsLastSuccessfulLoadAt = Date.now();

        showNewsCategory(
            "all"
        );

    } catch (error) {

        console.error(
            "Failed to load news:",
            error
        );

        if (snapshot?.data) {
            newsLastSuccessfulLoadAt = Date.now();
            return;
        }

        grid.innerHTML =
            '<div class="news-loading">Failed to load news.</div>';

        const count =
            document.getElementById(
                "newsCategoryCount"
            );

        if (count) {
            count.textContent =
                "";
        }

    } finally {
        newsLoadInProgress = false;
    }

}


/* =========================================================
   NEWS
========================================================= */

    document.documentElement.classList.remove("settings-open");

function openNews() {

    if(typeof window.hideShipTrackingSection === "function"){
        window.hideShipTrackingSection();
    }

    if (typeof window.hideWaterLevelsSection === "function") {
        window.hideWaterLevelsSection();
    }

    if (typeof window.hideCarsNavigationUi === "function") {
        window.hideCarsNavigationUi();
    } else {
        const carsSection =
            document.getElementById("carsSection");

        if (carsSection) {
            carsSection.style.display = "none";
        }
    }

    $("homePage").style.display =
        "none";


    const discountsSection =
        document.getElementById(
            "discountsSection"
        );


    if (discountsSection) {

        discountsSection.style.display =
            "none";

    }


    const cryptoSection =
        document.getElementById("cryptoSection");

    if (cryptoSection) {
        cryptoSection.style.display = "none";
    }

    const marketsSection =
        document.getElementById(
            "marketsSection"
        );


    if (marketsSection) {

        marketsSection.style.display =
            "none";

    }


    const moneySection =
        document.getElementById(
            "moneySection"
        );


    if (moneySection) {

        moneySection.style.display =
            "none";

    }


    document
        .querySelectorAll(".app")
        .forEach(x => {

            x.classList.remove(
                "active"
            );

            x.style.display =
                "none";

        });


    $("weatherSection").style.display =
        "none";


    const settingsPanel =
        $("settingsPanel");


    if (settingsPanel) {

        settingsPanel.style.display =
            "none";

    }


    $("newsSection").style.display =
        "block";


    const navLinks = $("navLinks");
    if(typeof closeNavMenuUnlessPreserved === "function"){
        closeNavMenuUnlessPreserved(navLinks);
    }


    document.documentElement.style.overflowY =
        "auto";

    document.body.style.overflowY =
        "auto";


    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });


    initNewsCategoryButtons();

    loadNews();

}
