import { recordAdminApiUsage } from "../lib/admin-usage.js";
import { fetchGdeltDocArticles, fetchGdeltGalArticles } from "../lib/news-gdelt.js";
import { fetchCheckNewsArticles, isLikelyEnglishHeadline } from "../lib/news-checknews.js";
import {
    NEWS_REFRESH_INTERVAL_MS,
    NEWS_FAILED_RETRY_INTERVAL_MS,
    NEWS_REFRESHES_PER_DAY,
    ensureGlobalNewsCache,
    expireGlobalNewsFeedForPolicyChange,
    getGlobalNewsRefreshQuota,
    isNewsFeedPayloadUsable,
    claimGlobalNewsRefresh,
    saveGlobalNewsFeed,
    seedGlobalNewsFeedIfMissing,
    releaseGlobalNewsRefresh,
    parseGlobalNewsPayload,
    isGlobalNewsPayloadUsable
} from "../lib/news-cache.js";

export function hasExpiredGlobalNewsRefreshLock(cacheRow, now = Date.now()) {
    const lockToken = String(cacheRow?.refresh_lock_token || "").trim();
    const lockUntil = Number(cacheRow?.refresh_lock_until_ms || 0);
    return Boolean(lockToken) && lockUntil <= now;
}

export function shouldServeSharedNewsPayloadFromD1(cacheRow, hasUsableSharedPayload, now = Date.now()) {
    const nextRefreshAt = Number(cacheRow?.next_refresh_at_ms || 0);
    return Boolean(
        hasUsableSharedPayload &&
        nextRefreshAt > now &&
        !hasExpiredGlobalNewsRefreshLock(cacheRow, now)
    );
}

export function buildSharedNewsResponse(payload, cacheState, diagnostics = {}) {
    const generatedAt = String(payload?.__meta?.generatedAt || "");
    const headers = {
        "Cache-Control": "public, max-age=60, s-maxage=300",
        "X-News-Cache": cacheState,
        "X-News-Provider": String(payload?.__meta?.provider || "GDELT Project + CheckNews API"),
        "X-News-Refresh-Interval-Seconds": String(NEWS_REFRESH_INTERVAL_MS / 1000)
    };

    if (generatedAt) headers["X-News-Generated-At"] = generatedAt;

    const cacheRow = diagnostics.cacheRow || null;
    const quota = diagnostics.quota || null;

    if (cacheRow || quota || diagnostics.lastError) {
        const now = Date.now();
        const lastAttemptAtMs = Number(
            cacheRow?.last_attempt_at_ms || quota?.newestAttemptAtMs || 0
        );
        const lastSuccessAtMs = Number(cacheRow?.last_success_at_ms || 0);
        const nextAttemptAtMs = Math.max(
            Number(diagnostics.nextAttemptAtMs || 0),
            Number(cacheRow?.next_refresh_at_ms || 0),
            Number(quota?.nextAvailableAtMs || 0),
            cacheRow?.refresh_lock_token && Number(cacheRow?.refresh_lock_until_ms || 0) > now
                ? Number(cacheRow.refresh_lock_until_ms)
                : 0
        );
        const lastErrorCode = classifyNewsRefreshError(
            diagnostics.lastError ?? cacheRow?.last_error,
            cacheState
        );

        const lastAttemptAt = toNewsDiagnosticTimestamp(lastAttemptAtMs);
        const lastSuccessAt = toNewsDiagnosticTimestamp(lastSuccessAtMs);
        const nextAttemptAt = toNewsDiagnosticTimestamp(nextAttemptAtMs);

        if (lastAttemptAt) headers["X-News-Last-Attempt-At"] = lastAttemptAt;
        if (lastSuccessAt) headers["X-News-Last-Success-At"] = lastSuccessAt;
        if (nextAttemptAt) headers["X-News-Next-Attempt-At"] = nextAttemptAt;
        if (lastErrorCode) headers["X-News-Last-Error-Code"] = lastErrorCode;

        if (nextAttemptAtMs > now) {
            headers["Retry-After"] = String(
                Math.max(1, Math.ceil((nextAttemptAtMs - now) / 1000))
            );
        }

        if (quota) {
            headers["X-News-Quota-Attempts"] = String(Number(quota.attempts || 0));
            headers["X-News-Quota-Remaining"] = String(Number(quota.remaining || 0));
            if (quota.oldestAttemptAtMs) {
                headers["X-News-Quota-Oldest-Attempt"] =
                    toNewsDiagnosticTimestamp(quota.oldestAttemptAtMs);
            }
            if (quota.newestAttemptAtMs) {
                headers["X-News-Quota-Newest-Attempt"] =
                    toNewsDiagnosticTimestamp(quota.newestAttemptAtMs);
            }
        }

        const articleProcessing = parseNewsArticlePipelineDiagnostics(
            diagnostics.lastError ?? cacheRow?.last_error
        );
        if (articleProcessing) {
            if (articleProcessing.sourceRecords !== null) {
                headers["X-News-GDELT-Source-Records"] = String(articleProcessing.sourceRecords);
            }
            if (articleProcessing.normalizedArticles !== null) {
                headers["X-News-GDELT-Normalized-Articles"] = String(articleProcessing.normalizedArticles);
            }
            if (articleProcessing.categorizedArticles !== null) {
                headers["X-News-GDELT-Categorized-Articles"] = String(articleProcessing.categorizedArticles);
            }
            if (articleProcessing.finalArticles !== null) {
                headers["X-News-GDELT-Final-Articles"] = String(articleProcessing.finalArticles);
            }
        }
    }

    return Response.json(payload, { headers });
}

function putLocalNewsCache(context, cache, key, response) {
    const write = cache.put(key, response.clone()).catch(error => {
        console.warn("Could not write the local News edge cache:", error);
    });
    if (typeof context?.waitUntil === "function") context.waitUntil(write);
    else void write;
}

function toNewsDiagnosticTimestamp(value) {
    const timestamp = Number(value || 0);
    return Number.isFinite(timestamp) && timestamp > 0
        ? new Date(timestamp).toISOString()
        : null;
}

export function classifyNewsRefreshError(value, cacheState) {
    if (cacheState === "D1_UNAVAILABLE" || cacheState === "D1_READ_ERROR") {
        return "D1_STORAGE_ERROR";
    }

    const message = String(value || "").toLowerCase();
    if (!message) return null;
    if (/checknews source failed \(checknews_rate_limit\)/.test(message)) return "CHECKNEWS_RATE_LIMIT";
    if (/checknews source failed \(checknews_network_error\)/.test(message)) return "CHECKNEWS_NETWORK_ERROR";
    if (/checknews source failed \(checknews_invalid_response\)/.test(message)) return "CHECKNEWS_INVALID_RESPONSE";
    if (/checknews source failed \(checknews_http_error\)/.test(message)) return "CHECKNEWS_HTTP_ERROR";
    if (/checknews_rate_limit/.test(message)) return "CHECKNEWS_RATE_LIMIT";
    if (/checknews_network_error/.test(message)) return "CHECKNEWS_NETWORK_ERROR";
    if (/checknews_invalid_response/.test(message)) return "CHECKNEWS_INVALID_RESPONSE";
    if (/checknews_http_error/.test(message)) return "CHECKNEWS_HTTP_ERROR";
    if (/\b429\b|rate limit/.test(message)) return "GDELT_RATE_LIMIT";
    // Abort errors can happen during either fetch or body reading. Check them
    // before the stage-specific labels so they remain classified as timeouts.
    if (/timeout|timed out|aborted|aborterror/.test(message)) return "GDELT_TIMEOUT";
    if (/network fetch failed/.test(message)) return "GDELT_NETWORK_ERROR";
    if (/response body read failed/.test(message)) return "GDELT_RESPONSE_READ_ERROR";
    if (/no recent articles that could be classified/.test(message)) {
        return "GDELT_NO_CLASSIFIABLE_ARTICLES";
    }
    if (/invalid json|non-json|unexpected article-list|unexpected.*response/.test(message)) {
        return "GDELT_INVALID_RESPONSE";
    }
    if (/http [45]\d\d|request failed/.test(message)) return "GDELT_HTTP_ERROR";
    if (/d1|database|sqlite|sql|binding|cache row/.test(message)) return "D1_STORAGE_ERROR";
    return "UPSTREAM_REFRESH_ERROR";
}

const NEWS_DIAGNOSTIC_CATEGORIES = [
    "world",
    "technology",
    "business",
    "science",
    "sports",
    "crime",
    "entertainment",
    "culture",
    "health",
    "environment",
    "food",
    "education"
];

export function parseNewsArticlePipelineDiagnostics(value) {
    const message = String(value || "");
    const marker = "GDELT_ARTICLE_PIPELINE=";
    const markerIndex = message.lastIndexOf(marker);
    if (markerIndex < 0) return null;

    const serialized = message.slice(markerIndex + marker.length).trim();
    if (!serialized.startsWith("{") || serialized.length > 2048) return null;

    try {
        const parsed = JSON.parse(serialized);
        const safeCount = value => {
            if (value === null || value === undefined || value === "") return null;
            const count = Number(value);
            return Number.isSafeInteger(count) && count >= 0 && count <= 10000
                ? count
                : null;
        };
        const categoryMatches = {};

        for (const category of NEWS_DIAGNOSTIC_CATEGORIES) {
            categoryMatches[category] = safeCount(parsed?.categoryMatches?.[category]) ?? 0;
        }

        return {
            sourceRecords: safeCount(parsed?.sourceRecords),
            validRecords: safeCount(parsed?.validRecords),
            normalizedArticles: safeCount(parsed?.normalizedArticles),
            duplicateRecords: safeCount(parsed?.duplicateRecords),
            categorizedArticles: safeCount(parsed?.categorizedArticles),
            categoryMatches,
            finalArticles: safeCount(parsed?.finalArticles)
        };
    } catch {
        return null;
    }
}

function buildNewsUnavailableResponse(retrySeconds = 60, cacheState = "UNAVAILABLE", diagnostics = {}) {
    const cacheRow = diagnostics.cacheRow || null;
    const quota = diagnostics.quota || null;
    const lastAttemptAtMs = Number(
        cacheRow?.last_attempt_at_ms || quota?.newestAttemptAtMs || 0
    );
    const lastSuccessAtMs = Number(cacheRow?.last_success_at_ms || 0);
    const nextAttemptAtMs = Number(
        diagnostics.nextAttemptAtMs || quota?.nextAvailableAtMs || 0
    );
    const lastErrorCode = classifyNewsRefreshError(
        diagnostics.lastError ?? cacheRow?.last_error,
        cacheState
    );
    const articleProcessing = parseNewsArticlePipelineDiagnostics(
        diagnostics.lastError ?? cacheRow?.last_error
    );
    const quotaDetails = quota ? {
        maximumAttempts: NEWS_REFRESHES_PER_DAY,
        windowSeconds: 24 * 60 * 60,
        attemptsInWindow: Number(quota.attempts || 0),
        remainingAttempts: Number(quota.remaining || 0),
        oldestAttemptAt: toNewsDiagnosticTimestamp(quota.oldestAttemptAtMs),
        newestAttemptAt: toNewsDiagnosticTimestamp(quota.newestAttemptAtMs),
        nextAvailableAt: toNewsDiagnosticTimestamp(quota.nextAvailableAtMs)
    } : null;
    const refreshDetails = {
        lastAttemptAt: toNewsDiagnosticTimestamp(lastAttemptAtMs),
        lastSuccessfulFeedAt: toNewsDiagnosticTimestamp(lastSuccessAtMs),
        nextAttemptAt: toNewsDiagnosticTimestamp(nextAttemptAtMs),
        lastErrorCode,
        ...(articleProcessing ? { articleProcessing } : {})
    };
    const headers = {
        "Cache-Control": "no-store",
        "Retry-After": String(Math.max(5, Math.ceil(Number(retrySeconds) || 60))),
        "X-News-Cache": cacheState,
        "X-News-Quota-Window-Seconds": String(24 * 60 * 60)
    };

    if (quota) {
        headers["X-News-Quota-Attempts"] = String(quotaDetails.attemptsInWindow);
        headers["X-News-Quota-Remaining"] = String(quotaDetails.remainingAttempts);
        if (quotaDetails.oldestAttemptAt) {
            headers["X-News-Quota-Oldest-Attempt"] = quotaDetails.oldestAttemptAt;
        }
        if (quotaDetails.newestAttemptAt) {
            headers["X-News-Quota-Newest-Attempt"] = quotaDetails.newestAttemptAt;
        }
    }
    if (refreshDetails.lastAttemptAt) {
        headers["X-News-Last-Attempt-At"] = refreshDetails.lastAttemptAt;
    }
    if (refreshDetails.lastSuccessfulFeedAt) {
        headers["X-News-Last-Success-At"] = refreshDetails.lastSuccessfulFeedAt;
    }
    if (refreshDetails.nextAttemptAt) {
        headers["X-News-Next-Attempt-At"] = refreshDetails.nextAttemptAt;
    }
    if (lastErrorCode) headers["X-News-Last-Error-Code"] = lastErrorCode;
    if (articleProcessing) {
        if (articleProcessing.sourceRecords !== null) {
            headers["X-News-GDELT-Source-Records"] = String(articleProcessing.sourceRecords);
        }
        if (articleProcessing.normalizedArticles !== null) {
            headers["X-News-GDELT-Normalized-Articles"] = String(articleProcessing.normalizedArticles);
        }
        if (articleProcessing.categorizedArticles !== null) {
            headers["X-News-GDELT-Categorized-Articles"] = String(articleProcessing.categorizedArticles);
        }
        if (articleProcessing.finalArticles !== null) {
            headers["X-News-GDELT-Final-Articles"] = String(articleProcessing.finalArticles);
        }
    }

    const code = cacheState === "D1_DAILY_QUOTA_EXHAUSTED"
        ? "NEWS_DAILY_QUOTA_EXHAUSTED"
        : cacheState === "UPSTREAM_REFRESH_FAILED"
            ? "NEWS_REFRESH_FAILED"
            : "NEWS_TEMPORARILY_UNAVAILABLE";

    return Response.json(
        {
            error: "News is temporarily unavailable. The last successful feed will be restored when it is available.",
            code,
            cacheState,
            diagnostics: {
                quota: quotaDetails,
                refresh: refreshDetails
            }
        },
        { status: 503, headers }
    );
}

async function findUsableEdgeNewsBackup(cache, keys, now = Date.now()) {
    for (const key of keys) {
        const response = await cache.match(key);
        if (!response) continue;

        const payload = await response.clone().json().catch(() => null);
        if (isNewsFeedPayloadUsable(payload, now)) {
            return { response, payload };
        }
    }

    return null;
}

function buildEdgeNewsFallback(backup, cacheState) {
    const response = new Response(backup.response.body, backup.response);
    response.headers.set("Cache-Control", "public, max-age=60, s-maxage=60");
    response.headers.set("X-News-Cache", cacheState);
    response.headers.set(
        "X-News-Provider",
        String(backup.payload?.__meta?.provider || "GDELT Project + CheckNews API")
    );

    const generatedAt = String(backup.payload?.__meta?.generatedAt || "");
    if (generatedAt) response.headers.set("X-News-Generated-At", generatedAt);

    return response;
}

async function cachePreviewNewsCooldown(cache, key, error) {
    const retrySeconds = Math.ceil(NEWS_REFRESH_INTERVAL_MS / 1000);
    const retryAt = Date.now() + NEWS_REFRESH_INTERVAL_MS;
    const marker = Response.json(
        {
            retryAt,
            reason: String(error?.message || "GDELT refresh failed").slice(0, 120)
        },
        {
            headers: {
                "Cache-Control": `public, max-age=${retrySeconds}, s-maxage=${retrySeconds}`
            }
        }
    );
    try {
        await cache.put(key, marker);
    } catch (cacheError) {
        console.warn("Could not persist the Preview News cooldown:", cacheError);
    }
}

function normalizeNewsImageUrl(value) {

    return String(
        value || ""
    )
        .trim()
        .replace(
            /^http:\/\//i,
            "https://"
        );

}

export async function onRequestGet(context) {

    /*
     * D1 is the single shared source of truth for all Cloudflare locations.
     * A conditional D1 update claims each global refresh, so 1,000 visitors
     * (and multiple Cloudflare POPs) still share one GDELT request.
     *
     * A rolling D1 ledger caps all attempts at 25 per 24 hours. Successful
     * refreshes remain evenly spaced; failed attempts can retry after five
     * minutes while quota remains, avoiding an hour-long empty-feed outage.
     */

    const requestUrl = new URL(context.request.url);
    const isPagesPreview = requestUrl.hostname.endsWith(".worth-it-calculator.pages.dev") &&
        requestUrl.hostname !== "worth-it-calculator.pages.dev";
    const newsDb = context?.env?.DB || null;
    let previewLocalFallback = isPagesPreview && !newsDb;
    let CACHE_TTL = previewLocalFallback
        ? NEWS_REFRESH_INTERVAL_MS / 1000
        : 5 * 60;
    const STALE_CACHE_TTL = 96 * 60 * 60;
    const cache = caches.default;
    const now = Date.now();
    let newsCacheRow = null;
    let newsRefreshLockToken = null;
    const newsUpstreamRequestCounts = { gdelt: 0, checknews: 0 };
    const newsProviderDiagnostics = {
        gdelt: { available: false, articleCount: 0, errorCode: null },
        checknews: { available: false, articleCount: 0, errorCode: null }
    };
    let gdeltRetryAfterMs = 0;

    const sharedNewsCacheKey = isPagesPreview ? "preview" : "production";
    const cacheKeyUrl = `${requestUrl.origin}${requestUrl.pathname}/?news-cache=v36`;
    const cacheKey = new Request(cacheKeyUrl, { method: "GET" });
    const staleCacheKey = new Request(
        `${requestUrl.origin}${requestUrl.pathname}/?news-cache-stale=v36`,
        { method: "GET" }
    );
    const previousStaleCacheKey = new Request(
        `${requestUrl.origin}${requestUrl.pathname}/?news-cache-stale=v35`,
        { method: "GET" }
    );
    const olderStaleCacheKey = new Request(
        `${requestUrl.origin}${requestUrl.pathname}/?news-cache-stale=v34`,
        { method: "GET" }
    );
    const previousGenerationStaleCacheKey = new Request(
        `${requestUrl.origin}${requestUrl.pathname}/?news-cache-stale=v33`,
        { method: "GET" }
    );
    const olderGenerationStaleCacheKey = new Request(
        `${requestUrl.origin}${requestUrl.pathname}/?news-cache-stale=v32`,
        { method: "GET" }
    );
    const previousLegacyStaleCacheKey = new Request(
        `${requestUrl.origin}${requestUrl.pathname}/?news-cache-stale=v31`,
        { method: "GET" }
    );
    const legacyStaleCacheKey = new Request(
        `${requestUrl.origin}${requestUrl.pathname}/?news-cache-stale=v30`,
        { method: "GET" }
    );
    const oldestLegacyStaleCacheKey = new Request(
        `${requestUrl.origin}${requestUrl.pathname}/?news-cache-stale=v29`,
        { method: "GET" }
    );
    const oldestPreviousLegacyStaleCacheKey = new Request(
        `${requestUrl.origin}${requestUrl.pathname}/?news-cache-stale=v28`,
        { method: "GET" }
    );
    const oldestHistoricalStaleCacheKey = new Request(
        `${requestUrl.origin}${requestUrl.pathname}/?news-cache-stale=v27`,
        { method: "GET" }
    );
    const refreshCooldownKey = new Request(
        `${requestUrl.origin}${requestUrl.pathname}/?news-refresh-cooldown=v36`,
        { method: "GET" }
    );

    // A short POP-local cache prevents routine requests from reaching D1.
    // D1 remains authoritative and coordinates refreshes globally.
    const cachedResponse = await cache.match(cacheKey);
    if (cachedResponse) {
        const response = new Response(cachedResponse.body, cachedResponse);
        response.headers.set("X-News-Cache", "EDGE_HIT");
        return response;
    }

    if (isPagesPreview) {
        const cooldownMarker = await cache.match(refreshCooldownKey);
        if (cooldownMarker) {
            const staleBackup = await findUsableEdgeNewsBackup(
                cache,
                [staleCacheKey, previousStaleCacheKey, olderStaleCacheKey, previousGenerationStaleCacheKey, olderGenerationStaleCacheKey, previousLegacyStaleCacheKey, legacyStaleCacheKey, oldestLegacyStaleCacheKey, oldestPreviousLegacyStaleCacheKey, oldestHistoricalStaleCacheKey],
                now
            );
            if (staleBackup) {
                const response = buildEdgeNewsFallback(staleBackup, "PREVIEW_STALE_COOLDOWN");
                return response;
            }

            const marker = await cooldownMarker.json().catch(() => ({}));
            const retrySeconds = Math.max(
                5,
                Math.ceil((Number(marker?.retryAt) - Date.now()) / 1000)
            );
            const response = buildNewsUnavailableResponse(retrySeconds);
            response.headers.set("X-News-Cache", "PREVIEW_COOLDOWN");
            return response;
        }
    }

    if (!newsDb && !isPagesPreview) {
        const staleBackup = await findUsableEdgeNewsBackup(
            cache,
            [staleCacheKey, previousStaleCacheKey, olderStaleCacheKey, previousGenerationStaleCacheKey, olderGenerationStaleCacheKey, previousLegacyStaleCacheKey, legacyStaleCacheKey, oldestLegacyStaleCacheKey, oldestPreviousLegacyStaleCacheKey, oldestHistoricalStaleCacheKey],
            now
        );
        if (staleBackup) {
            const response = buildEdgeNewsFallback(staleBackup, "EDGE_STALE_NO_D1");
            return response;
        }
        console.error("News refresh disabled because the production shared Cloudflare D1 binding DB is unavailable.");
        return buildNewsUnavailableResponse(NEWS_REFRESH_INTERVAL_MS / 1000, "D1_UNAVAILABLE", {
            nextAttemptAtMs: now + NEWS_REFRESH_INTERVAL_MS
        });
    }

    if (previewLocalFallback) {
        // Pages Preview environments may not have a D1 Preview binding.
        // Keep testing isolated to this preview hostname and throttle its
        // POP-local cache for the same 25/day interval. Production never
        // falls back to per-POP refreshes.
        console.warn("News Preview is using its isolated edge cache because the D1 Preview binding is not configured.");
    } else try {
        newsCacheRow = await ensureGlobalNewsCache(newsDb, sharedNewsCacheKey);
        let sharedPayload = parseGlobalNewsPayload(newsCacheRow);

        const cachedProviderName = String(sharedPayload?.__meta?.provider || "");
        const isLegacySingleProviderFeed = [
            "GDELT DOC 2.0",
            "CheckNews API"
        ].includes(cachedProviderName);
        const isOldCheckNewsLanguagePolicy =
            cachedProviderName === "CheckNews API" &&
            sharedPayload?.__meta?.checkNewsLanguage !== "en-v2";
        const cachedGdeltMetadata = sharedPayload?.__meta?.providers?.gdelt || null;
        const isPreGalFallbackCombinedFeed =
            cachedProviderName.includes("CheckNews API") &&
            cachedGdeltMetadata?.available === false &&
            !cachedGdeltMetadata?.endpoint;

        if (
            isLegacySingleProviderFeed ||
            isOldCheckNewsLanguagePolicy ||
            isPreGalFallbackCombinedFeed
        ) {
            await expireGlobalNewsFeedForPolicyChange(
                newsDb,
                sharedNewsCacheKey,
                Number(newsCacheRow.generated_at_ms || 0),
                now
            );
            newsCacheRow = await ensureGlobalNewsCache(newsDb, sharedNewsCacheKey, now);
            sharedPayload = parseGlobalNewsPayload(newsCacheRow);
        }

        let hasUsableSharedPayload = isGlobalNewsPayloadUsable(newsCacheRow, now);

        // One-time migration: the previous v27 API retained a successful
        // 96-hour edge backup. Seed it into D1 before the first new refresh so
        // a first-request GDELT 429 can still serve the previous successful feed.
        if (!hasUsableSharedPayload) {
            const legacyStaleResponse = await cache.match(legacyStaleCacheKey) ||
                await cache.match(oldestLegacyStaleCacheKey) ||
                await cache.match(oldestPreviousLegacyStaleCacheKey);
            if (legacyStaleResponse) {
                const legacyPayload = await legacyStaleResponse.json().catch(() => null);
                const legacyGeneratedAt = Date.parse(String(legacyPayload?.__meta?.generatedAt || ""));
                const legacyHasStories = isNewsFeedPayloadUsable(legacyPayload, now);
                const legacyRow = {
                    payload_json: legacyHasStories ? JSON.stringify(legacyPayload) : null,
                    last_success_at_ms: legacyGeneratedAt
                };

                if (legacyHasStories && isGlobalNewsPayloadUsable(legacyRow, now)) {
                    await seedGlobalNewsFeedIfMissing(
                        newsDb,
                        legacyPayload,
                        legacyGeneratedAt,
                        sharedNewsCacheKey,
                        now
                    );
                    newsCacheRow = await ensureGlobalNewsCache(newsDb, sharedNewsCacheKey);
                    sharedPayload = parseGlobalNewsPayload(newsCacheRow);
                    hasUsableSharedPayload = isGlobalNewsPayloadUsable(newsCacheRow, now);
                }
            }
        }

        if (shouldServeSharedNewsPayloadFromD1(newsCacheRow, hasUsableSharedPayload, now)) {
            const response = buildSharedNewsResponse(sharedPayload, "D1_SHARED");
            putLocalNewsCache(context, cache, cacheKey, response);
            return response;
        }

        newsRefreshLockToken = await claimGlobalNewsRefresh(newsDb, now, sharedNewsCacheKey);

        if (!newsRefreshLockToken) {
            // A failed claim can mean either another POP owns the refresh lock
            // or the rolling daily quota is exhausted. Re-read both shared
            // records before deciding which stale-feed status to report.
            newsCacheRow = await ensureGlobalNewsCache(newsDb, sharedNewsCacheKey, now);
            const latestSharedPayload = parseGlobalNewsPayload(newsCacheRow);
            const latestHasUsablePayload = isGlobalNewsPayloadUsable(newsCacheRow, now);
            const latestQuota = await getGlobalNewsRefreshQuota(
                newsDb,
                now,
                sharedNewsCacheKey
            );
            const activeLockUntilMs = Number(newsCacheRow?.refresh_lock_until_ms || 0);
            const hasActiveRefreshLock = Boolean(
                newsCacheRow?.refresh_lock_token && activeLockUntilMs > now
            );
            const hasExpiredRefreshLock = hasExpiredGlobalNewsRefreshLock(newsCacheRow, now);
            const refreshIsDue =
                Number(newsCacheRow?.next_refresh_at_ms || 0) <= now ||
                hasExpiredRefreshLock;
            const dailyQuotaBlocksRefresh = Boolean(
                refreshIsDue &&
                !hasActiveRefreshLock &&
                latestQuota.remaining <= 0
            );

            if (latestHasUsablePayload) {
                const cacheState = hasActiveRefreshLock
                    ? "D1_STALE_REFRESH_IN_PROGRESS"
                    : dailyQuotaBlocksRefresh
                        ? "D1_DAILY_QUOTA_EXHAUSTED"
                        : "D1_STALE_REFRESH_CLAIM_UNAVAILABLE";
                const nextAttemptAtMs = hasActiveRefreshLock
                    ? Math.max(activeLockUntilMs, Number(latestQuota.nextAvailableAtMs || 0))
                    : dailyQuotaBlocksRefresh
                        ? Math.max(
                            Number(newsCacheRow?.next_refresh_at_ms || 0),
                            Number(latestQuota.nextAvailableAtMs || 0)
                        )
                        : Math.max(
                            Number(newsCacheRow?.next_refresh_at_ms || 0),
                            Number(latestQuota.nextAvailableAtMs || 0),
                            now + 60 * 1000
                        );
                const response = buildSharedNewsResponse(
                    latestSharedPayload || sharedPayload,
                    cacheState,
                    {
                        cacheRow: newsCacheRow,
                        quota: latestQuota,
                        nextAttemptAtMs
                    }
                );
                putLocalNewsCache(context, cache, cacheKey, response);
                return response;
            }

            // Another POP may have completed and saved the feed after this
            // request's initial D1 read but before its refresh claim failed.
            newsCacheRow = await ensureGlobalNewsCache(newsDb, sharedNewsCacheKey, now);
            const racedSharedPayload = parseGlobalNewsPayload(newsCacheRow);
            if (isGlobalNewsPayloadUsable(newsCacheRow, now)) {
                const response = buildSharedNewsResponse(racedSharedPayload, "D1_SHARED_AFTER_CLAIM_RACE");
                putLocalNewsCache(context, cache, cacheKey, response);
                return response;
            }

            // If the shared row is empty/expired, a previous successful feed
            // may still be available in this POP's 96-hour edge backup.
            const staleBackup = await findUsableEdgeNewsBackup(
                cache,
                [staleCacheKey, previousStaleCacheKey, olderStaleCacheKey, previousGenerationStaleCacheKey, olderGenerationStaleCacheKey, previousLegacyStaleCacheKey, legacyStaleCacheKey, oldestLegacyStaleCacheKey, oldestPreviousLegacyStaleCacheKey, oldestHistoricalStaleCacheKey],
                now
            );
            if (staleBackup) {
                const response = buildEdgeNewsFallback(staleBackup, "EDGE_STALE_D1_COOLDOWN");
                return response;
            }

            const quota = await getGlobalNewsRefreshQuota(newsDb, now, sharedNewsCacheKey);
            const retryAt = Math.max(
                Number(newsCacheRow.next_refresh_at_ms || 0),
                Number(newsCacheRow.refresh_lock_until_ms || 0),
                Number(quota.nextAvailableAtMs || 0)
            );
            return buildNewsUnavailableResponse(
                retryAt > now ? (retryAt - now) / 1000 : 60,
                quota.remaining > 0 ? "D1_EMPTY_RETRY_COOLDOWN" : "D1_DAILY_QUOTA_EXHAUSTED",
                {
                    cacheRow: newsCacheRow,
                    quota,
                    nextAttemptAtMs: retryAt
                }
            );
        }
    } catch (error) {
        console.error("Could not read or claim the shared D1 News cache:", error);
        const staleBackup = await findUsableEdgeNewsBackup(
            cache,
            [staleCacheKey, previousStaleCacheKey, olderStaleCacheKey, previousGenerationStaleCacheKey, olderGenerationStaleCacheKey, previousLegacyStaleCacheKey, legacyStaleCacheKey, oldestLegacyStaleCacheKey, oldestPreviousLegacyStaleCacheKey, oldestHistoricalStaleCacheKey],
            now
        );
        if (staleBackup) {
            const response = buildEdgeNewsFallback(staleBackup, "EDGE_STALE_D1_ERROR");
            return response;
        }
        if (!isPagesPreview) {
            return buildNewsUnavailableResponse(NEWS_REFRESH_INTERVAL_MS / 1000, "D1_READ_ERROR", {
                cacheRow: newsCacheRow,
                lastError: error?.message,
                nextAttemptAtMs: Date.now() + NEWS_REFRESH_INTERVAL_MS
            });
        }
        previewLocalFallback = true;
        CACHE_TTL = NEWS_REFRESH_INTERVAL_MS / 1000;
        console.warn("News Preview is switching to its isolated edge cache after a D1 error.");
    }

    /* =========================================================
       NEWS CATEGORIES
    ========================================================= */

    const categories = {
    world: {
        queries: ["world", "international", "government"]
    },

    technology: {
        queries: ["technology", "software", "artificial intelligence"]
    },

    business: {
        queries: ["business", "economy", "markets"]
    },

    science: {
        queries: ["science", "research", "space"]
    },

    sports: {
        queries: ["sports", "football", "basketball"]
    },

    crime: {
        queries: ["crime", "criminal justice", "police", "court"]
    },

    entertainment: {
        queries: ["entertainment", "movies", "music", "celebrity"]
    },

    culture: {
        queries: ["culture", "arts", "museum", "heritage"]
    },

    health: {
        queries: ["health", "medical", "medicine"]
    },

    environment: {
        queries: ["environment", "climate", "wildlife"]
    },

    food: {
        queries: ["food", "restaurant", "cooking"]
    },

    education: {
        queries: ["education", "school", "university"]
    }
};

    try {


        /* =====================================================
           FETCH NEWS
        ===================================================== */

        /*
         * Each shared refresh contacts both providers exactly once. Category
         * builders reuse the same combined promise, so they never fan out into
         * more upstream requests. A failure from either provider does not hide
         * valid stories returned by the other provider.
         */
        let sharedNewsArticlesPromise = null;
        let sharedNewsProviderError = null;
        const gdeltArticleDiagnostics = {
            sourceRecords: null,
            validRecords: null,
            normalizedArticles: 0,
            duplicateRecords: null,
            categoryMatches: Object.create(null)
        };

        async function fetchNews(category) {
            if (!sharedNewsArticlesPromise) {
                sharedNewsArticlesPromise = (async () => {
                    newsUpstreamRequestCounts.gdelt++;
                    newsUpstreamRequestCounts.checknews++;

                    const [gdeltResult, checkNewsResult] = await Promise.allSettled([
                        fetchGdeltDocArticles(),
                        fetchCheckNewsArticles()
                    ]);

                    let gdeltArticles = [];
                    let checkNewsArticles = [];

                    const gdeltDocError = gdeltResult.status === "rejected"
                        ? gdeltResult.reason
                        : null;
                    const gdeltDocArticles = gdeltResult.status === "fulfilled" && Array.isArray(gdeltResult.value)
                        ? gdeltResult.value
                        : [];

                    if (gdeltDocArticles.length) {
                        gdeltArticles = gdeltDocArticles.map(article => ({
                            ...article,
                            provider: "GDELT DOC 2.0"
                        }));
                        newsProviderDiagnostics.gdelt = {
                            available: true,
                            articleCount: gdeltArticles.length,
                            errorCode: null,
                            endpoint: "DOC_2_0"
                        };

                        const providerDiagnostics = gdeltDocArticles.diagnostics || {};
                        gdeltArticleDiagnostics.sourceRecords =
                            Number.isSafeInteger(providerDiagnostics.sourceRecords)
                                ? providerDiagnostics.sourceRecords
                                : null;
                        gdeltArticleDiagnostics.validRecords =
                            Number.isSafeInteger(providerDiagnostics.validRecords)
                                ? providerDiagnostics.validRecords
                                : null;
                        gdeltArticleDiagnostics.normalizedArticles = gdeltArticles.length;
                        gdeltArticleDiagnostics.duplicateRecords =
                            Number.isSafeInteger(providerDiagnostics.duplicateRecords)
                                ? providerDiagnostics.duplicateRecords
                                : null;
                    } else {
                        const docErrorCode = gdeltDocError
                            ? classifyNewsRefreshError(gdeltDocError?.message) || "UPSTREAM_REFRESH_ERROR"
                            : "GDELT_NO_RECENT_ARTICLES";
                        if (gdeltDocError) {
                            gdeltRetryAfterMs = Math.max(
                                0,
                                Number(gdeltDocError?.retryAfterMs || 0)
                            );
                            console.warn("GDELT DOC source unavailable (" + docErrorCode + "); trying the official Article List RSS fallback.");
                        }

                        try {
                            const galSourceArticles = await fetchGdeltGalArticles();
                            const englishGalArticles = galSourceArticles.filter(article =>
                                isLikelyEnglishHeadline(article.title)
                            );
                            gdeltArticles = englishGalArticles.map(article => ({
                                ...article,
                                provider: "GDELT GAL RSS"
                            }));
                            newsProviderDiagnostics.gdelt = {
                                available: gdeltArticles.length > 0,
                                articleCount: gdeltArticles.length,
                                errorCode: gdeltArticles.length ? null : "GDELT_NO_ENGLISH_RSS_HEADLINES",
                                endpoint: "ARTICLE_LIST_RSS",
                                fallbackFor: docErrorCode
                            };

                            const providerDiagnostics = galSourceArticles.diagnostics || {};
                            gdeltArticleDiagnostics.sourceRecords =
                                Number.isSafeInteger(providerDiagnostics.sourceRecords)
                                    ? providerDiagnostics.sourceRecords
                                    : null;
                            gdeltArticleDiagnostics.validRecords =
                                englishGalArticles.length;
                            gdeltArticleDiagnostics.normalizedArticles = gdeltArticles.length;
                            gdeltArticleDiagnostics.duplicateRecords =
                                Number.isSafeInteger(providerDiagnostics.duplicateRecords)
                                    ? providerDiagnostics.duplicateRecords
                                    : null;
                        } catch (galError) {
                            const errorCode =
                                classifyNewsRefreshError(galError?.message) ||
                                "GDELT_GAL_RSS_ERROR";
                            newsProviderDiagnostics.gdelt = {
                                available: false,
                                articleCount: 0,
                                errorCode,
                                endpoint: "ARTICLE_LIST_RSS",
                                fallbackFor: docErrorCode
                            };
                            gdeltRetryAfterMs = Math.max(
                                gdeltRetryAfterMs,
                                Number(galError?.retryAfterMs || 0)
                            );
                            console.warn("GDELT Article List RSS fallback unavailable (" + errorCode + ").");
                        }
                    }

                    if (checkNewsResult.status === "fulfilled") {
                        const sourceArticles = Array.isArray(checkNewsResult.value)
                            ? checkNewsResult.value
                            : [];
                        checkNewsArticles = sourceArticles.map(article => ({
                            ...article,
                            provider: "CheckNews API"
                        }));
                        newsProviderDiagnostics.checknews = {
                            available: true,
                            articleCount: checkNewsArticles.length,
                            errorCode: null
                        };
                    } else {
                        const errorCode =
                            classifyNewsRefreshError(checkNewsResult.reason?.message) ||
                            "UPSTREAM_REFRESH_ERROR";
                        newsProviderDiagnostics.checknews.errorCode = errorCode;
                        console.warn("CheckNews source unavailable for this News refresh (" + errorCode + ").");
                    }

                    if (!gdeltArticles.length && !checkNewsArticles.length) {
                        const gdeltErrorCode =
                            newsProviderDiagnostics.gdelt.errorCode || "NO_RECENT_ARTICLES";
                        const checkNewsErrorCode =
                            newsProviderDiagnostics.checknews.errorCode || "NO_RECENT_ARTICLES";
                        sharedNewsProviderError = new Error(
                            "GDELT source failed (" + gdeltErrorCode + "); " +
                            "CheckNews source failed (" + checkNewsErrorCode + ")."
                        );
                        if (Number.isFinite(gdeltResult.reason?.retryAfterMs)) {
                            sharedNewsProviderError.retryAfterMs = gdeltResult.reason.retryAfterMs;
                        }
                        throw sharedNewsProviderError;
                    }

                    // CheckNews is first so matching stories retain its grouped
                    // publisher attribution; distinct GDELT stories are added.
                    return removeDuplicateArticles([
                        ...checkNewsArticles,
                        ...gdeltArticles
                    ]);
                })();
            }

            const articles = await sharedNewsArticlesPromise;
            const categorizedArticles = articles.filter(
                article => getPrimaryNewsCategory(article) === category
            );
            gdeltArticleDiagnostics.categoryMatches[category] =
                categorizedArticles.filter(article => String(article.provider || "").startsWith("GDELT ")).length;

            return { articles: categorizedArticles };
        }


        /* =====================================================
           NORMALIZE TITLE
        ===================================================== */

        function normalizeTitle(
            title
        ) {

            return (title || "")
                .trim()
                .toLowerCase()
                .replace(
                    /[^\p{L}\p{N}\s]/gu,
                    " "
                )
                .replace(
                    /\b(reuters|ap|associated press|breaking|update|news)\b/g,
                    ""
                )
                .replace(
                    /\s+/g,
                    " "
                )
                .trim();

        }


        /* =====================================================
           TITLE SIMILARITY
        ===================================================== */

        function titleSimilarity(
            titleA,
            titleB
        ) {

            const wordsA =
                new Set(
                    normalizeTitle(
                        titleA
                    )
                        .split(" ")
                        .filter(
                            word =>
                                word.length >= 4
                        )
                );


            const wordsB =
                new Set(
                    normalizeTitle(
                        titleB
                    )
                        .split(" ")
                        .filter(
                            word =>
                                word.length >= 4
                        )
                );


            if (
                !wordsA.size ||
                !wordsB.size
            ) {

                return 0;

            }


            let commonWords =
                0;


            for (
                const word of wordsA
            ) {

                if (
                    wordsB.has(
                        word
                    )
                ) {

                    commonWords++;

                }

            }


            return (
                commonWords /
                Math.max(
                    wordsA.size,
                    wordsB.size
                )
            );

        }


        /* =====================================================
           REMOVE DUPLICATES
        ===================================================== */

        function removeDuplicateArticles(
            articles
        ) {

            const uniqueArticles =
                [];


            const seenUrls =
                new Set();


            const seenTitles =
                [];


            for (
                const article of articles
            ) {

                const articleUrl =
                    (
                        article.link ||
                        ""
                    )
                        .trim()
                        .toLowerCase();


                const articleTitle =
                    normalizeTitle(
                        article.title
                    );


                /*
                 * Duplicate URL.
                 */

                if (
                    articleUrl &&
                    seenUrls.has(
                        articleUrl
                    )
                ) {

                    continue;

                }


                /*
                 * Duplicate / very similar title.
                 */

                let duplicate =
                    false;


                for (
                    const existingTitle
                    of seenTitles
                ) {

                    if (
                        titleSimilarity(
                            articleTitle,
                            existingTitle
                        ) >= 0.65
                    ) {

                        duplicate =
                            true;

                        break;

                    }

                }


                if (duplicate) {

                    continue;

                }


                if (articleUrl) {

                    seenUrls.add(
                        articleUrl
                    );

                }


                if (articleTitle) {

                    seenTitles.push(
                        articleTitle
                    );

                }


                uniqueArticles.push(
                    article
                );

            }


            return uniqueArticles;

        }


        /* =====================================================
           SPECIAL CATEGORY RELEVANCE
        ===================================================== */

        function isRelevantSpecialCategory(
            article,
            category
        ) {

            const title =
                String(
                    article.title || ""
                )
                    .toLowerCase();


            const description =
                String(
                    article.description || ""
                )
                    .toLowerCase();


            const text =
                `${title} ${description} ${article?.topicText || ""}`;


            const rules = {

                gaming: [

                    "gaming",
                    "gamer",
                    "gamers",

                    "video game",
                    "video games",
                    "videogame",

                    "gameplay",

                    "playstation",
                    "xbox",
                    "nintendo",
                    "nintendo switch",

                    "steam",
                    "pc gaming",

                    "esports",

                    "ps5",
                    "ps4",
                    "xbox series",
                    "switch",

                    "console",
                    "consoles",

                    "game developer",
                    "game studio",
                    "game release",
                    "new game",

                    "rpg",

                    "fortnite",
                    "minecraft",
                    "roblox",
                    "gta"

                ],


                weird: [

                    "weird",
                    "strange",
                    "bizarre",
                    "unusual",
                    "odd",
                    "peculiar",

                    "mysterious",
                    "mystery",

                    "unexpected",
                    "unbelievable",
                    "unexplained",

                    "rare",

                    "strange event",
                    "unusual event",

                    "strange discovery",
                    "unusual discovery",

                    "rare discovery",
                    "unexpected discovery"

                ],


                awesome: [

                    "cute",
                    "adorable",

                    "heartwarming",
                    "heart-warming",
                    "wholesome",
                    "uplifting",
                    "inspiring",

                    "kindness",
                    "kind act",
                    "kindness story",
                    "acts of kindness",

                    "good deed",
                    "good deeds",

                    "help",
                    "helping",
                    "helped",
                    "helps",

                    "rescue",
                    "rescued",
                    "rescuing",

                    "saving",
                    "saved",
                    "saves",

                    "good news",
                    "feel good",
                    "feel-good",

                    "happy ending",
                    "happy story",

                    "positive story",
                    "positive news",

                    "human kindness",

                    "local hero",
                    "hero",
                    "heroes",

                    "volunteer",
                    "volunteers",
                    "volunteering",

                    "donation",
                    "donations",
                    "donated",

                    "charity",
                    "charities",

                    "reunited",
                    "reunion",

                    "adoption",
                    "adopted",
                    "shelter",

                    "cat",
                    "cats",
                    "kitten",
                    "kittens",

                    "dog",
                    "dogs",
                    "puppy",
                    "puppies",

                    "pet",
                    "pets",

                    "animal",
                    "animals",

                    "wildlife"

                ],


                underrated: [

                    "underrated",
                    "overlooked",

                    "little known",
                    "little-known",

                    "hidden gem",
                    "hidden gems",

                    "unknown",
                    "forgotten",

                    "under the radar",
                    "under-the-radar",

                    "off the radar",

                    "lesser known",
                    "lesser-known",

                    "unsung",
                    "unsung hero",

                    "obscure",

                    "rarely known",
                    "rarely visited",

                    "overlooked destination",
                    "overlooked place",
                    "overlooked artist",
                    "overlooked game",

                    "hidden destination",
                    "hidden place"

                ]

            };


            const keywords =
                rules[category] || [];


            return keywords.some(
                keyword =>
                    text.includes(
                        keyword
                    )
            );

        }


        function getPrimaryNewsCategory(
            article
        ) {

            const explicitCategory = String(article?.newsCategory || "").trim().toLowerCase();
            if (NEWS_DIAGNOSTIC_CATEGORIES.includes(explicitCategory)) {
                return explicitCategory;
            }

            const title = String(article?.title || "").toLowerCase();
            const description = String(article?.description || "").toLowerCase();
            const topicText = String(article?.topicText || "").toLowerCase();
            const text = title + " " + description + " " + topicText;

            const rules = {
                world: ["war","conflict","ceasefire","diplomacy","diplomatic","election","president","prime minister","foreign minister","parliament","government","sanctions","treaty","geopolit","protest","coup","military","border dispute","international","congress","senate","political","policy","campaign","candidate","ballot","voters","congressional race","congressional district","midterm","lawmaker","governor","minister","legislation","referendum"],
                technology: ["technology","tech","software","artificial intelligence","ai","cybersecurity","cyber attack","chip","chips","semiconductor","robot","robotics","smartphone","computer","internet","app","cloud computing","data center","quantum computing","biometric","digital platform","machine learning","programming","developer"],
                business: ["business","economy","economic","markets","market","stocks","shares","finance","financial","investment","investors","company","companies","merger","acquisition","trade","tariff","bank","banking","jobs","employment","inflation","interest rates","earnings","revenue","industry","corporate","manufacturing","fuel economy","tax"],
                science: ["science","scientist","scientists","research","researchers","study","discovery","discovered","experiment","astronomy","planet","galaxy","space mission","nasa","biology","genetics","physics","chemistry","species","ecosystem","laboratory","clinical trial","scientific"],
                sports: ["sports","sport","football","soccer","basketball","baseball","tennis","cricket","rugby","hockey","golf","boxing","formula 1","grand prix","fifa","uefa","nfl","nba","nhl","mlb","championship","tournament","league","playoffs","world cup","athlete","coach","transfer","match","season","games","game"],
                crime: ["crime","criminal","criminal investigation","police","police chief","sheriff","law enforcement","detective","homicide","murder","killing","shooting","shooter","robbery","burglary","theft","fraud","scam","bribery","corruption","arson","assault","kidnapping","abduction","suspect","suspects","arrest","arrested","charged","charges","indictment","indicted","prosecution","prosecutor","trial","convicted","conviction","sentenced","sentencing","jail","prison","inmate","victim","victims","forensic","evidence","warrant","firearm","firearms","gunfire","weapon","weapons","court","judge","detention","detained","misconduct"],
                culture: ["culture","cultural","arts","art","artist","artists","artwork","artworks","museum","museums","gallery","galleries","exhibition","exhibit","heritage","unesco","architecture","architect","architects","literature","literary","poetry","poem","theatre","theater","opera","ballet","dance","dancer","dancers","painting","paintings","sculpture","sculptures","ceramics","photography","photographer","design","public art","art history","cultural heritage","cultural institution","cultural institutions","cultural scene","live music scene","music scene","film history","film criticism","book festival","literary festival","manuscript","manuscripts","archive","archives","fashion","wardrobe","costume"],
                entertainment: ["entertainment","movie","movies","film","films","cinema","music","concert","singer","album","actor","actress","celebrity","director","hollywood","television","tv series","streaming","festival","box office","premiere","performance","artist","show"],
                health: ["health","healthcare","health care","medical","medicine","disease","illness","hospital","doctor","doctors","patient","patients","vaccine","vaccination","virus","infection","outbreak","treatment","therapy","diagnosis","mental health","public health","clinical","pregnant","pregnancy","medication","symptoms","ptsd","post-traumatic stress","trauma","weight loss","weight-loss","diet drinks","prenatal","adhd"],
                environment: ["environment","climate change","global warming","greenhouse gas","emissions","pollution","wildfire","drought","flood","storm surge","permafrost","conservation","biodiversity","renewable energy","clean energy","ecosystem","wetland","ocean warming","deforestation","wildlife","habitat","carbon","sustainability","endangered species","food waste"],
                food: ["food","restaurant","cooking","recipe","chef","cuisine","meal","dish","grocery","supermarket","food safety","food prices","ingredients","bakery","coffee","wine","beer","dining","kitchen","menu","appetite","flavor"],
                education: ["education","school","schools","university","universities","college","colleges","student","students","teacher","teachers","classroom","curriculum","literacy","scholarship","campus","academic","school district","higher education","learning","lesson","degree","faculty"]
            };

            let bestCategory = "";
            let bestScore = 0;
            let bestTitleScore = 0;

            for (const [category, terms] of Object.entries(rules)) {

                let titleScore = 0;
                let bodyScore = 0;

                for (const term of terms) {
                    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                    const pattern = new RegExp("(^|[^a-z0-9])" + escaped + "([^a-z0-9]|$)", "i");
                    if (pattern.test(title)) titleScore += 1;
                    if (pattern.test(text)) bodyScore += 1;
                }

                const score = (titleScore * 8) + (bodyScore * 2);

                if (score > bestScore || (score === bestScore && titleScore > bestTitleScore)) {
                    bestCategory = category;
                    bestScore = score;
                    bestTitleScore = titleScore;
                }
            }

            /*
             * Topic-specific headline overrides for common cross-category
             * category collisions in the GDELT headline feed.
             */
            if (
                title.includes("environmental") ||
                title.includes("river cleanup") ||
                title.includes("power plant emissions") ||
                title.includes("fossil fuel companies")
            ) {
                return "environment";
            }

            if (
                title.includes("hybrid aggression") ||
                title.includes("hybrid warfare") ||
                title.includes("cyberattacks")
            ) {
                return "world";
            }

            if (
                title.includes("vaccinated") &&
                (
                    title.includes("lion") ||
                    title.includes("tamarin") ||
                    title.includes("wildlife") ||
                    title.includes("animal")
                )
            ) {
                return "environment";
            }

            if (
                title.includes("testosterone") &&
                (
                    text.includes("menopause") ||
                    text.includes("symptoms") ||
                    text.includes("women")
                )
            ) {
                return "health";
            }

            if (
                title.includes("study") &&
                (
                    title.includes("diet drinks") ||
                    title.includes("weight loss")
                )
            ) {
                return "health";
            }

            /*
             * Clear health headlines must stay in Health even when
             * "lifestyle" or another lifestyle term appears in the title.
             */
            if (
                title.includes("fatigue") ||
                title.includes("heavy periods") ||
                title.includes("iron deficiency") ||
                title.includes("obesity") ||
                title.includes("medical") ||
                title.includes("medicine") ||
                title.includes("health") ||
                title.includes("healthcare") ||
                title.includes("disease") ||
                title.includes("illness") ||
                title.includes("patient") ||
                title.includes("patients") ||
                title.includes("vaccine") ||
                title.includes("vaccination") ||
                title.includes("hospital") ||
                title.includes("doctor") ||
                title.includes("doctors")
            ) {
                return "health";
            }

            /*
             * Clear crime headlines must stay in Crime when they describe
             * an actual criminal incident, case or investigation.
             */
            if (
                [
                    "criminal investigation",
                    "criminal charges",
                    "arrest",
                    "arrested",
                    "charged",
                    "charges",
                    "indictment",
                    "indicted",
                    "homicide",
                    "murder",
                    "shooting",
                    "shooter",
                    "robbery",
                    "burglary",
                    "theft",
                    "fraud",
                    "scam",
                    "bribery",
                    "corruption",
                    "arson",
                    "assault",
                    "kidnapping",
                    "abduction",
                    "suspect",
                    "prosecutor",
                    "prosecution",
                    "trial",
                    "convicted",
                    "conviction",
                    "sentenced",
                    "sentencing",
                    "jail",
                    "prison",
                    "inmate",
                    "law enforcement",
                    "sheriff",
                    "detective",
                    "forensic",
                    "gunfire",
                    "firearm",
                    "firearms",
                    "weapons",
                    "weapon",
                    "court appearance",
                    "arraignment",
                    "detention",
                    "detained",
                    "misconduct"
                ].some(
                    term => title.includes(term)
                )
            ) {
                return "crime";
            }

            if (
                (
                    title.includes("court") ||
                    title.includes("judge")
                ) &&
                [
                    "charged",
                    "charges",
                    "accused",
                    "defendant",
                    "trial",
                    "convicted",
                    "sentenced",
                    "detention",
                    "detained",
                    "arraignment",
                    "indictment"
                ].some(
                    term => title.includes(term)
                )
            ) {
                return "crime";
            }

            /*
             * Strong entertainment headline anchors. These take priority
             * over shared words such as "artist", "performance" or "design"
             * when the headline is clearly about film, music, television
             * or celebrity entertainment.
             */
            if (
                [
                    "movie",
                    "movies",
                    "film",
                    "films",
                    "cinema",
                    "actor",
                    "actress",
                    "celebrity",
                    "celebrities",
                    "hollywood",
                    "box office",
                    "premiere",
                    "red carpet",
                    "singer",
                    "album",
                    "concert",
                    "tour",
                    "television",
                    "tv series",
                    "streaming",
                    "sitcom",
                    "episode",
                    "episodes",
                    "director",
                    "star",
                    "stars",
                    "show business",
                    "showbiz",
                    "entertainment"
                ].some(
                    term =>
                        title.includes(term)
                )
            ) {
                return "entertainment";
            }

            /*
             * Culture headline anchors. Require an actual cultural,
             * artistic or heritage subject from the headline.
             */
            const cultureHeadlineTerms = [
                "culture","cultural","arts","art","artist","artists","artwork",
                "museum","gallery","exhibition","exhibit","heritage","unesco",
                "architecture","architect","literature","literary","poetry",
                "theatre","theater","opera","ballet","dance","dancer","painting",
                "sculpture","ceramics","photography","photographer","design",
                "public art","art history","cultural heritage","cultural institution",
                "cultural scene","live music scene","music scene","film history",
                "film criticism","book festival","literary festival","manuscript",
                "manuscripts","archive","archives","fashion","wardrobe","costume"
            ];

            const titlePadded =
                ` ${title.replace(/[^a-z0-9]+/g, " ")} `;

            const cultureHeadlineHas =
                cultureHeadlineTerms.some(
                    term =>
                        titlePadded.includes(
                            ` ${term} `
                        )
                );

            if (cultureHeadlineHas) {
                return "culture";
            }

            /*
             * Specific topic overrides for remaining live-feed collisions.
             */
            if (title.includes("mangrove")) {
                return "environment";
            }

            if (
                title.includes("isle royale") &&
                title.includes("wolf")
            ) {
                return "environment";
            }

            if (
                title.includes("pileup") ||
                title.includes("vehicle pileup")
            ) {
                return "world";
            }


            const titleHas = terms =>
                terms.some(
                    term =>
                        title.includes(term)
                );

            const textHas = terms =>
                terms.some(
                    term =>
                        text.includes(term)
                );

            /*
             * Hard headline anchors. These stop generic terms such as
             * "study", "food", or "director" from overriding the real topic.
             */
            if (
                titleHas([
                    "election",
                    "campaign",
                    "candidate",
                    "ballot",
                    "voters",
                    "congressional race",
                    "congressional district",
                    "midterm",
                    "referendum"
                ])
            ) {
                return "world";
            }

            if (
                titleHas([
                    "greenhouse gas",
                    "greenhouse gases",
                    "climate change",
                    "global warming",
                    "emissions",
                    "permafrost",
                    "wildfire",
                    "conservation",
                    "biodiversity",
                    "endangered species",
                    "wildlife",
                    "habitat",
                    "renewable energy"
                ])
            ) {
                return "environment";
            }

            if (
                titleHas([
                    "ptsd",
                    "post-traumatic stress",
                    "mental health",
                    "vaccination",
                    "vaccine",
                    "pregnancy",
                    "pregnant",
                    "adhd",
                    "weight loss",
                    "weight-loss",
                    "prenatal",
                    "medical",
                    "medicine",
                    "health",
                    "healthcare",
                    "disease",
                    "hospital"
                ])
            ) {
                return "health";
            }

            if (
                titleHas([
                    "artificial intelligence",
                    "cybersecurity",
                    "cyber attack",
                    "software",
                    "semiconductor",
                    "biometric",
                    "data center",
                    "robotics",
                    "smartphone"
                ])
            ) {
                return "technology";
            }

            /*
             * A political story that only scored as Business because words
             * such as economy/manufacturing appeared in the description.
             */
            if (
                bestCategory === "business" &&
                !titleHas([
                    "business","economy","economic","markets","market","stocks",
                    "shares","finance","financial","investment","investors",
                    "company","companies","merger","acquisition","trade","tariff",
                    "bank","banking","jobs","employment","inflation","interest rates",
                    "earnings","revenue","industry","corporate","manufacturing",
                    "fuel economy","tax"
                ]) &&
                textHas([
                    "president","prime minister","governor","senator","lawmaker",
                    "parliament","congress","political","campaign","candidate"
                ])
            ) {
                return "world";
            }

            /*
             * Food insecurity/aid/crisis is World news rather than a food story.
             */
            if (
                bestCategory === "food" &&
                (
                    text.includes("food insecurity") ||
                    text.includes("food security crisis") ||
                    text.includes("food crisis") ||
                    text.includes("food aid") ||
                    text.includes("food assistance")
                ) &&
                !titleHas([
                    "restaurant","cooking","recipe","chef","cuisine","meal","dish",
                    "grocery","supermarket","bakery","coffee","beer","dining"
                ])
            ) {
                return "world";
            }

            /*
             * Food waste articles about emissions/climate belong to Environment.
             */
            if (
                bestCategory === "food" &&
                text.includes("food waste") &&
                textHas([
                    "greenhouse gas",
                    "greenhouse gases",
                    "emissions",
                    "climate change",
                    "global warming",
                    "methane",
                    "carbon"
                ])
            ) {
                return "environment";
            }

            /*
             * Conservation/ecology and medical stories should not be pulled
             * into Science merely because the headline says "study".
             */
            if (
                bestCategory === "science" &&
                titleHas([
                    "endangered species",
                    "wildlife",
                    "habitat",
                    "conservation",
                    "biodiversity",
                    "ecosystem",
                    "permafrost",
                    "emissions",
                    "climate change"
                ])
            ) {
                return "environment";
            }

            if (
                bestCategory === "science" &&
                titleHas([
                    "ptsd",
                    "mental health",
                    "pregnancy",
                    "pregnant",
                    "adhd",
                    "vaccine",
                    "vaccination",
                    "weight loss",
                    "medical",
                    "medicine",
                    "health",
                    "disease",
                    "hospital",
                    "doctor",
                    "trauma"
                ])
            ) {
                return "health";
            }

            return bestScore >= 2 ? bestCategory : "";

        }


        function isRelevantNewsCategory(
            article,
            category
        ) {

            if (category === "crime") {
                return (
                    getPrimaryNewsCategory(article) === "crime" &&
                    isRelevantCrimeArticle(article)
                );
            }

            if (category === "culture") {
                return (
                    getPrimaryNewsCategory(article) === "culture" &&
                    isRelevantCultureArticle(article)
                );
            }

            return getPrimaryNewsCategory(article) === category;

        }


        function isRelevantCrimeArticle(
            article
        ) {

            const title =
                (
                    String(article?.title || "") + " " +
                    String(article?.topicText || "")
                ).toLowerCase();

            const description =
                String(
                    article?.description || ""
                ).toLowerCase();

            const topicText =
                String(
                    article?.topicText || ""
                ).toLowerCase();

            const text =
                `${title} ${description} ${topicText}`;

            const titleCrimeTerms = [
                "crime","criminal","criminal investigation","criminal charges","police",
                "sheriff","law enforcement","detective","homicide","murder","killing",
                "shooting","shooter","robbery","burglary","theft","fraud","scam",
                "bribery","corruption","arson","assault","kidnapping","abduction",
                "suspect","suspects","arrest","arrested","charged","charges","indictment",
                "indicted","prosecution","prosecutor","trial","convicted","conviction",
                "sentenced","sentencing","jail","prison","inmate","victim","victims",
                "forensic","firearm","firearms","gunfire","weapon","weapons","detention",
                "detained","misconduct"
            ];

            const proceduralTerms = [
                "charged","charges","accused","defendant","trial","convicted",
                "sentenced","detention","detained","arraignment","indictment","criminal"
            ];

            const administrativeFalsePositives = [
                /\bpolice chief (candidates?|search)\b/,
                /\bpolice (budget|funding|staffing|recruitment|reform)\b/,
                /\b(cops?|officers?) (budget|funding|staffing|recruitment)\b/,
                /\bpledges? \$[\d,.]+.*\b(cops?|police|officers?)\b/,
                /\bcommunity forums?\b/,
                /\bpension rules?\b/
            ];

            if (
                administrativeFalsePositives.some(
                    pattern => pattern.test(title)
                )
            ) {
                return false;
            }

            const titleCrimeHits =
                titleCrimeTerms.filter(
                    term => title.includes(term)
                ).length;

            const hasCourtContext =
                title.includes("court") ||
                title.includes("judge");

            const hasCrimeProcedure =
                proceduralTerms.some(
                    term => title.includes(term)
                );

            const bodyCrimeHits =
                titleCrimeTerms.filter(
                    term => text.includes(term)
                ).length;

            return (
                titleCrimeHits > 0 ||
                (
                    hasCourtContext &&
                    hasCrimeProcedure &&
                    bodyCrimeHits >= 2
                )
            );

        }


        function isRelevantCultureArticle(
            article
        ) {

            const title =
                (
                    String(article?.title || "") + " " +
                    String(article?.topicText || "")
                ).toLowerCase();

            const titleCultureTerms = [
                "culture","cultural","arts","art","artist","artists","artwork","artworks",
                "museum","museums","gallery","galleries","exhibition","exhibit","heritage",
                "unesco","architecture","architect","architects","literature","literary",
                "poetry","poem","theatre","theater","opera","ballet","dance","dancer","dancers",
                "painting","paintings","sculpture","sculptures","ceramics","photography",
                "photographer","design","public art","art history","cultural heritage",
                "cultural institution","cultural institutions","cultural scene","live music scene",
                "music scene","film history","film criticism","book festival","literary festival",
                "manuscript","manuscripts","archive","archives","fashion","wardrobe","costume"
            ];

            const titleContainsCultureTerm =
                term => {
                    const escaped =
                        term.replace(
                            /[.*+?^$()|[\]\\]/g,
                            "\\$&"
                        );

                    return new RegExp(
                        "(^|[^a-z0-9])" +
                        escaped +
                        "([^a-z0-9]|$)",
                        "i"
                    ).test(title);
                };

            const titleCultureHits =
                titleCultureTerms.filter(
                    titleContainsCultureTerm
                ).length;

            if (!titleCultureHits) {
                return false;
            }

            if (
                (
                    title.includes("climate") ||
                    title.includes("global heating") ||
                    title.includes("global warming") ||
                    title.includes("emissions") ||
                    title.includes("wildfire")
                ) &&
                (
                    title.includes("heritage") ||
                    title.includes("unesco")
                )
            ) {
                return false;
            }

            if (
                [
                    "student","students","school","schools","university",
                    "college","education","literacy","reading"
                ].some(titleContainsCultureTerm) &&
                ![
                    "literary","literature","poetry","arts","art","museum"
                ].some(titleContainsCultureTerm)
            ) {
                return false;
            }

            if (
                [
                    "movie","movies","film","films","cinema","actor","actress",
                    "celebrity","hollywood","tv series","television","streaming",
                    "sitcom","box office","premiere","episode","episodes"
                ].some(titleContainsCultureTerm) &&
                ![
                    "museum","exhibition","gallery","heritage","architecture",
                    "art history","cultural"
                ].some(titleContainsCultureTerm)
            ) {
                return false;
            }

            return true;

        }

        /* =====================================================
           FORMAT ARTICLES
        ===================================================== */

        function formatArticles(
            articles
        ) {

            return articles.map(
                article => ({

                    title:
                        article.title ||
                        "",

                    description:
                        article.description ||
                        "",

                    url:
                        article.link ||
                        "",

                    image:
                        String(
                            article.image_url ||
                            ""
                        ).replace(
                            /^http:\/\//i,
                            "https://"
                        ),

                    publishedAt:
                        article.pubDate ||
                        "",

                    dateLabel:
                        article.dateLabel || "Seen by GDELT",

                    storyUrl:
                        article.storyUrl || "",

                    provider:
                        article.provider || (article.storyUrl ? "CheckNews API" : "GDELT DOC 2.0"),

                    source:
                        article.source_name ||
                        "",

                    sourceCountry:
                        article.source_country || "",

                    sourceLanguage:
                        article.source_language || article.language || "",

                    coverageSources:
                        Number.isFinite(Number(article.coverage_source_count))
                            ? Math.max(1, Math.min(100, Math.floor(Number(article.coverage_source_count))))
                            : 1

                })
            );

        }


        /* =====================================================
           NEWS QUALITY + FRESHNESS
        ===================================================== */

        // Only stories from the last 72 hours are eligible for any category.
        const NEWS_MAX_AGE_MS =
            72 * 60 * 60 * 1000;

        function articleAgeMs(article) {
            const rawPublishedAt =
                article?.publishedAt ||
                article?.pubDate ||
                article?.date ||
                "";

            const publishedAt = Date.parse(
                String(rawPublishedAt).trim()
            );

            if (!Number.isFinite(publishedAt)) return null;

            const age = Date.now() - publishedAt;
            if (age < -(6 * 60 * 60 * 1000)) return null;

            return Math.max(0, age);
        }

        function newsQualityScore(article, category) {
            const title = String(article.title || "").trim();
            const description = String(article.description || "").trim();
            const text = (title + " " + description).toLowerCase();
            let score = 50;

            const age = articleAgeMs(article);
            if (age !== null && age > 0) {
                const hours = age / 3600000;
                if (hours <= 6) score += 28;
                else if (hours <= 24) score += 22;
                else if (hours <= 48) score += 12;
                else if (hours <= 96) score += 3;
                else score -= 30;
            }

            const coverageSources = Number(article?.coverageSources || article?.coverage_source_count || 1);
            if (Number.isFinite(coverageSources) && coverageSources > 1) {
                score += Math.min(10, (coverageSources - 1) * 2);
            }

            const timelyTerms = [
                "today", "tonight", "latest", "new", "announces",
                "announced", "launches", "launched", "reports",
                "reported", "confirms", "confirmed", "reveals",
                "revealed", "after", "amid", "following", "breaking"
            ];
            score += timelyTerms.reduce((total, term) =>
                total + (text.includes(term) ? 2 : 0), 0);

            const titleWords = title.split(/\s+/).filter(Boolean);
            if (titleWords.length >= 6 && titleWords.length <= 22) score += 8;
            if (titleWords.length < 4) score -= 12;

            const lowValuePatterns = [
                /\bpress release\b/, /\bpress releases\b/, /\bpr newswire\b/,
                /\bgrant (awarded|received|funding)\b/, /\bawarded .*grant\b/,
                /\breceives? \$[\d,.]+[km]?\b/, /\bpartners? with\b/,
                /\bpartnership\b/, /\bstrategic review\b/, /\bappointed interim\b/,
                /\bchief business officer\b/, /\bproven track record\b/,
                /\blong-standing staff\b/, /\bhighlights .* track record\b/,
                /\bwhat sets .* apart\b/, /\bworth a pilot\b/,
                /\bseek(s|ing) .* ideas\b/, /\bdrives? tourist spending\b/,
                /\bmichelin guide recommendations\b/, /\bphoto gallery\b/,
                /\bscoreboard\b/, /\bhigh school .* (wins|upsets|defeats)\b/,
                /\bunder 21 world championship\b/, /\bcar auction\b/,
                /\bat no reserve\b/, /\bdeferred share units\b/,
                /\bstatic gradient survey\b/,
                /\b(equity action reminder|securities class action|investor alert)\b/,
                /\b(names? .* to lead|appointed .* as .* chief|joins? .* as .* director)\b/
            ];
            if (lowValuePatterns.some(pattern => pattern.test(text))) score -= 45;

            const promotionalPatterns = [
                /\b(unmissable|must-see|dream|best in|leading .* center|families weigh)\b/,
                /\b(book now|shop now|learn more)\b/, /\btop \d+\b/,
                /\bhow to .* (save|choose|buy)\b/
            ];
            if (promotionalPatterns.some(pattern => pattern.test(text))) score -= 25;

            const eventTerms = [
                "war", "attack", "crash", "fire", "wildfire", "earthquake",
                "storm", "flood", "election", "government", "president",
                "minister", "sanctions", "tariff", "agreement", "deal",
                "investigation", "court", "law", "ai", "artificial intelligence",
                "space", "nasa", "discovery", "researchers", "scientists",
                "championship", "final", "tournament", "airline", "airport"
            ];
            score += eventTerms.reduce((total, term) =>
                total + (text.includes(term) ? 2 : 0), 0);

            const categoryTerms = {
                world: ["war", "conflict", "election", "diplomacy", "sanctions", "ceasefire", "president", "prime minister", "government", "protest"],
                technology: ["ai", "artificial intelligence", "chip", "robot", "cybersecurity", "software", "smartphone", "space", "data center"],
                business: ["markets", "stocks", "economy", "tariff", "trade", "merger", "acquisition", "investment", "jobs", "interest rates"],
                science: ["discovery", "research", "scientists", "space", "nasa", "planet", "astronomy", "climate", "study"],
                sports: ["final", "championship", "tournament", "record", "transfer", "league", "grand prix", "playoffs"],
                crime: ["crime", "criminal", "police", "sheriff", "law enforcement", "homicide", "murder", "shooting", "robbery", "burglary", "theft", "fraud", "scam", "arson", "assault", "kidnapping", "arrest", "arrested", "charged", "indictment", "prosecution", "prosecutor", "trial", "convicted", "sentenced", "jail", "prison", "victim", "forensic", "gunfire", "weapon", "weapons", "court", "detention", "misconduct"],
                entertainment: ["film", "movie", "music", "concert", "actor", "actress", "album", "festival", "award"],
                culture: ["culture", "cultural", "arts", "art", "artist", "artwork", "museum", "gallery", "exhibition", "exhibit", "heritage", "unesco", "architecture", "architect", "literature", "literary", "poetry", "theatre", "theater", "opera", "ballet", "dance", "painting", "sculpture", "ceramics", "photography", "design", "public art", "art history", "cultural heritage", "cultural institution", "cultural scene", "live music scene", "music scene", "manuscript", "archive", "fashion", "wardrobe", "costume"],
                health: ["disease", "treatment", "drug", "hospital", "doctors", "study", "outbreak", "vaccine"],
                environment: ["climate", "wildfire", "flood", "storm", "pollution", "emissions", "conservation", "renewable"]
            };
            score += (categoryTerms[category] || []).reduce((total, term) =>
                total + (text.includes(term) ? 3 : 0), 0);
            return score;
        }

        function rankNewsArticles(articles, category) {
            return articles
                .filter(article => {
                    const age = articleAgeMs(article);
                    return age !== null && age <= NEWS_MAX_AGE_MS;
                })
                .map((article, index) => ({
                    article,
                    index,
                    score: newsQualityScore(article, category)
                }))
                .sort((a, b) => {
                    if (b.score !== a.score) return b.score - a.score;
                    const dateA = Date.parse(a.article.publishedAt || a.article.pubDate || "") || 0;
                    const dateB = Date.parse(b.article.publishedAt || b.article.pubDate || "") || 0;
                    if (dateB !== dateA) return dateB - dateA;
                    return a.index - b.index;
                })
                .map(item => item.article);
        }

        /* =====================================================
           LOAD CATEGORY FROM OPEN NEWSWIRE
        ===================================================== */

        async function loadCategory(
            category,
            settings
        ) {

            const queries =
                Array.isArray(settings.queries)
                    ? settings.queries
                    : [];

            /*
             * All category data comes from one shared request to each provider.
             * A single local pass is enough; subsequent calls share the
             * cached article promise rather than sending new API requests.
             */
            const queryLimit =
                Math.min(
                    1,
                    queries.length
                );

            let collectedArticles = [];

            for (
                const query
                of queries.slice(
                    0,
                    queryLimit
                )
            ) {

                const result =
                    await fetchNews(
                        category,
                        {
                            category:
                                settings.category,

                            q:
                                query,

                            queries:
                                [query]
                        }
                    );

                if (
                    Array.isArray(
                        result.articles
                    )
                ) {
                    collectedArticles.push(
                        ...result.articles
                    );
                }

                let qualifyingArticles =
                    removeDuplicateArticles(
                        collectedArticles
                    );

                qualifyingArticles =
                    qualifyingArticles.filter(
                        article =>
                            isRelevantNewsCategory(
                                article,
                                category
                            )
                    );

                if (
                    [
                        "gaming",
                        "weird",
                        "awesome",
                        "underrated"
                    ].includes(
                        category
                    )
                ) {

                    qualifyingArticles =
                        qualifyingArticles.filter(
                            article =>
                                isRelevantSpecialCategory(
                                    article,
                                    category
                                )
                        );

                }

                qualifyingArticles =
                    rankNewsArticles(
                        qualifyingArticles,
                        category
                    );

                if (
                    qualifyingArticles.length >= 20
                ) {

                    collectedArticles =
                        qualifyingArticles;

                    break;

                }

            }

            let articles =
                removeDuplicateArticles(
                    collectedArticles
                );

            articles =
                articles.filter(
                    article =>
                        isRelevantNewsCategory(
                            article,
                            category
                        )
                );

            if (
                [
                    "gaming",
                    "weird",
                    "awesome",
                    "underrated"
                ].includes(
                    category
                )
            ) {

                articles =
                    articles.filter(
                        article =>
                            isRelevantSpecialCategory(
                                article,
                                category
                            )
                    );

            }

            articles =
                rankNewsArticles(
                    articles,
                    category
                );

            return formatArticles(
                articles.slice(0, 20)
            );

        }


        /* =====================================================
           REMOVE DUPLICATES FROM FORMATTED ARTICLES
        ===================================================== */

        function removeDuplicateFormattedArticles(
            articles
        ) {

            const uniqueArticles =
                [];


            const seenUrls =
                new Set();


            const seenTitles =
                [];


            for (
                const article
                of articles
            ) {

                const articleUrl =
                    String(
                        article.url || ""
                    )
                        .trim()
                        .toLowerCase();


                const articleTitle =
                    normalizeTitle(
                        article.title
                    );


                /*
                 * Duplicate URL.
                 */

                if (
                    articleUrl &&
                    seenUrls.has(
                        articleUrl
                    )
                ) {

                    continue;

                }


                /*
                 * Duplicate / very similar title.
                 */

                let duplicate =
                    false;


                for (
                    const existingTitle
                    of seenTitles
                ) {

                    if (
                        titleSimilarity(
                            articleTitle,
                            existingTitle
                        ) >= 0.65
                    ) {

                        duplicate =
                            true;

                        break;

                    }

                }


                if (duplicate) {

                    continue;

                }


                if (articleUrl) {

                    seenUrls.add(
                        articleUrl
                    );

                }


                if (articleTitle) {

                    seenTitles.push(
                        articleTitle
                    );

                }


                uniqueArticles.push(
                    article
                );

            }


            return uniqueArticles;

        }


        /*
         * News intentionally has no D1 article persistence.
         *
         * The edge cache is the persistence layer for this feed.
         * This avoids per-category D1 reads, writes and cleanup work.
         *
         * The existing news_articles table is left untouched so it
         * can be retained for historical data or future migration.
         */

        /* =====================================================
           LOAD ALL CATEGORIES
        ===================================================== */

        const categoryEntries = Object.entries(categories);
        const CATEGORY_REFRESH_CONCURRENCY = 3;

        async function loadAllNewsCategories() {
            const results = [];

            for (
                let offset = 0;
                offset < categoryEntries.length;
                offset += CATEGORY_REFRESH_CONCURRENCY
            ) {
                const batch = categoryEntries.slice(
                    offset,
                    offset + CATEGORY_REFRESH_CONCURRENCY
                );

                const batchResults = await Promise.all(
                    batch.map(async ([category, settings]) => {
                        try {
                            const articles = await loadCategory(category, settings);
                            return [category, articles];
                        } catch (error) {
                            // All categories share one request to each provider.
                            // Do not disguise both provider failures as empty categories.
                            if (sharedNewsProviderError) {
                                throw sharedNewsProviderError;
                            }

                            console.error("News category error:", category, error);
                            return [category, []];
                        }
                    })
                );

                results.push(...batchResults);
            }

            const output = Object.fromEntries(results);
            Object.keys(categories).forEach(category => {
                output[category] = Array.isArray(output[category]) ? output[category] : [];
            });
            return output;
        }

        const countClassifiedArticles = output => Object.keys(categories).reduce(
            (total, category) => total + output[category].length,
            0
        );

        let output = await loadAllNewsCategories();
        const totalClassifiedArticles = countClassifiedArticles(output);

        if (!totalClassifiedArticles) {
            const categorizedArticles = Object.values(gdeltArticleDiagnostics.categoryMatches)
                .reduce((total, count) => total + Number(count || 0), 0);
            const categoryMatches = Object.fromEntries(
                NEWS_DIAGNOSTIC_CATEGORIES.map(category => [
                    category,
                    Number(gdeltArticleDiagnostics.categoryMatches[category] || 0)
                ])
            );
            const safePipelineCounts = {
                sourceRecords: gdeltArticleDiagnostics.sourceRecords,
                validRecords: gdeltArticleDiagnostics.validRecords,
                normalizedArticles: gdeltArticleDiagnostics.normalizedArticles,
                duplicateRecords: gdeltArticleDiagnostics.duplicateRecords,
                categorizedArticles,
                categoryMatches,
                finalArticles: totalClassifiedArticles
            };
            const safeProviderStatus = {
                gdelt: newsProviderDiagnostics.gdelt,
                checknews: newsProviderDiagnostics.checknews
            };

            throw new Error(
                "GDELT and CheckNews returned no recent articles that could be classified into Worth It News categories. " +
                "NEWS_PROVIDER_STATUS=" + JSON.stringify(safeProviderStatus) + " " +
                "GDELT_ARTICLE_PIPELINE=" + JSON.stringify(safePipelineCounts)
            );
        }


        /* =====================================================
           RESPONSE
        ===================================================== */

        const generatedAt =
            new Date().toISOString();

        const newsPayload = {
            ...output,
            __meta: {
                generatedAt,
                provider: "GDELT Project + CheckNews API",
                providers: {
                    gdelt: {
                        name: "GDELT Project",
                        ...newsProviderDiagnostics.gdelt
                    },
                    checknews: {
                        name: "CheckNews API",
                        ...newsProviderDiagnostics.checknews
                    }
                },
                ...(newsProviderDiagnostics.checknews.available ? { checkNewsLanguage: "en-v2" } : {}),
                refreshesPerDay: 25,
                refreshIntervalSeconds: NEWS_REFRESH_INTERVAL_MS / 1000,
                cacheTtlSeconds: CACHE_TTL
            }
        };

        const response = Response.json(newsPayload, {
            headers: {
                "Cache-Control": `public, max-age=60, s-maxage=${CACHE_TTL}`,
                "X-News-Cache": previewLocalFallback || !newsDb ? "PREVIEW_LOCAL_ONLY" : "D1_REFRESHED",
                "X-News-Provider": "GDELT Project + CheckNews API",
                "X-News-Generated-At": generatedAt,
                "X-News-Refresh-Interval-Seconds": String(NEWS_REFRESH_INTERVAL_MS / 1000)
            }
        });

        // Persist the successful feed centrally before serving it. If the D1
        // write fails, keep the valid response and release the lock safely.
        if (newsDb && newsRefreshLockToken) {
            try {
                await saveGlobalNewsFeed(
                    newsDb,
                    newsRefreshLockToken,
                    newsPayload,
                    Date.now(),
                    sharedNewsCacheKey,
                    gdeltRetryAfterMs
                );
                newsRefreshLockToken = null;
            } catch (error) {
                console.error("Could not persist the successful global News feed:", error);
                await releaseGlobalNewsRefresh(newsDb, newsRefreshLockToken, error?.message, sharedNewsCacheKey);
                newsRefreshLockToken = null;
            }
        } else {
            // Preview-only fallback: the successful payload is retained by the
            // hostname-specific Cloudflare cache below, never in production.
            newsRefreshLockToken = null;
        }

        /* =====================================================
           CLOUDFLARE POP-LOCAL CACHE
        ===================================================== */

        putLocalNewsCache(context, cache, cacheKey, response);
        if (isPagesPreview) {
            const clearCooldown = cache.delete(refreshCooldownKey).catch(error => {
                console.warn("Could not clear the Preview News cooldown:", error);
            });
            if (typeof context?.waitUntil === "function") context.waitUntil(clearCooldown);
            else void clearCooldown;
        }

        /*
         * Retain the latest successful non-empty result as a 96-hour
         * fallback. Never replace it with an empty or failed upstream result.
         */
        const staleCopy =
            response.clone();

        staleCopy.headers.set(
            "Cache-Control",
            `public, max-age=300, s-maxage=${STALE_CACHE_TTL}`
        );

        staleCopy.headers.set(
            "X-News-Cache",
            "STALE_BACKUP"
        );

        context.waitUntil(
            cache.put(
                staleCacheKey,
                staleCopy
            )
        );


        return response;


    } catch (error) {

        console.error("News API refresh error:", error);

        if (newsRefreshLockToken && newsDb) {
            await releaseGlobalNewsRefresh(
                newsDb,
                newsRefreshLockToken,
                error?.message || "News refresh failed",
                sharedNewsCacheKey,
                error?.retryAfterMs
            );
            newsRefreshLockToken = null;
            newsCacheRow = await ensureGlobalNewsCache(newsDb, sharedNewsCacheKey)
                .catch(readError => {
                    console.warn("Could not reload News diagnostics after a failed refresh:", readError);
                    return newsCacheRow;
                });
        }

        // Even when we can serve the last successful Preview backup, prevent
        // another request to GDELT from the same edge location during cooldown.
        if (isPagesPreview) {
            await cachePreviewNewsCooldown(cache, refreshCooldownKey, error);
        }

        // Prefer the globally shared feed first. This path also handles HTTP
        // 429: the D1 next-refresh timestamp is already advanced, so no other
        // Cloudflare location can hammer GDELT during the cooldown.
        const refreshDiagnosticNow = Date.now();
        const refreshQuota = newsDb
            ? await getGlobalNewsRefreshQuota(newsDb, refreshDiagnosticNow, sharedNewsCacheKey).catch(() => null)
            : null;

        if (isGlobalNewsPayloadUsable(newsCacheRow, refreshDiagnosticNow)) {
            const sharedPayload = parseGlobalNewsPayload(newsCacheRow);
            const response = buildSharedNewsResponse(
                sharedPayload,
                "D1_STALE_AFTER_ERROR",
                {
                    cacheRow: newsCacheRow,
                    quota: refreshQuota,
                    lastError: error?.message,
                    nextAttemptAtMs: Number(newsCacheRow?.next_refresh_at_ms || 0)
                }
            );
            putLocalNewsCache(context, cache, cacheKey, response);
            return response;
        }

        const staleBackup = await findUsableEdgeNewsBackup(
            cache,
            [staleCacheKey, previousStaleCacheKey, olderStaleCacheKey, previousGenerationStaleCacheKey, olderGenerationStaleCacheKey, previousLegacyStaleCacheKey, legacyStaleCacheKey, oldestLegacyStaleCacheKey, oldestPreviousLegacyStaleCacheKey, oldestHistoricalStaleCacheKey],
            Date.now()
        );
        if (staleBackup) {
            const response = buildEdgeNewsFallback(staleBackup, "EDGE_STALE_AFTER_ERROR");
            return response;
        }

        const diagnosticNow = Date.now();
        const quota = refreshQuota || (newsDb
            ? await getGlobalNewsRefreshQuota(newsDb, diagnosticNow, sharedNewsCacheKey).catch(() => null)
            : null);
        const retrySeconds = Math.max(
            60,
            quota?.remaining > 0 ? NEWS_FAILED_RETRY_INTERVAL_MS / 1000 : NEWS_REFRESH_INTERVAL_MS / 1000,
            quota?.nextAvailableAtMs > diagnosticNow
                ? (quota.nextAvailableAtMs - diagnosticNow) / 1000
                : 0
        );
        const nextAttemptAtMs = quota?.remaining <= 0 && quota?.nextAvailableAtMs
            ? quota.nextAvailableAtMs
            : diagnosticNow + retrySeconds * 1000;
        return buildNewsUnavailableResponse(
            retrySeconds,
            quota && quota.remaining <= 0 ? "D1_DAILY_QUOTA_EXHAUSTED" : "UPSTREAM_REFRESH_FAILED",
            {
                cacheRow: newsCacheRow,
                quota,
                lastError: error?.message,
                nextAttemptAtMs
            }
        );

    } finally {
        if (newsRefreshLockToken && newsDb) {
            await releaseGlobalNewsRefresh(newsDb, newsRefreshLockToken, "News refresh ended before completing.", sharedNewsCacheKey);
        }
        if (newsUpstreamRequestCounts.gdelt > 0) {
            recordAdminApiUsage(context, {
                apiKey: "news",
                provider: "GDELT DOC 2.0",
                requests: newsUpstreamRequestCounts.gdelt
            });
        }
        if (newsUpstreamRequestCounts.checknews > 0) {
            recordAdminApiUsage(context, {
                apiKey: "news",
                provider: "CheckNews API",
                requests: newsUpstreamRequestCounts.checknews
            });
        }
    }

}
