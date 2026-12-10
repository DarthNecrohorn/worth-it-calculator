import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const newsUi = readFileSync(new URL("../news-ui.js", import.meta.url), "utf8");
const newsApi = readFileSync(new URL("../functions/api/news.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const themeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");

const NOW = Date.parse("2026-12-07T12:00:00.000Z");

function getClientFreshnessHelpers() {
    const start = newsUi.indexOf("const NEWS_MIN_REFRESH_INTERVAL_MS");
    const end = newsUi.indexOf("const NEWS_FEED_CACHE_PREFIX", start);
    assert.ok(start >= 0 && end > start, "client freshness helpers exist");
    return vm.runInNewContext(
        newsUi.slice(start, end) +
        "; ({ isRecentNewsArticle, filterRecentNewsArticles, filterRecentNewsData, NEWS_MAX_AGE_MS });",
        { Date }
    );
}

function getApiArticleAgeHelper() {
    const start = newsApi.indexOf("function articleAgeMs(article)");
    const end = newsApi.indexOf("function newsQualityScore", start);
    assert.ok(start >= 0 && end > start, "server article-date helper exists");
    return vm.runInNewContext(
        newsApi.slice(start, end) + "; articleAgeMs;",
        {
            Date: class FixedDate extends Date {
                static now() { return NOW; }
            }
        }
    );
}

test("News accepts only dated stories within the 96-hour freshness window", () => {
    const { isRecentNewsArticle, filterRecentNewsArticles, NEWS_MAX_AGE_MS } =
        getClientFreshnessHelpers();

    assert.equal(NEWS_MAX_AGE_MS, 96 * 60 * 60 * 1000);
    assert.equal(isRecentNewsArticle({
        title: "Recent story",
        publishedAt: "2026-12-06T10:00:00.000Z"
    }, NOW), true);
    assert.equal(isRecentNewsArticle({
        title: "Old October story",
        publishedAt: "2026-10-12T11:00:00.000Z"
    }, NOW), false);
    assert.equal(isRecentNewsArticle({
        title: "Missing date"
    }, NOW), false);
    assert.equal(isRecentNewsArticle({
        title: "Invalid date",
        publishedAt: "not-a-date"
    }, NOW), false);
    assert.equal(isRecentNewsArticle({
        title: "Far future timestamp",
        publishedAt: "2026-12-08T12:01:00.000Z"
    }, NOW), false);
    assert.equal(isRecentNewsArticle({
        title: "Small publisher clock skew",
        publishedAt: "2026-12-07T14:00:00.000Z"
    }, NOW), true);

    const retained = Array.from(filterRecentNewsArticles([
        { title: "Recent", publishedAt: "2026-12-07T08:00:00.000Z" },
        { title: "October", publishedAt: "2026-10-12T11:00:00.000Z" },
        { title: "Undated" }
    ], NOW)).map(article => article.title);

    assert.deepEqual(retained, ["Recent"]);
});

test("the saved News snapshot is sanitized before it can be rendered", () => {
    const { filterRecentNewsData } = getClientFreshnessHelpers();
    const cleaned = filterRecentNewsData({
        world: [
            { title: "New world story", publishedAt: "2026-12-07T08:00:00.000Z" },
            { title: "Stale world story", publishedAt: "2026-10-12T11:00:00.000Z" }
        ],
        technology: [
            { title: "Undated cached story" }
        ],
        __meta: {
            generatedAt: "2026-12-07T11:00:00.000Z"
        }
    }, NOW);

    assert.deepEqual(
        Array.from(cleaned.world).map(article => article.title),
        ["New world story"]
    );
    assert.equal(cleaned.technology.length, 0);
    assert.equal(cleaned.__meta.generatedAt, "2026-12-07T11:00:00.000Z");

    const readStart = newsUi.indexOf("function readNewsFeedSnapshot(");
    const readEnd = newsUi.indexOf("function writeNewsFeedSnapshot(", readStart);
    const readBody = newsUi.slice(readStart, readEnd);

    assert.match(readBody, /parsed\.data = filterRecentNewsData\(parsed\.data\)/);
    assert.match(readBody, /if \(!hasRecentStories\)/);
    assert.match(readBody, /localStorage\.removeItem\(/);
    assert.match(newsUi, /worth-it-news-feed-v6:/);
});

test("both fresh and previously cached stories are freshness-filtered before rolling merge", () => {
    const mergeStart = newsUi.indexOf("function mergeRollingNewsCategory(");
    const mergeEnd = newsUi.indexOf("function mergeRollingNewsData(", mergeStart);
    assert.ok(mergeStart >= 0 && mergeEnd > mergeStart);
    const mergeBody = newsUi.slice(mergeStart, mergeEnd);

    assert.match(mergeBody, /filterRecentNewsArticles\(freshArticles\)/);
    assert.match(mergeBody, /filterRecentNewsArticles\(previousArticles\)/);
    assert.match(newsUi, /newsData =\s*mergeRollingNewsData\(\s*snapshot\?\.data \|\| \{\},\s*data\s*\)/);
    assert.match(newsUi, /data:\s*filterRecentNewsData\(newsData\)/);
});

test("the production News API rejects missing dates rather than treating them as new", () => {
    const articleAgeMs = getApiArticleAgeHelper();

    assert.equal(articleAgeMs({
        publishedAt: "2026-12-06T12:00:00.000Z"
    }), 24 * 60 * 60 * 1000);
    assert.equal(articleAgeMs({
        publishedAt: "2026-10-12T11:00:00.000Z"
    }) > 96 * 60 * 60 * 1000, true);
    assert.equal(articleAgeMs({ publishedAt: "" }), null);
    assert.equal(articleAgeMs({ publishedAt: "invalid-date" }), null);

    const rankStart = newsApi.indexOf("function rankNewsArticles");
    const rankEnd = newsApi.indexOf("/* =========================================================", rankStart);
    const rankBody = newsApi.slice(rankStart, rankEnd < 0 ? undefined : rankEnd);
    assert.match(rankBody, /return age !== null && age <= NEWS_MAX_AGE_MS/);
});

test("the News provider uses one global 25-per-day GDELT feed and keeps a 96-hour fallback", () => {
    assert.match(newsApi, /let CACHE_TTL = previewLocalFallback\s*\?\s*NEWS_REFRESH_INTERVAL_MS \/ 1000\s*:\s*5 \* 60/);
    assert.match(newsApi, /NEWS_REFRESH_INTERVAL_MS/);
    assert.match(newsApi, /refreshesPerDay: 25/);
    assert.match(newsApi, /claimGlobalNewsRefresh\(newsDb, now, sharedNewsCacheKey\)/);
    assert.match(newsApi, /const STALE_CACHE_TTL = 96 \* 60 \* 60/);
    assert.match(newsApi, /news-cache=v28/);
    assert.match(newsApi, /news-cache-stale=v28/);
    assert.match(newsApi, /s-maxage=\$\{CACHE_TTL\}/);
    assert.match(newsApi, /provider: "GDELT DOC 2\.0"/);
    assert.match(newsApi, /findUsableEdgeNewsBackup\(/);
    assert.match(newsApi, /isNewsFeedPayloadUsable\(payload, now\)/);
    assert.match(newsApi, /D1_EMPTY_RETRY_COOLDOWN/);
    assert.match(newsApi, /getGlobalNewsRefreshQuota\(/);
    assert.match(html, /active news provider/);
    assert.match(newsUi, /"GDELT DOC 2\.0":[\s\S]*?label: "The GDELT Project"/);
    assert.match(newsUi, /"CheckNews API":[\s\S]*?label: "CheckNews"/);
    assert.match(html, /third-party article text and images are not republished/);
});

test("the hamburger trigger is 10px further left in compact and scaled desktop layouts", () => {
    const compactStart = themeCss.indexOf("The compact header has two predictable left-side rows");
    assert.ok(compactStart >= 0, "compact responsive header rule exists");
    const compact = themeCss.slice(compactStart);

    assert.match(compact, /\.nav-inner > \.menu-btn\s*\{[\s\S]*?left: 6px !important/);
    assert.match(compact, /html\[data-ui-scale="large"\] \.nav-inner > \.menu-btn,[\s\S]*?left: 6px !important/);
    assert.match(html, /nav-menu-stable-trigger=20261207b/);
});
