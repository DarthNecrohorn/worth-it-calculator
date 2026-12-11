import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const newsUi = readFileSync(new URL("../news-ui.js", import.meta.url), "utf8");
const newsApi = readFileSync(new URL("../functions/api/news.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const style = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const themeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");

const NOW = Date.parse("2026-12-07T12:00:00.000Z");

function getClientFreshnessHelpers() {
    const start = newsUi.indexOf("const NEWS_MIN_REFRESH_INTERVAL_MS");
    const end = newsUi.indexOf("const NEWS_FEED_CACHE_PREFIX", start);
    assert.ok(start >= 0 && end > start, "client freshness helpers exist");
    const duplicateStart = newsUi.indexOf("function canonicalNewsUrl(");
    const duplicateEnd = newsUi.indexOf("/* =========================================================", duplicateStart);
    assert.ok(duplicateStart >= 0 && duplicateEnd > duplicateStart, "duplicate-removal helper exists");
    return vm.runInNewContext(
        newsUi.slice(start, end) +
        newsUi.slice(duplicateStart, duplicateEnd) +
        "; ({ isRecentNewsArticle, filterRecentNewsArticles, filterRecentNewsData, NEWS_MAX_AGE_MS, NEWS_MAX_CATEGORY_ARTICLES });",
        { Date, URL }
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

test("News accepts only dated stories within the 72-hour freshness window", () => {
    const { isRecentNewsArticle, filterRecentNewsArticles, NEWS_MAX_AGE_MS } =
        getClientFreshnessHelpers();

    assert.equal(NEWS_MAX_AGE_MS, 72 * 60 * 60 * 1000);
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
        title: "Just within three days",
        publishedAt: new Date(NOW - 72 * 60 * 60 * 1000).toISOString()
    }, NOW), true);
    assert.equal(isRecentNewsArticle({
        title: "Older than three days",
        publishedAt: new Date(NOW - 73 * 60 * 60 * 1000).toISOString()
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
    assert.match(newsUi, /worth-it-news-feed-v10:/);
});

test("all categories use the same 72-hour retention window whether full or underfilled", () => {
    const {
        filterRecentNewsData,
        NEWS_MAX_AGE_MS,
        NEWS_MAX_CATEGORY_ARTICLES
    } = getClientFreshnessHelpers();

    assert.equal(NEWS_MAX_AGE_MS, 72 * 60 * 60 * 1000);
    assert.equal(NEWS_MAX_CATEGORY_ARTICLES, 20);
    assert.match(newsUi, /mergeRollingNewsCategory\([\s\S]*?NEWS_MAX_CATEGORY_ARTICLES/);

    const story = (title, ageHours) => ({
        title,
        publishedAt: new Date(NOW - ageHours * 60 * 60 * 1000).toISOString()
    });

    const filtered = filterRecentNewsData({
        world: [
            story("World at 71h", 71),
            story("World at exactly 72h", 72),
            story("World older than 72h", 72 + 1 / 60)
        ],
        technology: Array.from({ length: 12 }, (_, index) =>
            story("Technology " + index, index < 8 ? 10 + index : 73 + index)
        ),
        science: Array.from({ length: 12 }, (_, index) =>
            story("Science " + index, 73 + index)
        ),
        business: Array.from({ length: 25 }, (_, index) =>
            story("Business " + index, index + 1)
        ),
        all: [
            story("All at 71h", 71),
            story("All at exactly 72h", 72),
            story("All older than 72h", 73)
        ]
    }, NOW);

    assert.deepEqual(
        Array.from(filtered.world).map(article => article.title),
        ["World at 71h", "World at exactly 72h"]
    );
    assert.equal(filtered.technology.length, 8,
        "even a previously full category drops its entries once they pass 72 hours");
    assert.equal(filtered.science.length, 0,
        "a full category is not allowed to keep stale 73-hour stories");
    assert.equal(filtered.business.length, 20,
        "individual categories remain capped at twenty");
    assert.equal(filtered.all.length, 2,
        "the All News aggregate also excludes stories older than 72 hours");
});

test("the default rolling category cap keeps twenty newest stories from the combined providers", () => {
    const duplicateStart = newsUi.indexOf("function canonicalNewsUrl(");
    const duplicateEnd = newsUi.indexOf("/* =========================================================", duplicateStart);
    const freshnessStart = newsUi.indexOf("const NEWS_MIN_REFRESH_INTERVAL_MS");
    const freshnessEnd = newsUi.indexOf("const NEWS_FEED_CACHE_PREFIX", freshnessStart);
    const rollingStart = newsUi.indexOf("function newsArticleMergeKey(");
    const rollingEnd = newsUi.indexOf("function mergeRollingNewsData(", rollingStart);

    const { mergeRollingNewsCategory, NEWS_MAX_CATEGORY_ARTICLES } = vm.runInNewContext(
        newsUi.slice(freshnessStart, freshnessEnd) +
        newsUi.slice(duplicateStart, duplicateEnd) +
        newsUi.slice(rollingStart, rollingEnd) +
        "; ({ mergeRollingNewsCategory, NEWS_MAX_CATEGORY_ARTICLES });",
        { Date, URL }
    );
    const freshStories = Array.from({ length: 28 }, (_, index) => ({
        title: "Provider story " + index,
        url: "https://provider.example/" + index,
        provider: index % 2 ? "GDELT DOC 2.0" : "CheckNews API",
        publishedAt: new Date(NOW - (index + 1) * 60_000).toISOString()
    }));
    const merged = mergeRollingNewsCategory([], freshStories, undefined, NOW);

    assert.equal(NEWS_MAX_CATEGORY_ARTICLES, 20);
    assert.equal(merged.length, 20);
    assert.equal(merged[0].title, "Provider story 0");
    assert.equal(merged[19].title, "Provider story 19");
});

test("rolling merges add fresh stories and expire old stories after 72 hours for every category", () => {
    const duplicateStart = newsUi.indexOf("function canonicalNewsUrl(");
    const duplicateEnd = newsUi.indexOf("/* =========================================================", duplicateStart);
    const freshnessStart = newsUi.indexOf("const NEWS_MIN_REFRESH_INTERVAL_MS");
    const freshnessEnd = newsUi.indexOf("const NEWS_FEED_CACHE_PREFIX", freshnessStart);
    const rollingStart = newsUi.indexOf("function newsArticleMergeKey(");
    const rollingEnd = newsUi.indexOf("function mergeRollingNewsData(", rollingStart);
    assert.ok(duplicateStart >= 0 && duplicateEnd > duplicateStart);
    assert.ok(freshnessStart >= 0 && freshnessEnd > freshnessStart);
    assert.ok(rollingStart >= 0 && rollingEnd > rollingStart);

    const { mergeRollingNewsCategory } = vm.runInNewContext(
        newsUi.slice(freshnessStart, freshnessEnd) +
        newsUi.slice(duplicateStart, duplicateEnd) +
        newsUi.slice(rollingStart, rollingEnd) +
        "; ({ mergeRollingNewsCategory });",
        { Date, URL }
    );

    const fresh = [
        {
            title: "Fresh one",
            url: "https://fresh.example/1",
            publishedAt: new Date(NOW - 10 * 60 * 1000).toISOString()
        },
        {
            title: "Fresh two",
            url: "https://fresh.example/2",
            publishedAt: new Date(NOW - 20 * 60 * 1000).toISOString()
        }
    ];

    const boundaryPrevious = [
        {
            title: "Previous still within 72h",
            url: "https://previous.example/71h",
            publishedAt: new Date(NOW - 71 * 60 * 60 * 1000).toISOString()
        },
        {
            title: "Previous beyond 72h",
            url: "https://previous.example/73h",
            publishedAt: new Date(NOW - 73 * 60 * 60 * 1000).toISOString()
        }
    ];
    const retained = mergeRollingNewsCategory(boundaryPrevious, fresh, 12, NOW);
    const retainedTitles = Array.from(retained).map(article => article.title);

    assert.ok(retainedTitles.includes("Fresh one"));
    assert.ok(retainedTitles.includes("Fresh two"));
    assert.ok(retainedTitles.includes("Previous still within 72h"));
    assert.ok(!retainedTitles.includes("Previous beyond 72h"));

    const withoutFreshStories = mergeRollingNewsCategory(boundaryPrevious, [], 12, NOW);
    assert.deepEqual(
        Array.from(withoutFreshStories).map(article => article.title),
        ["Previous still within 72h"],
        "when no new stories arrive, a category keeps eligible stories only until their 72-hour expiry"
    );

    const fullPrevious = Array.from({ length: 12 }, (_, index) => ({
        title: "Full category " + index,
        url: "https://full.example/" + index,
        publishedAt: new Date(NOW - (index === 11 ? 73 : index + 1) * 60 * 60 * 1000).toISOString()
    }));
    const cleanedFullCategory = mergeRollingNewsCategory(fullPrevious, [], 12, NOW);
    assert.equal(cleanedFullCategory.length, 11);
    assert.ok(
        !Array.from(cleanedFullCategory).some(article => article.title === "Full category 11"),
        "a full category also drops stories older than 72 hours when no replacement is available"
    );

    const previous = Array.from({ length: 12 }, (_, index) => ({
        title: "Previous " + index,
        url: "https://previous.example/" + index,
        publishedAt: new Date(NOW - (index + 1) * 60 * 60 * 1000).toISOString()
    }));
    const rolling = mergeRollingNewsCategory(previous, fresh, 12, NOW);
    const rollingTitles = Array.from(rolling).map(article => article.title);

    assert.equal(rolling.length, 12, "the category never exceeds 12 stories");
    assert.ok(rollingTitles.includes("Fresh one"));
    assert.ok(rollingTitles.includes("Fresh two"));
    assert.ok(!rollingTitles.includes("Previous 10"));
    assert.ok(!rollingTitles.includes("Previous 11"), "the oldest entries roll off when newer stories arrive");
});

test("a category filled by a previous underfilled merge rolls forward as full on the next refresh", () => {
    const duplicateStart = newsUi.indexOf("function canonicalNewsUrl(");
    const duplicateEnd = newsUi.indexOf("/* =========================================================", duplicateStart);
    const freshnessStart = newsUi.indexOf("const NEWS_MIN_REFRESH_INTERVAL_MS");
    const freshnessEnd = newsUi.indexOf("const NEWS_FEED_CACHE_PREFIX", freshnessStart);
    const rollingStart = newsUi.indexOf("function newsArticleMergeKey(");
    const rollingEnd = newsUi.indexOf("function mergeRollingNewsData(", rollingStart);

    const { mergeRollingNewsCategory } = vm.runInNewContext(
        newsUi.slice(freshnessStart, freshnessEnd) +
        newsUi.slice(duplicateStart, duplicateEnd) +
        newsUi.slice(rollingStart, rollingEnd) +
        "; ({ mergeRollingNewsCategory });",
        { Date, URL }
    );

    const previousUnderfilled = Array.from({ length: 10 }, (_, index) => ({
        title: "Retained " + index,
        url: "https://retained.example/" + index,
        publishedAt: new Date(NOW - (30 + index) * 60 * 60 * 1000).toISOString()
    }));
    const firstFresh = Array.from({ length: 2 }, (_, index) => ({
        title: "First fresh " + index,
        url: "https://first-fresh.example/" + index,
        publishedAt: new Date(NOW - (index + 1) * 60 * 1000).toISOString()
    }));

    const firstMerge = mergeRollingNewsCategory(previousUnderfilled, firstFresh, 12, NOW);
    assert.equal(firstMerge.length, 12, "the category reaches its 12-story target");

    const nextRefreshAt = NOW + 2 * 60 * 60 * 1000;
    const secondFresh = Array.from({ length: 2 }, (_, index) => ({
        title: "Second fresh " + index,
        url: "https://second-fresh.example/" + index,
        publishedAt: new Date(nextRefreshAt - (index + 1) * 60 * 1000).toISOString()
    }));
    const secondMerge = mergeRollingNewsCategory(firstMerge, secondFresh, 12, nextRefreshAt);
    const secondTitles = Array.from(secondMerge).map(article => article.title);

    assert.equal(secondMerge.length, 12);
    assert.ok(secondTitles.includes("Second fresh 0"));
    assert.ok(secondTitles.includes("Second fresh 1"));
    assert.ok(!secondTitles.includes("Retained 9"), "the oldest saved story rolls off once the category is full");
    assert.ok(!secondTitles.includes("Retained 8"), "the second oldest saved story also rolls off");
    assert.ok(secondTitles.includes("Retained 0"), "newer saved stories remain in the rolling set");
});

test("a full fresh category replaces prior stories and is still capped at 12", () => {
    const duplicateStart = newsUi.indexOf("function canonicalNewsUrl(");
    const duplicateEnd = newsUi.indexOf("/* =========================================================", duplicateStart);
    const freshnessStart = newsUi.indexOf("const NEWS_MIN_REFRESH_INTERVAL_MS");
    const freshnessEnd = newsUi.indexOf("const NEWS_FEED_CACHE_PREFIX", freshnessStart);
    const rollingStart = newsUi.indexOf("function newsArticleMergeKey(");
    const rollingEnd = newsUi.indexOf("function mergeRollingNewsData(", rollingStart);

    const { mergeRollingNewsCategory } = vm.runInNewContext(
        newsUi.slice(freshnessStart, freshnessEnd) +
        newsUi.slice(duplicateStart, duplicateEnd) +
        newsUi.slice(rollingStart, rollingEnd) +
        "; ({ mergeRollingNewsCategory });",
        { Date, URL }
    );

    const previous = Array.from({ length: 12 }, (_, index) => ({
        title: "Old " + index,
        url: "https://old.example/" + index,
        publishedAt: new Date(NOW - (index + 1) * 60 * 60 * 1000).toISOString()
    }));
    const fresh = Array.from({ length: 15 }, (_, index) => ({
        title: "New " + index,
        url: "https://new.example/" + index,
        publishedAt: new Date(NOW - (index + 1) * 60 * 1000).toISOString()
    }));

    const merged = mergeRollingNewsCategory(previous, fresh, 12, NOW);
    const titles = Array.from(merged).map(article => article.title);

    assert.equal(merged.length, 12);
    assert.ok(titles.every(title => title.startsWith("New ")));
    assert.ok(!titles.some(title => title.startsWith("Old ")));
});

test("All News remains separate from individual category rolling merges", () => {
    const duplicateStart = newsUi.indexOf("function canonicalNewsUrl(");
    const duplicateEnd = newsUi.indexOf("/* =========================================================", duplicateStart);
    const freshnessStart = newsUi.indexOf("const NEWS_MIN_REFRESH_INTERVAL_MS");
    const freshnessEnd = newsUi.indexOf("const NEWS_FEED_CACHE_PREFIX", freshnessStart);
    const rollingStart = newsUi.indexOf("function newsArticleMergeKey(");
    const rollingEnd = newsUi.indexOf("function updateNewsDataAttribution(", rollingStart);

    const FixedDate = class extends Date {
        static now() { return NOW; }
    };
    const { mergeRollingNewsData } = vm.runInNewContext(
        newsUi.slice(freshnessStart, freshnessEnd) +
        newsUi.slice(duplicateStart, duplicateEnd) +
        newsUi.slice(rollingStart, rollingEnd) +
        "; ({ mergeRollingNewsData });",
        {
            Date: FixedDate,
            URL,
            NEWS_CATEGORY_LABELS: { all: "All", world: "World" }
        }
    );

    const previousData = {
        all: [
            { title: "Previous All story", publishedAt: new Date(NOW - 120 * 60 * 60 * 1000).toISOString() }
        ],
        world: [
            { title: "Previous World within 72h", publishedAt: new Date(NOW - 71 * 60 * 60 * 1000).toISOString() },
            { title: "Previous World beyond 72h", publishedAt: new Date(NOW - 73 * 60 * 60 * 1000).toISOString() }
        ]
    };
    const freshData = {
        all: [
            { title: "Fresh All story", publishedAt: new Date(NOW - 24 * 60 * 60 * 1000).toISOString() }
        ],
        world: [
            { title: "Fresh World story", publishedAt: new Date(NOW - 10 * 60 * 1000).toISOString() }
        ],
        __meta: { generatedAt: new Date(NOW).toISOString() }
    };

    const merged = mergeRollingNewsData(previousData, freshData);
    assert.deepEqual(
        Array.from(merged.all).map(article => article.title),
        ["Fresh All story"],
        "All News is copied from the fresh aggregate and is not independently rolling-merged like a category"
    );
    assert.deepEqual(
        Array.from(merged.world).map(article => article.title),
        ["Fresh World story", "Previous World within 72h"]
    );
});

test("fresh and saved category articles use one shared 72-hour window", () => {
    const mergeStart = newsUi.indexOf("function mergeRollingNewsCategory(");
    const mergeEnd = newsUi.indexOf("function mergeRollingNewsData(", mergeStart);
    assert.ok(mergeStart >= 0 && mergeEnd > mergeStart);
    const mergeBody = newsUi.slice(mergeStart, mergeEnd);

    assert.match(mergeBody, /filterRecentNewsArticles\(freshArticles, now\)/);
    assert.match(mergeBody, /filterRecentNewsArticles\(previousArticles, now\)/);
    assert.doesNotMatch(mergeBody, /filterUnderfilledNewsArticles|NEWS_UNDERFILLED_CATEGORY_RETENTION_MS/);
    assert.match(newsUi, /const NEWS_MAX_AGE_MS = 72 \* 60 \* 60 \* 1000/);
    assert.match(newsUi, /newsData =\s*mergeRollingNewsData\(\s*snapshot\?\.data \|\| \{\},\s*data\s*\)/);
    assert.match(newsUi, /data:\s*filterRecentNewsData\(newsData\)/);
    assert.match(newsApi, /const NEWS_MAX_AGE_MS =\s*72 \* 60 \* 60 \* 1000/);
});

test("News cards omit empty description blocks and use compact footer spacing", () => {
    assert.match(newsUi, /description\s*\?\s*\x60<div class="news-card-description">/);
    const sourceStart = newsUi.indexOf('const description =');
    const templateStart = newsUi.indexOf('card.innerHTML =', sourceStart);
    const templateEnd = newsUi.indexOf('container.appendChild(card)', templateStart);
    assert.ok(templateStart >= 0 && templateEnd > templateStart);
    const cardTemplate = newsUi.slice(templateStart, templateEnd);
    assert.match(cardTemplate, /description[\s\S]*?news-card-description[\s\S]*?: ""/);

    const cardStart = style.indexOf(".news-card-description{");
    const footerStart = style.indexOf(".news-card-time{", cardStart);
    assert.ok(cardStart >= 0 && footerStart > cardStart);
    const descriptionCss = style.slice(cardStart, footerStart);
    assert.doesNotMatch(descriptionCss, /min-height\s*:/);
    assert.match(style.slice(footerStart), /margin-top:8px/);
    assert.match(style.slice(footerStart), /padding-top:0/);
    assert.match(style, /height:112px;\s*min-height:112px;/);
});

test("News cards use permanent category visuals without publisher image verification or fallback messages", () => {
    assert.match(newsUi, /function newsCategoryVisualHtml\(/);
    assert.doesNotMatch(newsUi, /\/api\/news-images|hydrateNewsImages|requestNewsSourceImages|NEWS_IMAGE_BATCH_ENDPOINT/);
    assert.doesNotMatch(newsUi, /newsImagePlaceholderHtml|newsImagePolicyVersion|bindNewsImageError/);
    assert.doesNotMatch(newsUi, /Publisher image license could not be verified|Publisher page took too long to respond|Automatic fallback visual|Not the article image/);

    const visualStart = newsUi.indexOf("function newsCategoryVisualHtml(");
    const visualEnd = newsUi.indexOf("/* =========================================================", visualStart);
    assert.ok(visualStart >= 0 && visualEnd > visualStart);

    const { newsCategoryVisualHtml } = vm.runInNewContext(
        newsUi.slice(visualStart, visualEnd) +
        "; ({ newsCategoryVisualHtml });",
        {
            NEWS_CATEGORY_LABELS: { world: "🌍 World", technology: "💻 Technology" },
            escapeNewsHtml: value => String(value)
                .replaceAll("&", "&amp;")
                .replaceAll("<", "&lt;")
                .replaceAll(">", "&gt;")
                .replaceAll('"', "&quot;")
                .replaceAll("'", "&#039;")
        }
    );

    const worldVisual = newsCategoryVisualHtml("world");
    const techVisual = newsCategoryVisualHtml("technology");
    assert.match(worldVisual, /news-fallback-category-world/);
    assert.match(worldVisual, /news-fallback-icon">🌍</);
    assert.match(techVisual, /news-fallback-category-technology/);
    assert.match(techVisual, /news-fallback-icon">💻</);
    assert.doesNotMatch(worldVisual, /<small>|<strong>|license|publisher|article image/i);

    const visualCssStart = style.indexOf(".news-card-placeholder{");
    const visualCssEnd = style.indexOf("/* =========================================================\n   NEWS LINK / CONTENT", visualCssStart);
    assert.ok(visualCssStart >= 0 && visualCssEnd > visualCssStart);
    const visualCss = style.slice(visualCssStart, visualCssEnd);
    assert.match(visualCss, /\.news-fallback-category-world/);
    assert.match(visualCss, /\.news-fallback-category-technology/);
    assert.doesNotMatch(visualCss, /news-fallback-caption|news-card-image-credit|news-image-pending/);
    assert.doesNotMatch(style, /html\[data-theme="light"\]\s+\.news-card-placeholder/);
});

test("legacy News snapshots discard source-image metadata and enforce the 72-hour limit", () => {
    const { filterRecentNewsData } = getClientFreshnessHelpers();
    const cleaned = filterRecentNewsData({
        world: [{
            title: "Recent World",
            url: "https://world.example/story",
            publishedAt: "2026-12-07T08:00:00.000Z",
            newsImage: { status: "allowed", image: "https://publisher.example/image.jpg" }
        }],
        all: [
            {
                title: "Legacy All within 72h",
                publishedAt: new Date(NOW - 71 * 60 * 60 * 1000).toISOString(),
                newsImage: { status: "allowed", image: "https://publisher.example/old.jpg" }
            },
            {
                title: "Legacy All older than 72h",
                publishedAt: new Date(NOW - 73 * 60 * 60 * 1000).toISOString(),
                newsImage: { status: "allowed", image: "https://publisher.example/stale.jpg" }
            }
        ]
    }, NOW);

    assert.equal(cleaned.world.length, 1);
    assert.equal(cleaned.all.length, 1,
        "legacy All News data is subject to the same 72-hour freshness limit");
    assert.equal(cleaned.world[0].newsImage, undefined);
    assert.equal(cleaned.all[0].newsImage, undefined);
});

test("the production News API rejects stories older than 72 hours and missing dates", () => {
    const articleAgeMs = getApiArticleAgeHelper();

    assert.equal(articleAgeMs({
        publishedAt: "2026-12-06T12:00:00.000Z"
    }), 24 * 60 * 60 * 1000);
    assert.equal(articleAgeMs({
        publishedAt: new Date(NOW - 73 * 60 * 60 * 1000).toISOString()
    }) > 72 * 60 * 60 * 1000, true);
    assert.equal(articleAgeMs({
        publishedAt: "2026-10-12T11:00:00.000Z"
    }) > 72 * 60 * 60 * 1000, true);
    assert.equal(articleAgeMs({ publishedAt: "" }), null);
    assert.equal(articleAgeMs({ publishedAt: "invalid-date" }), null);

    const rankStart = newsApi.indexOf("function rankNewsArticles");
    const rankEnd = newsApi.indexOf("/* =========================================================", rankStart);
    const rankBody = newsApi.slice(rankStart, rankEnd < 0 ? undefined : rankEnd);
    assert.match(rankBody, /return age !== null && age <= NEWS_MAX_AGE_MS/);
    assert.match(newsApi, /const NEWS_MAX_AGE_MS =\s*72 \* 60 \* 60 \* 1000/);
});

test("the News API forces a rebuild of cached single-provider feeds for the combined sources", () => {
    assert.match(newsApi, /const isLegacySingleProviderFeed = [\s\S]*?"GDELT DOC 2\.0"[\s\S]*?"CheckNews API"/);
    assert.match(newsApi, /isLegacySingleProviderFeed[\s\S]*?isOldCheckNewsLanguagePolicy[\s\S]*?isPreGalFallbackCombinedFeed/);
    assert.match(newsApi, /checkNewsLanguage: "en-v2"/);
});

test("the News provider uses one global 25-per-day GDELT feed and keeps a 96-hour fallback", () => {
    assert.match(newsApi, /let CACHE_TTL = previewLocalFallback\s*\?\s*NEWS_REFRESH_INTERVAL_MS \/ 1000\s*:\s*5 \* 60/);
    assert.match(newsApi, /NEWS_REFRESH_INTERVAL_MS/);
    assert.match(newsApi, /refreshesPerDay: 25/);
    assert.match(newsApi, /claimGlobalNewsRefresh\(newsDb, now, sharedNewsCacheKey\)/);
    assert.match(newsApi, /const STALE_CACHE_TTL = 96 \* 60 \* 60/);
    assert.match(newsApi, /news-cache=v35/);
    assert.match(newsApi, /news-cache-stale=v35/);
    assert.match(newsApi, /news-cache-stale=v34/);
    assert.match(newsApi, /news-cache-stale=v33/);
    assert.match(newsApi, /news-cache-stale=v32/);
    assert.match(newsApi, /news-cache-stale=v31/);
    assert.match(newsApi, /news-cache-stale=v30/);
    assert.match(newsApi, /news-cache-stale=v29/);
    assert.match(newsApi, /news-cache-stale=v28/);
    assert.match(newsApi, /news-cache-stale=v27/);
    assert.match(newsApi, /news-refresh-cooldown=v35/);
    assert.match(newsApi, /s-maxage=\$\{CACHE_TTL\}/);
    assert.match(newsApi, /provider: "GDELT Project \+ CheckNews API"/);
    assert.match(newsApi, /findUsableEdgeNewsBackup\(/);
    assert.match(newsApi, /isNewsFeedPayloadUsable\(payload, now\)/);
    assert.match(newsApi, /D1_EMPTY_RETRY_COOLDOWN/);
    assert.match(newsApi, /getGlobalNewsRefreshQuota\(/);
    assert.match(html, /active news provider/);
    assert.match(newsUi, /key: "gdelt"[\s\S]*?label: "The GDELT Project"/);
    assert.match(newsUi, /key: "checknews"[\s\S]*?label: "CheckNews"/);
    assert.match(newsUi, /Metadata via GDELT/);
    assert.match(newsUi, /Coverage via CheckNews/);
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


test("All News source balancing limits repeated publishers and country concentration", () => {
    const sourceStart = newsUi.indexOf("function newsSourceKey(");
    const sourceEnd = newsUi.indexOf("function showNewsCategory(", sourceStart);
    assert.ok(sourceStart >= 0 && sourceEnd > sourceStart, "source-balance helpers exist");
    assert.match(
        newsUi.slice(sourceEnd),
        /balanceAllNewsSources\([\s\S]*?\),\s*5,\s*15\s*\)/,
        "All News rendering uses the five-per-publisher and fifteen-per-country limits"
    );

    const { balanceAllNewsSources } = vm.runInNewContext(
        newsUi.slice(sourceStart, sourceEnd) +
        "; ({ balanceAllNewsSources });",
        { URL }
    );

    const articles = [];
    for (let index = 0; index < 24; index += 1) {
        articles.push({
            source: "Publisher " + (index % 4),
            sourceCountry: "US",
            url: "https://publisher-" + (index % 4) + ".example/story/" + index
        });
    }
    for (let index = 0; index < 8; index += 1) {
        articles.push({
            source: "UK Publisher " + (index % 2),
            sourceCountry: "GB",
            url: "https://uk-" + (index % 2) + ".example/story/" + index
        });
    }

    // Exercise the production defaults: up to five articles per publisher
    // and fifteen per country in the All News feed.
    const selected = balanceAllNewsSources(articles);
    const publisherCounts = new Map();
    const countryCounts = new Map();

    for (const article of selected) {
        publisherCounts.set(article.source, (publisherCounts.get(article.source) || 0) + 1);
        countryCounts.set(article.sourceCountry, (countryCounts.get(article.sourceCountry) || 0) + 1);
    }

    assert.equal(selected.length, 23);
    assert.ok([...publisherCounts.values()].every(count => count <= 5));
    assert.equal(countryCounts.get("US"), 15);
    assert.equal(countryCounts.get("GB"), 8);
});

test("All News source balancing retains stories with no country metadata", () => {
    const sourceStart = newsUi.indexOf("function newsSourceKey(");
    const sourceEnd = newsUi.indexOf("function showNewsCategory(", sourceStart);
    const { balanceAllNewsSources } = vm.runInNewContext(
        newsUi.slice(sourceStart, sourceEnd) +
        "; ({ balanceAllNewsSources });",
        { URL }
    );

    const selected = balanceAllNewsSources([
        { source: "Unknown one", sourceCountry: "", url: "https://unknown.example/1" },
        { source: "Unknown two", sourceCountry: "", url: "https://unknown.example/2" }
    ], 3, 1);

    assert.equal(selected.length, 2);
});


test("News duplicate removal normalizes tracking URL parameters without dropping content identifiers", () => {
    const duplicateStart = newsUi.indexOf("function canonicalNewsUrl(");
    const duplicateEnd = newsUi.indexOf("/* =========================================================", duplicateStart);
    assert.ok(duplicateStart >= 0 && duplicateEnd > duplicateStart);

    const { canonicalNewsUrl, removeNewsDuplicates } = vm.runInNewContext(
        newsUi.slice(duplicateStart, duplicateEnd) +
        "; ({ canonicalNewsUrl, removeNewsDuplicates });",
        { URL, Date }
    );

    const firstUrl = "https://www.example.com/story/alpha?id=12&utm_source=mail&fbclid=abc#top";
    const trackingVariant = "http://example.com/story/alpha?utm_campaign=push&gclid=xyz&id=12";
    assert.equal(canonicalNewsUrl(firstUrl), canonicalNewsUrl(trackingVariant));
    assert.notEqual(
        canonicalNewsUrl(firstUrl),
        canonicalNewsUrl("https://example.com/story/alpha?id=13"),
        "real content identifiers remain part of the canonical URL"
    );

    const retained = removeNewsDuplicates([
        { title: "First independent headline", url: firstUrl },
        { title: "Second independent headline", url: trackingVariant },
        { title: "Third independent headline", url: "https://example.com/story/alpha?id=13" }
    ]);

    assert.deepEqual(
        Array.from(retained).map(article => article.title),
        ["First independent headline", "Third independent headline"]
    );
});

test("News duplicate removal catches lightly reworded syndicated headlines close in time", () => {
    const duplicateStart = newsUi.indexOf("function canonicalNewsUrl(");
    const duplicateEnd = newsUi.indexOf("/* =========================================================", duplicateStart);
    const { removeNewsDuplicates } = vm.runInNewContext(
        newsUi.slice(duplicateStart, duplicateEnd) +
        "; ({ removeNewsDuplicates });",
        { URL, Date }
    );

    const firstTime = Date.parse("2026-12-10T10:00:00.000Z");
    const retained = removeNewsDuplicates([
        {
            title: "Government approves major clean energy plan after months of debate",
            url: "https://publisher-one.example/story",
            publishedAt: new Date(firstTime).toISOString(),
            source: "Publisher One"
        },
        {
            title: "After months of debate, government approves major clean-energy plan",
            url: "https://publisher-two.example/news",
            publishedAt: new Date(firstTime + 45 * 60 * 1000).toISOString(),
            source: "Publisher Two"
        },
        {
            title: "Government approves major clean energy plan after weeks of debate",
            url: "https://publisher-three.example/follow-up",
            publishedAt: new Date(firstTime + 72 * 60 * 60 * 1000).toISOString(),
            source: "Publisher Three"
        }
    ]);

    assert.equal(retained.length, 2);
    assert.equal(retained[0].source, "Publisher One");
    assert.equal(retained[1].source, "Publisher Three",
        "a similar headline outside the 36-hour duplicate window remains a separate update");
});

test("individual News categories softly favor publisher variety without a hard source cap", () => {
    const sourceStart = newsUi.indexOf("function newsSourceKey(");
    const sourceEnd = newsUi.indexOf("function showNewsCategory(", sourceStart);
    assert.ok(sourceStart >= 0 && sourceEnd > sourceStart);

    const { balanceCategoryNewsSources } = vm.runInNewContext(
        newsUi.slice(sourceStart, sourceEnd) +
        "; ({ balanceCategoryNewsSources });",
        { URL, Date }
    );

    const baseTime = Date.parse("2026-12-10T12:00:00.000Z");
    const candidates = [
        ...Array.from({ length: 8 }, (_, index) => ({
            source: "Frequent Publisher",
            url: "https://frequent.example/" + index,
            publishedAt: new Date(baseTime - index * 5 * 60 * 1000).toISOString()
        })),
        {
            source: "Other Publisher",
            url: "https://other.example/story",
            publishedAt: new Date(baseTime - 30 * 60 * 1000).toISOString()
        }
    ];

    const selected = balanceCategoryNewsSources(candidates, 9);
    assert.equal(selected.length, 9);
    assert.equal(selected[0].source, "Frequent Publisher");
    assert.equal(selected[1].source, "Other Publisher",
        "a slightly older alternative can move ahead of a repeated publisher");

    const singlePublisher = balanceCategoryNewsSources(
        Array.from({ length: 15 }, (_, index) => ({
            source: "Only Publisher",
            url: "https://only.example/" + index,
            publishedAt: new Date(baseTime - index * 60 * 1000).toISOString()
        })),
        12
    );
    assert.equal(singlePublisher.length, 12);
    assert.ok(singlePublisher.every(article => article.source === "Only Publisher"));
});

test("GDELT News requests a larger English-language window without adding upstream calls", async () => {
    const gdelt = readFileSync(new URL("../functions/lib/news-gdelt.js", import.meta.url), "utf8");
    assert.match(gdelt, /\(\s*"\s*\+\s*GDELT_NEWS_QUERY\s*\+\s*"\s*\) sourcelang:English/);
    assert.match(gdelt, /maxrecords", "250"/);
    assert.match(gdelt, /timespan", "72h"/);
    assert.match(gdelt, /One broad article-list request/);
});

test("All News allows a larger country share while retaining publisher diversity", () => {
    const sourceStart = newsUi.indexOf("function newsSourceKey(");
    const sourceEnd = newsUi.indexOf("function showNewsCategory(", sourceStart);
    const { balanceAllNewsSources } = vm.runInNewContext(
        newsUi.slice(sourceStart, sourceEnd) + "; ({ balanceAllNewsSources });",
        { URL }
    );
    const selected = balanceAllNewsSources(
        Array.from({ length: 15 }, (_, index) => ({
            source: "Publisher " + (index % 5),
            sourceCountry: "US",
            url: "https://publisher-" + (index % 5) + ".example/" + index
        })),
        3,
        12
    );
    assert.equal(selected.length, 12);
    assert.ok(selected.every(article => article.sourceCountry === "US"));
});


test("News relative time labels remain readable and preserve invalid-date safety", () => {
    const start = newsUi.indexOf("function formatNewsRelativeTime(");
    const end = newsUi.indexOf("function normalizeNewsSearchValue(", start);
    assert.ok(start >= 0 && end > start, "relative-time formatter exists");

    const formatNewsRelativeTime = vm.runInNewContext(
        newsUi.slice(start, end) + "; formatNewsRelativeTime;",
        { Date, Intl }
    );

    const now = Date.parse("2026-12-10T12:00:00.000Z");
    assert.equal(
        formatNewsRelativeTime("2026-12-10T11:55:00.000Z", now),
        "5 minutes ago"
    );
    assert.equal(
        formatNewsRelativeTime("2026-12-10T10:00:00.000Z", now),
        "2 hours ago"
    );
    assert.equal(
        formatNewsRelativeTime("2026-12-09T12:00:00.000Z", now),
        "yesterday"
    );
    assert.equal(formatNewsRelativeTime("not-a-date", now), "");
});

test("News search matches every query term across headlines, publishers, descriptions, and accents", () => {
    const start = newsUi.indexOf("function normalizeNewsSearchValue(");
    const end = newsUi.indexOf("/* =========================================================", start);
    assert.ok(start >= 0 && end > start, "News search helpers exist");

    const { newsArticleMatchesSearch } = vm.runInNewContext(
        newsUi.slice(start, end) + "; ({ newsArticleMatchesSearch });"
    );

    const article = {
        title: "New energy plan announced",
        source: "Café Europa",
        description: "A major transition project was approved.",
        newsCategory: "business"
    };

    assert.equal(newsArticleMatchesSearch(article, "energy plan"), true);
    assert.equal(newsArticleMatchesSearch(article, "cafe europa"), true);
    assert.equal(newsArticleMatchesSearch(article, "energy football"), false);
    assert.equal(newsArticleMatchesSearch(article, ""), true);
});

test("News search and Saved controls are present and saving is browser-local", () => {
    assert.match(html, /id="newsSearchInput"/);
    assert.match(html, /id="newsSavedToggle"/);
    assert.match(html, /Saved articles stay in this browser/);
    assert.ok(newsUi.includes("worth-it-news-saved-v1:"));
    assert.ok(newsUi.includes("localStorage.getItem(getNewsSavedStorageKey())"));
    assert.ok(newsUi.includes("localStorage.setItem("));
    assert.match(newsUi, /class="news-card-save/);
    assert.match(newsUi, /newsArticleMatchesSearch\(article, newsSearchQuery\)/);
    assert.match(style, /\.news-toolbar/);
    assert.match(style, /\.news-card-save/);
});



test("News checks for a refreshed shared feed while open, but not while the tab or section is hidden", () => {
    const start = newsUi.indexOf("function ensureNewsAutoRefresh()");
    const end = newsUi.indexOf("\n}\n", start);
    assert.ok(start >= 0 && end > start, "visible News auto-refresh helper exists");

    const helperSource = newsUi.slice(start, end + 3);
    let intervalCallback = null;
    let intervalDelay = 0;
    let intervalCount = 0;
    let loadCount = 0;
    const section = { style: { display: "block" } };
    const fakeDocument = {
        visibilityState: "visible",
        getElementById(id) {
            assert.equal(id, "newsSection");
            return section;
        }
    };

    const helpers = vm.runInNewContext(
        "let newsAutoRefreshTimer = null; " +
        "const NEWS_AUTO_REFRESH_CHECK_INTERVAL_MS = 60 * 1000; " +
        helperSource +
        "; ({ ensureNewsAutoRefresh });",
        {
            window: {
                setInterval(callback, delay) {
                    intervalCount += 1;
                    intervalCallback = callback;
                    intervalDelay = delay;
                    return 42;
                }
            },
            document: fakeDocument,
            loadNews() { loadCount += 1; }
        }
    );

    helpers.ensureNewsAutoRefresh();
    helpers.ensureNewsAutoRefresh();
    assert.equal(intervalCount, 1, "only one polling timer is created");
    assert.equal(intervalDelay, 60 * 1000);

    fakeDocument.visibilityState = "hidden";
    intervalCallback();
    assert.equal(loadCount, 0, "hidden browser tabs do not poll News");

    fakeDocument.visibilityState = "visible";
    section.style.display = "none";
    intervalCallback();
    assert.equal(loadCount, 0, "hidden News sections do not poll");

    section.style.display = "block";
    intervalCallback();
    assert.equal(loadCount, 1, "visible News sections check for updated stories");

    const openNewsStart = newsUi.indexOf("function openNews()");
    assert.ok(openNewsStart >= 0);
    const openNewsBody = newsUi.slice(openNewsStart);
    assert.ok(
        openNewsBody.indexOf("ensureNewsAutoRefresh();") < openNewsBody.indexOf("loadNews();"),
        "opening News starts the single auto-refresh timer before the initial fetch"
    );
    assert.ok(newsUi.includes("const NEWS_MIN_REFRESH_INTERVAL_MS = 5 * 60 * 1000"));
    assert.ok(newsUi.includes("const NEWS_AUTO_REFRESH_CHECK_INTERVAL_MS = 60 * 1000"));
    assert.ok(html.includes("news-visible-auto-refresh=20261211a"));
});
