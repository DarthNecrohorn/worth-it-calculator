const GDELT_DOC_ENDPOINT = "https://api.gdeltproject.org/api/v2/doc/doc";

const NEWS_MAX_AGE_MS = 96 * 60 * 60 * 1000;
const NEWS_MAX_FUTURE_SKEW_MS = 6 * 60 * 60 * 1000;
const GDELT_DEFAULT_429_RETRY_MS = 15 * 60 * 1000;
const GDELT_MAX_RETRY_AFTER_MS = 6 * 60 * 60 * 1000;

export function parseGdeltRetryAfterMs(value, now = Date.now()) {
    const raw = String(value || "").trim();
    if (!raw) return null;

    const seconds = Number(raw);
    const timestamp = Number.isFinite(seconds)
        ? now + Math.max(0, seconds) * 1000
        : Date.parse(raw);
    if (!Number.isFinite(timestamp)) return null;

    return Math.max(0, timestamp - now);
}

/*
 * One broad article-list request supplies all twelve Worth It categories.
 * Keep this as a single request: GDELT asks clients to leave at least five
 * seconds between DOC API requests.
 */
export const GDELT_NEWS_QUERY = [
    "world",
    "technology",
    "software",
    "business",
    "economy",
    "science",
    "research",
    "sports",
    "crime",
    "police",
    "entertainment",
    "culture",
    "health",
    "medical",
    "environment",
    "climate",
    "food",
    "education"
].join(" OR ");

export function buildGdeltDocRequestUrl() {
    const url = new URL(GDELT_DOC_ENDPOINT);
    url.searchParams.set("query", "(" + GDELT_NEWS_QUERY + ") sourcelang:English");
    url.searchParams.set("mode", "artlist");
    url.searchParams.set("maxrecords", "250");
    url.searchParams.set("timespan", "72h");
    url.searchParams.set("sort", "datedesc");
    url.searchParams.set("format", "json");
    return url.toString();
}

export function parseGdeltSeenDate(value) {
    const raw = String(value || "").trim();
    if (!raw) return null;

    const compact = raw.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
    const normalized = compact
        ? compact[1] + "-" + compact[2] + "-" + compact[3] + "T" +
          compact[4] + ":" + compact[5] + ":" + compact[6] + "Z"
        : raw;

    const timestamp = Date.parse(normalized);
    return Number.isFinite(timestamp) ? timestamp : null;
}

export function normalizeGdeltArticle(article, now = Date.now()) {
    const title = String(article?.title || "").replace(/\s+/g, " ").trim();
    const rawUrl = String(article?.url || "").trim();
    const timestamp = parseGdeltSeenDate(
        article?.seendate || article?.publishedAt || article?.date
    );

    if (!title || !rawUrl || timestamp === null) return null;

    let articleUrl;
    try {
        articleUrl = new URL(rawUrl);
    } catch {
        return null;
    }

    if (!["http:", "https:"].includes(articleUrl.protocol)) return null;

    const age = now - timestamp;
    if (age > NEWS_MAX_AGE_MS || age < -NEWS_MAX_FUTURE_SKEW_MS) return null;

    const sourceName = String(
        article?.domain || articleUrl.hostname || ""
    ).trim().toLowerCase();

    let urlTopicText = "";
    try {
        urlTopicText = decodeURIComponent(articleUrl.pathname);
    } catch {
        urlTopicText = articleUrl.pathname;
    }

    return {
        title,
        description: "",
        topicText: urlTopicText.replace(/^\/+|\/+$/g, "").replace(/[\/_-]+/g, " "),
        link: articleUrl.toString(),
        image_url: "",
        pubDate: new Date(timestamp).toISOString(),
        source_name: sourceName,
        language: String(article?.language || "").trim(),
        source_country: String(article?.sourcecountry || "").trim()
    };
}

export function normalizeGdeltDocPayload(data, now = Date.now()) {
    if (!data || !Array.isArray(data.articles)) {
        throw new Error("GDELT returned an unexpected article-list response.");
    }

    const seenUrls = new Set();
    const articles = [];
    let validRecordCount = 0;

    for (const record of data.articles) {
        const article = normalizeGdeltArticle(record, now);
        if (!article) continue;
        validRecordCount++;

        const key = article.link.toLowerCase();
        if (seenUrls.has(key)) continue;

        seenUrls.add(key);
        articles.push(article);
    }

    // Keep the public return type as an array while retaining safe counts for
    // the News refresh diagnostics. These properties never contain article
    // titles, URLs, publishers or other source content.
    Object.defineProperty(articles, "diagnostics", {
        value: Object.freeze({
            sourceRecords: data.articles.length,
            validRecords: validRecordCount,
            normalizedArticles: articles.length,
            duplicateRecords: validRecordCount - articles.length
        }),
        enumerable: false
    });

    return articles;
}

export async function fetchGdeltDocArticles({
    fetchImpl = fetch,
    now = Date.now()
} = {}) {
    const url = buildGdeltDocRequestUrl();
    let response;

    try {
        response = await fetchImpl(url, {
            headers: {
                Accept: "application/json",
                "User-Agent": "Worth-It-News/2.0"
            }
        });
    } catch (error) {
        const errorName = String(error?.name || "Error")
            .replace(/[^A-Za-z0-9_-]/g, "")
            .slice(0, 40) || "Error";
        throw new Error("GDELT DOC API network fetch failed (" + errorName + ").");
    }

    let body;
    try {
        body = await response.text();
    } catch (error) {
        const errorName = String(error?.name || "Error")
            .replace(/[^A-Za-z0-9_-]/g, "")
            .slice(0, 40) || "Error";
        throw new Error("GDELT DOC API response body read failed (" + errorName + ").");
    }

    if (response.status === 429) {
        const parsedRetryAfterMs = parseGdeltRetryAfterMs(
            response.headers?.get?.("retry-after"),
            now
        );
        const retryAfterMs = Math.min(
            GDELT_MAX_RETRY_AFTER_MS,
            Math.max(60 * 1000, parsedRetryAfterMs || GDELT_DEFAULT_429_RETRY_MS)
        );
        const error = new Error(
            "GDELT DOC API rate limit reached (HTTP 429). The previous cached News feed will be used when available."
        );
        error.retryAfterMs = retryAfterMs;
        error.upstreamStatus = 429;
        throw error;
    }

    if (!response.ok) {
        throw new Error("GDELT DOC API request failed (HTTP " + response.status + ").");
    }

    const contentType = String(response.headers?.get?.("content-type") || "").toLowerCase();
    if (contentType && !contentType.includes("json")) {
        throw new Error(
            "GDELT DOC API returned a non-JSON response: " + body.slice(0, 240)
        );
    }

    let data;
    try {
        data = JSON.parse(body);
    } catch {
        throw new Error(
            "GDELT DOC API returned invalid JSON: " + body.slice(0, 240)
        );
    }

    return normalizeGdeltDocPayload(data, now);
}


const GDELT_GAL_RSS_ENDPOINT = "https://data.gdeltproject.org/gdeltv3/gal/feed.rss";
const GDELT_GAL_MAX_RECORDS = 1500;

function decodeGdeltXmlText(value) {
    return String(value || "")
        .replace(/^\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*$/i, "$1")
        .replace(/&amp;/gi, "&")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"')
        .replace(/&apos;/gi, "'")
        .replace(/&#(\\d+);/g, (match, code) => {
            const point = Number(code);
            return Number.isInteger(point) && point >= 0 && point <= 0x10ffff
                ? String.fromCodePoint(point)
                : match;
        })
        .replace(/&#x([0-9a-f]+);/gi, (match, code) => {
            const point = Number.parseInt(code, 16);
            return Number.isInteger(point) && point >= 0 && point <= 0x10ffff
                ? String.fromCodePoint(point)
                : match;
        })
        .trim();
}

function extractGdeltRssTag(block, tagName) {
    const escapedTag = tagName.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&");
    const match = String(block || "").match(
        new RegExp("<" + escapedTag + "(?:\\\\s[^>]*)?>([\\\\s\\\\S]*?)</" + escapedTag + ">", "i")
    );
    return match ? decodeGdeltXmlText(match[1]) : "";
}

export function normalizeGdeltGalRssPayload(xml, now = Date.now()) {
    const source = String(xml || "");
    if (!/<rss[\\s>]/i.test(source) || !/<channel[\\s>]/i.test(source)) {
        throw new Error("GDELT GAL RSS returned an unexpected feed response.");
    }

    const articles = [];
    const seenUrls = new Set();
    let sourceRecords = 0;
    let validRecords = 0;
    const itemPattern = /<item\\b[^>]*>([\\s\\S]*?)<\\/item>/gi;
    let match;

    while ((match = itemPattern.exec(source)) && sourceRecords < GDELT_GAL_MAX_RECORDS) {
        sourceRecords++;
        const item = match[1];
        const title = extractGdeltRssTag(item, "title").replace(/\\s+/g, " ").trim();
        const rawUrl = extractGdeltRssTag(item, "link");
        const rawDate = extractGdeltRssTag(item, "pubDate");
        const timestamp = Date.parse(rawDate);
        if (!title || !rawUrl || !Number.isFinite(timestamp)) continue;

        const age = now - timestamp;
        if (age > NEWS_MAX_AGE_MS || age < -NEWS_MAX_FUTURE_SKEW_MS) continue;

        let articleUrl;
        try {
            articleUrl = new URL(rawUrl);
        } catch {
            continue;
        }
        if (!["http:", "https:"].includes(articleUrl.protocol)) continue;

        const key = articleUrl.toString().toLowerCase();
        if (seenUrls.has(key)) continue;
        seenUrls.add(key);
        validRecords++;

        let topicText = "";
        try {
            topicText = decodeURIComponent(articleUrl.pathname);
        } catch {
            topicText = articleUrl.pathname;
        }

        articles.push({
            title,
            description: "",
            topicText: topicText.replace(/^\\/+|\\/+$/g, "").replace(/[\\/_-]+/g, " "),
            link: articleUrl.toString(),
            image_url: "",
            pubDate: new Date(timestamp).toISOString(),
            dateLabel: "Seen by GDELT",
            source_name: articleUrl.hostname.replace(/^www\\./i, ""),
            language: "",
            source_language: "",
            source_country: "",
            provider: "GDELT GAL RSS"
        });
    }

    Object.defineProperty(articles, "diagnostics", {
        value: Object.freeze({
            sourceRecords,
            validRecords,
            normalizedArticles: articles.length,
            duplicateRecords: Math.max(0, validRecords - articles.length)
        }),
        enumerable: false
    });

    if (!articles.length) {
        throw new Error("GDELT GAL RSS returned no recent article records.");
    }

    return articles;
}

export async function fetchGdeltGalArticles({
    fetchImpl = fetch,
    now = Date.now()
} = {}) {
    let response;
    try {
        response = await fetchImpl(GDELT_GAL_RSS_ENDPOINT, {
            headers: {
                Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
                "User-Agent": "Worth-It-News/2.0"
            }
        });
    } catch (error) {
        const errorName = String(error?.name || "Error")
            .replace(/[^A-Za-z0-9_-]/g, "")
            .slice(0, 40) || "Error";
        throw new Error("GDELT GAL RSS network fetch failed (" + errorName + ").");
    }

    if (response.status === 429) {
        const parsedRetryAfterMs = parseGdeltRetryAfterMs(
            response.headers?.get?.("retry-after"),
            now
        );
        const error = new Error("GDELT GAL RSS rate limit reached (HTTP 429).");
        error.retryAfterMs = Math.min(
            GDELT_MAX_RETRY_AFTER_MS,
            Math.max(60 * 1000, parsedRetryAfterMs || GDELT_DEFAULT_429_RETRY_MS)
        );
        error.upstreamStatus = 429;
        throw error;
    }

    if (!response.ok) {
        throw new Error("GDELT GAL RSS request failed (HTTP " + response.status + ").");
    }

    let body;
    try {
        body = await response.text();
    } catch (error) {
        const errorName = String(error?.name || "Error")
            .replace(/[^A-Za-z0-9_-]/g, "")
            .slice(0, 40) || "Error";
        throw new Error("GDELT GAL RSS response body read failed (" + errorName + ").");
    }

    if (body.length > 4 * 1024 * 1024) {
        throw new Error("GDELT GAL RSS response exceeded the 4 MB safety limit.");
    }

    return normalizeGdeltGalRssPayload(body, now);
}
