const CHECKNEWS_ENDPOINT = "https://www.checknews.org/api/v1/search.php";
const CHECKNEWS_MAX_ARTICLES = 150;
const CHECKNEWS_MAX_SOURCE_ARTICLES_PER_STORY = 8;
const CHECKNEWS_MIN_SOURCES_PER_STORY = 2;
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

const NON_ENGLISH_HEADLINE_TERMS = new Set([
    // Spanish
    "de", "del", "mas", "una", "uno", "unos", "unas", "esta", "este",
    "estas", "estos", "semana", "columna", "decomisan", "libras", "droga",
    "segun", "desde", "hacia", "entre", "como", "las", "los", "para",
    "con", "por", "pero", "tras", "tambien", "sobre", "durante", "hoy",
    "ayer", "noticias", "gobierno", "seguridad",
    // Portuguese
    "uma", "umas", "uns", "dos", "das", "nao", "tambem", "hoje",
    "amanha", "apos", "depois", "novo", "nova", "brasileiro", "brasileira",
    // French
    "les", "des", "une", "aux", "dans", "avec", "sont", "apres",
    "cette", "pour", "sur", "qui", "selon", "plusieurs", "contre",
    // German
    "der", "die", "das", "den", "dem", "eine", "einer", "einem",
    "und", "mit", "von", "zum", "zur", "fur", "nicht", "ist",
    "sind", "nach", "uber", "bei", "aus", "heute",
    // Italian
    "della", "delle", "degli", "dell", "che", "sul", "sulla",
    "nella", "sono", "dopo", "oggi", "nuovo", "nuova", "anche"
]);

const ENGLISH_HEADLINE_TERMS = new Set([
    "the", "a", "an", "and", "or", "to", "in", "on", "for", "as",
    "with", "from", "after", "before", "over", "under", "says", "said",
    "has", "have", "is", "are", "was", "were", "new", "how", "what",
    "why", "who", "when", "where", "while", "amid", "will", "by",
    "at", "its", "their", "your", "his", "her", "they", "this",
    "that", "than", "into", "against", "near", "during", "among",
    "across", "could", "would", "should", "may", "might", "must",
    "can", "not", "no", "more", "most", "less", "between", "all",
    "some", "many", "each", "one", "two", "three", "first", "last",
    "today", "latest", "reports", "reported", "confirms", "confirmed",
    "reveals", "revealed", "officials", "government", "court",
    "company", "market", "announces", "announced", "concludes",
    "conclude", "talks", "fast", "tracks", "launches", "launched"
]);

const NON_LATIN_HEADLINE_SCRIPT =
    /[\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Devanagari}\p{Script=Thai}]/u;

export function isLikelyEnglishHeadline(value) {
    const title = String(value || "").trim();
    if (!title || NON_LATIN_HEADLINE_SCRIPT.test(title)) return false;

    const normalized = title
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{M}/gu, "");
    const words = normalized.match(/[a-z]+/g) || [];
    if (words.length < 2) return false;

    const foreignHits = words.filter(word =>
        NON_ENGLISH_HEADLINE_TERMS.has(word)
    ).length;
    const englishHits = words.filter(word =>
        ENGLISH_HEADLINE_TERMS.has(word)
    ).length;

    // Reject clear foreign-language syntax while keeping English headlines
    // containing non-English names and place names.
    if (foreignHits >= 2 && foreignHits / words.length >= 0.18) {
        return englishHits >= Math.max(2, foreignHits + 1);
    }

    if (foreignHits > 0 && englishHits === 0 && words.length <= 5) {
        return false;
    }

    return true;
}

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
    url.searchParams.set("max_articles", String(CHECKNEWS_MAX_SOURCE_ARTICLES_PER_STORY));
    url.searchParams.set("min_sources", String(CHECKNEWS_MIN_SOURCES_PER_STORY));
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
    const selectedPublisherCounts = new Map();
    const selectedCountryCounts = new Map();
    let validRecordCount = 0;

    for (const story of payload.results) {
        if (articles.length >= CHECKNEWS_MAX_ARTICLES) break;

        const storyTitle = String(story?.title || "").replace(/\s+/g, " ").trim();

        // The API's language filter applies to the grouped story. A grouped
        // story can contain source articles from other countries and languages;
        // keep those international sources while displaying its English title.
        if (!storyTitle || !isEnglishLanguage(story?.language)) continue;

        const hasEnglishStoryTitle = isLikelyEnglishHeadline(storyTitle);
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
                    !seenUrls.has(link.toLowerCase()) &&
                    ALLOWED_HEADLINE_USES.has(use)
                );
            })
            .sort((a, b) => usageRank(b) - usageRank(a));

        const englishSourceCandidates = hasEnglishStoryTitle
            ? candidates
            : candidates.filter(article =>
                isEnglishLanguage(article?.language) &&
                isLikelyEnglishHeadline(article?.title)
            );
        if (!englishSourceCandidates.length) continue;

        // Choose a permitted source from a less represented country/outlet
        // where possible, then prefer the strongest headline-use permission.
        englishSourceCandidates.sort((a, b) => {
            const countryA = String(a?.country || story?.country || "").trim().toUpperCase();
            const countryB = String(b?.country || story?.country || "").trim().toUpperCase();
            const publisherA = String(a?.publisher || "").trim().toLowerCase();
            const publisherB = String(b?.publisher || "").trim().toLowerCase();
            const countryCountA = /^[A-Z]{2}$/.test(countryA)
                ? (selectedCountryCounts.get(countryA) || 0)
                : Number.MAX_SAFE_INTEGER;
            const countryCountB = /^[A-Z]{2}$/.test(countryB)
                ? (selectedCountryCounts.get(countryB) || 0)
                : Number.MAX_SAFE_INTEGER;
            if (countryCountA !== countryCountB) return countryCountA - countryCountB;

            const publisherCountA = selectedPublisherCounts.get(publisherA) || 0;
            const publisherCountB = selectedPublisherCounts.get(publisherB) || 0;
            if (publisherCountA !== publisherCountB) return publisherCountA - publisherCountB;

            const englishLanguageDifference =
                Number(isEnglishLanguage(b?.language)) -
                Number(isEnglishLanguage(a?.language));
            if (englishLanguageDifference) return englishLanguageDifference;

            const rightsDifference = usageRank(b) - usageRank(a);
            if (rightsDifference) return rightsDifference;

            return (Date.parse(b?.published_at || "") || 0) -
                (Date.parse(a?.published_at || "") || 0);
        });

        const sourceArticle = englishSourceCandidates[0];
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

        const displayTitle = hasEnglishStoryTitle
            ? storyTitle
            : String(sourceArticle.title || "").replace(/\\s+/g, " ").trim();
        if (!isLikelyEnglishHeadline(displayTitle)) continue;

        const sourceCountry = String(
            sourceArticle.country || story?.country || ""
        ).trim().toUpperCase();
        const sourcePublisherKey = sourceName.toLowerCase();

        seenUrls.add(dedupeKey);
        if (/^[A-Z]{2}$/.test(sourceCountry)) {
            selectedCountryCounts.set(
                sourceCountry,
                (selectedCountryCounts.get(sourceCountry) || 0) + 1
            );
        }
        selectedPublisherCounts.set(
            sourcePublisherKey,
            (selectedPublisherCounts.get(sourcePublisherKey) || 0) + 1
        );

        const rawCoverageCount = Number(
            story?.source_count ||
            story?.article_count ||
            (Array.isArray(story?.articles) ? story.articles.length : 1)
        );
        const coverageSourceCount = Number.isFinite(rawCoverageCount) && rawCoverageCount > 0
            ? Math.min(100, Math.floor(rawCoverageCount))
            : 1;

        articles.push({
            title: displayTitle,
            description: "",
            topicText: "",
            link,
            image_url: "",
            pubDate: new Date(publishedAt).toISOString(),
            source_name: sourceName,
            language: "en",
            source_language: String(sourceArticle.language || "").trim(),
            source_country: sourceCountry,
            coverage_source_count: coverageSourceCount,
            newsCategory: normalizeCategory(story?.category, displayTitle),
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
