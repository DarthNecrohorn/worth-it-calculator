const CHECKNEWS_ENDPOINT = "https://www.checknews.org/api/v1/search.php";
const CHECKNEWS_MAX_ARTICLES = 150;
const CHECKNEWS_LOOKBACK_DAYS = 3;
const CHECKNEWS_MAX_AGE_MS = 96 * 60 * 60 * 1000;
const CHECKNEWS_MAX_FUTURE_SKEW_MS = 6 * 60 * 60 * 1000;

const ALLOWED_HEADLINE_USES = new Set([
    "allowed",
    "headline_link",
    "metadata_only",
    "unknown"
]);

const CHECKNEWS_CATEGORY_MAP = Object.freeze({
    politics: "world",
    conflict: "world",
    society: "world",
    business: "business",
    technology: "technology",
    science: "science",
    sports: "sports",
    crime: "crime",
    entertainment: "entertainment",
    culture: "culture",
    health: "health",
    climate: "environment",
    education: "education"
});

const FOOD_HEADLINE_TERMS = [
    "food", "restaurant", "cooking", "recipe", "chef", "cuisine", "meal",
    "grocery", "supermarket", "food safety", "food prices", "ingredients",
    "bakery", "coffee", "dining", "kitchen", "menu", "agriculture",
    "farming", "crop", "harvest"
];

function safeUrl(value, { checkNewsOnly = false } = {}) {
    try {
        const url = new URL(String(value || "").trim());
        if (url.protocol !== "https:" && url.protocol !== "http:") return "";
        if (checkNewsOnly && !/(^|\.)checknews\.org$/i.test(url.hostname)) return "";
        return url.toString();
    } catch {
        return "";
    }
}

function normalizeCategory(category, title) {
    const normalized = String(category || "").trim().toLowerCase();
    if (normalized === "lifestyle") {
        const headline = String(title || "").toLowerCase();
        return FOOD_HEADLINE_TERMS.some(term => headline.includes(term))
            ? "food"
            : "";
    }
    return CHECKNEWS_CATEGORY_MAP[normalized] || "";
}

function usageRank(article) {
    const use = String(article?.rights?.ai_use || "unknown").toLowerCase();
    return ({
        allowed: 4,
        headline_link: 3,
        metadata_only: 2,
        unknown: 1
    })[use] || 0;
}

function isEnglishLanguage(value) {
    const language = String(value || "").trim().toLowerCase();
    return language === "en" || language.startsWith("en-");
}

export function buildCheckNewsRequestUrl() {
    const url = new URL(CHECKNEWS_ENDPOINT);
    url.searchParams.set("days", String(CHECKNEWS_LOOKBACK_DAYS));
    url.searchParams.set("language", "en");
    url.searchParams.set("limit", "100");
    url.searchParams.set("max_articles", "1");
    url.searchParams.set("coverage", "0");
    url.searchParams.set("sort", "recent");
    url.searchParams.set("agent", "WorthItCalculator");
    return url.toString();
}

export function normalizeCheckNewsPayload(payload, now = Date.now()) {
    if (!payload || !Array.isArray(payload.results)) {
        throw new Error("CHECKNEWS_INVALID_RESPONSE: expected a search results array.");
    }

    const articles = [];
    const seenUrls = new Set();
    let validRecordCount = 0;

    for (const story of payload.results) {
        if (articles.length >= CHECKNEWS_MAX_ARTICLES) break;

        const storyTitle = String(story?.title || "").replace(/\s+/g, " ").trim();

        // The API's language filter applies to the grouped story. A grouped
        // story can contain source articles from other countries and languages;
        // keep those international sources while displaying its English title.
        if (!storyTitle || !isEnglishLanguage(story?.language)) continue;

        const storyUrl = safeUrl(story?.permalink, { checkNewsOnly: true });
        if (!storyUrl) continue;

        const candidates = (Array.isArray(story?.articles) ? story.articles : [])
            .filter(article => {
                const title = String(article?.title || "").replace(/\s+/g, " ").trim();
                const link = safeUrl(article?.url);
                const use = String(article?.rights?.ai_use || "unknown").toLowerCase();
                return Boolean(
                    title &&
                    link &&
                    ALLOWED_HEADLINE_USES.has(use)
                );
            })
            .sort((a, b) => usageRank(b) - usageRank(a));

        const sourceArticle = candidates[0];
        if (!sourceArticle) continue;
        validRecordCount++;

        const link = safeUrl(sourceArticle.url);
        const dedupeKey = link.toLowerCase();
        if (seenUrls.has(dedupeKey)) continue;

        const publishedAt = Date.parse(
            String(sourceArticle.published_at || story?.last_activity_at || story?.first_seen_at || "").trim()
        );
        if (!Number.isFinite(publishedAt)) continue;

        const age = now - publishedAt;
        if (age > CHECKNEWS_MAX_AGE_MS || age < -CHECKNEWS_MAX_FUTURE_SKEW_MS) continue;

        const title = storyTitle;
        let sourceName = String(sourceArticle.publisher || "").replace(/\s+/g, " ").trim();
        if (!sourceName) {
            try {
                sourceName = new URL(link).hostname.replace(/^www\./i, "");
            } catch {
                sourceName = "Unknown source";
            }
        }

        seenUrls.add(dedupeKey);
        articles.push({
            title,
            description: "",
            topicText: "",
            link,
            image_url: "",
            pubDate: new Date(publishedAt).toISOString(),
            source_name: sourceName,
            language: String(story.language || "").trim(),
            source_language: String(sourceArticle.language || "").trim(),
            source_country: String(sourceArticle.country || story?.country || "").trim(),
            newsCategory: normalizeCategory(story?.category, title),
            storyUrl,
            dateLabel: "Published"
        });
    }

    Object.defineProperty(articles, "diagnostics", {
        value: Object.freeze({
            sourceRecords: payload.results.length,
            validRecords: validRecordCount,
            normalizedArticles: articles.length,
            duplicateRecords: Math.max(0, validRecordCount - articles.length)
        }),
        enumerable: false
    });

    return articles;
}

export async function fetchCheckNewsArticles({
    fetchImpl = fetch,
    now = Date.now()
} = {}) {
    let response;
    try {
        response = await fetchImpl(buildCheckNewsRequestUrl(), {
            headers: {
                Accept: "application/json",
                "User-Agent": "Worth-It-News/2.0",
                "X-Agent-Name": "Worth-It-Calculator-News/1.0"
            }
        });
    } catch (error) {
        const errorName = String(error?.name || "Error")
            .replace(/[^A-Za-z0-9_-]/g, "")
            .slice(0, 40) || "Error";
        throw new Error("CHECKNEWS_NETWORK_ERROR: CheckNews fetch failed (" + errorName + ").");
    }

    if (response.status === 429) {
        throw new Error("CHECKNEWS_RATE_LIMIT: CheckNews API returned HTTP 429.");
    }
    if (!response.ok) {
        throw new Error("CHECKNEWS_HTTP_ERROR: CheckNews API returned HTTP " + response.status + ".");
    }

    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error("CHECKNEWS_INVALID_RESPONSE: CheckNews API returned invalid JSON.");
    }

    return normalizeCheckNewsPayload(data, now);
}
