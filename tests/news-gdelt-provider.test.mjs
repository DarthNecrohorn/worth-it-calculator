import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyNewsRefreshError, parseNewsArticlePipelineDiagnostics } from "../functions/api/news.js";

import {
    GDELT_NEWS_QUERY,
    buildGdeltDocRequestUrl,
    parseGdeltSeenDate,
    normalizeGdeltArticle,
    normalizeGdeltDocPayload,
    fetchGdeltDocArticles,
    fetchGdeltGalArticles,
    normalizeGdeltGalRssPayload,
    parseGdeltRetryAfterMs
} from "../functions/lib/news-gdelt.js";

const NOW = Date.parse("2026-12-07T12:00:00.000Z");

test("one broad GDELT DOC request covers the twelve Worth It News topics", () => {
    const url = new URL(buildGdeltDocRequestUrl());

    assert.equal(url.origin, "https://api.gdeltproject.org");
    assert.equal(url.pathname, "/api/v2/doc/doc");
    assert.equal(url.searchParams.get("mode"), "artlist");
    assert.equal(url.searchParams.get("format"), "json");
    assert.equal(url.searchParams.get("maxrecords"), "250");
    assert.equal(url.searchParams.get("timespan"), "72h");
    assert.match(url.searchParams.get("query"), /sourcelang:English/);
    assert.equal(url.searchParams.get("sort"), "datedesc");

    for (const keyword of [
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
    ]) {
        assert.match(GDELT_NEWS_QUERY, new RegExp(keyword, "i"));
    }

    assert.equal(url.searchParams.has("sourcelang"), false, "do not restrict global coverage to English sources");
});

test("GDELT seen dates support compact timestamps and ISO timestamps", () => {
    assert.equal(
        parseGdeltSeenDate("20261207T110000Z"),
        Date.parse("2026-12-07T11:00:00.000Z")
    );
    assert.equal(
        parseGdeltSeenDate("2026-12-07T11:00:00Z"),
        Date.parse("2026-12-07T11:00:00.000Z")
    );
    assert.equal(parseGdeltSeenDate(""), null);
    assert.equal(parseGdeltSeenDate("not-a-date"), null);
});

test("GDELT articles normalize to title, publisher link, source and date only", () => {
    const article = normalizeGdeltArticle({
        title: "  Global climate update  ",
        url: "https://www.example.org/world/climate-update",
        domain: "example.org",
        seendate: "20261207T110000Z",
        language: "English",
        sourcecountry: "United Kingdom",
        socialimage: "https://publisher.example/image.jpg"
    }, NOW);

    assert.deepEqual(article, {
        title: "Global climate update",
        description: "",
        topicText: "world climate update",
        link: "https://www.example.org/world/climate-update",
        image_url: "",
        pubDate: "2026-12-07T11:00:00.000Z",
        source_name: "example.org",
        language: "English",
        source_country: "United Kingdom"
    });
});

test("GDELT normalization rejects missing, stale, far-future and non-web article records", () => {
    const base = {
        title: "Recent story",
        url: "https://example.org/story",
        seendate: "20261207T110000Z"
    };

    assert.ok(normalizeGdeltArticle(base, NOW));
    assert.equal(normalizeGdeltArticle({ ...base, title: "" }, NOW), null);
    assert.equal(normalizeGdeltArticle({ ...base, seendate: "" }, NOW), null);
    assert.equal(normalizeGdeltArticle({ ...base, seendate: "20261012T110000Z" }, NOW), null);
    assert.equal(normalizeGdeltArticle({ ...base, seendate: "20261208T190001Z" }, NOW), null);
    assert.equal(normalizeGdeltArticle({ ...base, url: "javascript:alert(1)" }, NOW), null);
    assert.equal(normalizeGdeltArticle({ ...base, url: "not a URL" }, NOW), null);
});

test("GDELT payload normalization deduplicates URLs and ignores publisher images and text", () => {
    const data = {
        articles: [
            {
                title: "First story",
                url: "https://example.org/story",
                seendate: "20261207T110000Z",
                socialimage: "https://example.org/image.jpg",
                description: "Publisher description"
            },
            {
                title: "Duplicate URL",
                url: "https://example.org/story",
                seendate: "20261207T100000Z"
            },
            {
                title: "Second story",
                url: "https://another.example/story",
                seendate: "20261207T090000Z"
            }
        ]
    };

    const articles = normalizeGdeltDocPayload(data, NOW);
    assert.equal(articles.length, 2);
    assert.equal(articles[0].description, "");
    assert.equal(articles[0].image_url, "");
    assert.deepEqual(articles.diagnostics, {
        sourceRecords: 3,
        validRecords: 3,
        normalizedArticles: 2,
        duplicateRecords: 1
    });
});

test("GDELT fetch sends exactly one JSON article-list request and normalizes its response", async () => {
    let calls = 0;
    let requestedUrl = "";

    const articles = await fetchGdeltDocArticles({
        now: NOW,
        fetchImpl: async (url, options) => {
            calls++;
            requestedUrl = url;
            assert.equal(options.headers.Accept, "application/json");
            return {
                ok: true,
                status: 200,
                headers: new Headers({ "content-type": "application/json; charset=utf-8" }),
                text: async () => JSON.stringify({
                    articles: [{
                        title: "A recent world development",
                        url: "https://news.example/world-update",
                        domain: "news.example",
                        seendate: "20261207T110000Z"
                    }]
                })
            };
        }
    });

    assert.equal(calls, 1);
    assert.equal(new URL(requestedUrl).searchParams.get("maxrecords"), "250");
    assert.equal(articles.length, 1);
    assert.equal(articles[0].source_name, "news.example");
});

test("GDELT Article List RSS normalizes recent headlines and safely filters malformed records", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>GDELT Article List RSS Feed</title>
<item><title>International leaders announce a new climate agreement</title><link>https://example.org/world/climate-agreement</link><pubDate>${new Date(NOW).toUTCString()}</pubDate></item>
<item><title><![CDATA[Technology company launches new semiconductor platform]]></title><link>https://tech.example/technology/new-chip</link><pubDate>${new Date(NOW - 60_000).toUTCString()}</pubDate></item>
<item><title>Duplicate URL record</title><link>https://example.org/world/climate-agreement</link><pubDate>${new Date(NOW - 120_000).toUTCString()}</pubDate></item>
<item><title>Missing publication date</title><link>https://example.org/missing-date</link></item>
<item><title>Unsafe URL</title><link>javascript:alert(1)</link><pubDate>${new Date(NOW).toUTCString()}</pubDate></item>
</channel></rss>`;
    const articles = normalizeGdeltGalRssPayload(xml, NOW);
    assert.equal(articles.length, 2);
    assert.equal(articles[0].title, "International leaders announce a new climate agreement");
    assert.equal(articles[0].provider, "GDELT GAL RSS");
    assert.equal(articles[0].source_name, "example.org");
    assert.equal(articles[0].dateLabel, "Seen by GDELT");
    assert.deepEqual(articles.diagnostics, {
        sourceRecords: 5,
        validRecords: 2,
        normalizedArticles: 2,
        duplicateRecords: 0
    });
    assert.throws(
        () => normalizeGdeltGalRssPayload("<html>not an RSS feed</html>", NOW),
        /unexpected feed response/
    );
});

test("GDELT Article List RSS fetch makes one request and parses the official feed", async () => {
    let calls = 0;
    const articles = await fetchGdeltGalArticles({
        now: NOW,
        fetchImpl: async (url, options) => {
            calls++;
            assert.equal(url, "https://data.gdeltproject.org/gdeltv3/gal/feed.rss");
            assert.match(options.headers.Accept, /application\\/rss\\+xml/);
            return {
                ok: true,
                status: 200,
                headers: new Headers({ "content-type": "application/rss+xml" }),
                text: async () => `<rss><channel><item><title>World leaders discuss a climate agreement</title><link>https://example.org/world/climate</link><pubDate>${new Date(NOW).toUTCString()}</pubDate></item></channel></rss>`
            };
        }
    });
    assert.equal(calls, 1);
    assert.equal(articles.length, 1);
    assert.equal(articles[0].provider, "GDELT GAL RSS");
});

test("GDELT Retry-After supports delta-seconds and HTTP dates", () => {
    assert.equal(parseGdeltRetryAfterMs("120", NOW), 120_000);
    assert.equal(
        parseGdeltRetryAfterMs(new Date(NOW + 300_000).toUTCString(), NOW),
        300_000
    );
    assert.equal(parseGdeltRetryAfterMs("", NOW), null);
});

test("GDELT HTTP 429 responses preserve Retry-After and HTML error bodies fail safely", async () => {
    await assert.rejects(
        fetchGdeltDocArticles({
            now: NOW,
            fetchImpl: async () => ({
                ok: false,
                status: 429,
                headers: new Headers({
                    "content-type": "text/plain",
                    "retry-after": "120"
                }),
                text: async () => "Please limit requests to one every 5 seconds."
            })
        }),
        error => {
            assert.match(error.message, /rate limit reached/);
            assert.equal(error.retryAfterMs, 120_000);
            assert.equal(error.upstreamStatus, 429);
            return true;
        }
    );

    await assert.rejects(
        fetchGdeltDocArticles({
            now: NOW,
            fetchImpl: async () => ({
                ok: true,
                status: 200,
                headers: new Headers({ "content-type": "text/html" }),
                text: async () => "<html>temporary upstream response</html>"
            })
        }),
        /non-JSON response/
    );
});

test("GDELT fetch and response-body failures retain safe stage diagnostics", async () => {
    await assert.rejects(
        fetchGdeltDocArticles({
            now: NOW,
            fetchImpl: async () => {
                throw new TypeError("private transport detail must not be exposed");
            }
        }),
        error => {
            assert.equal(error.message, "GDELT DOC API network fetch failed (TypeError).");
            assert.equal(
                error.message.includes("private transport detail"),
                false,
                "the persisted diagnostic must not expose raw transport messages"
            );
            return true;
        }
    );

    await assert.rejects(
        fetchGdeltDocArticles({
            now: NOW,
            fetchImpl: async () => ({
                ok: true,
                status: 200,
                headers: new Headers({ "content-type": "application/json" }),
                text: async () => {
                    throw new TypeError("private body stream detail");
                }
            })
        }),
        /GDELT DOC API response body read failed \(TypeError\)/
    );
});

test("News diagnostics distinguish GDELT network, response and classification failures", () => {
    assert.equal(
        classifyNewsRefreshError("GDELT DOC API network fetch failed (TypeError)."),
        "GDELT_NETWORK_ERROR"
    );
    assert.equal(
        classifyNewsRefreshError("GDELT DOC API response body read failed (TypeError)."),
        "GDELT_RESPONSE_READ_ERROR"
    );
    assert.equal(
        classifyNewsRefreshError("GDELT DOC API network fetch failed (AbortError)."),
        "GDELT_TIMEOUT",
        "aborted fetches must remain classified as timeouts"
    );
    assert.equal(
        classifyNewsRefreshError("GDELT DOC API response body read failed (AbortError)."),
        "GDELT_TIMEOUT",
        "aborted body reads must remain classified as timeouts"
    );
    assert.equal(
        classifyNewsRefreshError("GDELT returned no recent articles that could be classified into Worth It News categories."),
        "GDELT_NO_CLASSIFIABLE_ARTICLES"
    );
    assert.equal(
        classifyNewsRefreshError("GDELT DOC API rate limit reached (HTTP 429)."),
        "GDELT_RATE_LIMIT"
    );
});

test("News article pipeline diagnostics expose bounded counts only", () => {
    const sourceCounts = {
        sourceRecords: 150,
        validRecords: 25,
        normalizedArticles: 20,
        duplicateRecords: 5,
        categorizedArticles: 0,
        categoryMatches: { world: 0, technology: 0, business: 0, food: 0 },
        finalArticles: 0,
        unexpectedField: "must not be returned"
    };
    const parsed = parseNewsArticlePipelineDiagnostics(
        "GDELT failed. GDELT_ARTICLE_PIPELINE=" + JSON.stringify(sourceCounts)
    );

    assert.deepEqual(parsed, {
        sourceRecords: 150,
        validRecords: 25,
        normalizedArticles: 20,
        duplicateRecords: 5,
        categorizedArticles: 0,
        categoryMatches: {
            world: 0,
            technology: 0,
            business: 0,
            science: 0,
            sports: 0,
            crime: 0,
            entertainment: 0,
            culture: 0,
            health: 0,
            environment: 0,
            food: 0,
            education: 0
        },
        finalArticles: 0
    });
    assert.equal(
        parseNewsArticlePipelineDiagnostics("GDELT_ARTICLE_PIPELINE={not-json}"),
        null
    );
    assert.equal(
        parseNewsArticlePipelineDiagnostics("ordinary upstream failure"),
        null
    );
});

test("combined News refresh has no dangling CheckNews diagnostics reference", () => {
    const api = readFileSync(new URL("../functions/api/news.js", import.meta.url), "utf8");
    assert.doesNotMatch(
        api,
        /checkNewsArticleDiagnostics/,
        "the unused CheckNews diagnostics object must not be referenced without a declaration"
    );
});

test("each shared News refresh combines both providers and retains global cache recovery", () => {
    const api = readFileSync(new URL("../functions/api/news.js", import.meta.url), "utf8");
    const diagnostic = readFileSync(new URL("../functions/api/news-gdelt-test.js", import.meta.url), "utf8");

    for (const required of [
        "let sharedNewsArticlesPromise = null",
        "let sharedNewsProviderError = null",
        "Promise.allSettled",
        "fetchGdeltDocArticles()",
        "fetchCheckNewsArticles()",
        "removeDuplicateArticles([",
        "...checkNewsArticles",
        "...gdeltArticles",
        "getPrimaryNewsCategory(article) === category",
        "newsCategory",
        "storyUrl:",
        "article.storyUrl",
        "article.provider",
        'dateLabel:',
        'article.dateLabel || "Seen by GDELT"',
        'provider: "GDELT Project + CheckNews API"',
        "newsProviderDiagnostics.gdelt",
        "newsProviderDiagnostics.checknews",
        "newsUpstreamRequestCounts.checknews",
        "news-cache=v34",
        "news-cache-stale=v27",
        "seedGlobalNewsFeedIfMissing",
        "findUsableEdgeNewsBackup(",
        "isNewsFeedPayloadUsable(payload, now)",
        "D1_EMPTY_RETRY_COOLDOWN",
        "getGlobalNewsRefreshQuota(",
        "error?.retryAfterMs"
    ]) assert.ok(api.includes(required), "missing combined News contract: " + required);

    assert.equal(api.includes("activeNewsProvider"), false);
    assert.equal(api.includes("serving News from CheckNews fallback"), false);
    assert.match(diagnostic, /pagesBranch === "main"/);
    assert.match(diagnostic, /Direct upstream News diagnostics are disabled on production/);
    assert.match(diagnostic, /gdelt-test-cache=v2/);
    assert.match(diagnostic, /Retry-After/);

    const edgeFallbackStart = api.indexOf("function buildEdgeNewsFallback(");
    const edgeFallbackEnd = api.indexOf("async function cachePreviewNewsCooldown(", edgeFallbackStart);
    assert.ok(edgeFallbackStart >= 0 && edgeFallbackEnd > edgeFallbackStart);
    const edgeFallback = api.slice(edgeFallbackStart, edgeFallbackEnd);
    assert.ok(edgeFallback.includes('Cache-Control", "public, max-age=60, s-maxage=60'));
    assert.ok(edgeFallback.includes("backup.payload?.__meta?.provider"));
    assert.ok(!api.includes("feed.opennewswire.org/api/articles"));
    assert.ok(api.includes("GDELT_ARTICLE_PIPELINE="));
});
test("GDELT URL path terms are used as classification evidence without downloading page content", () => {
    const api = readFileSync(new URL("../functions/api/news.js", import.meta.url), "utf8");
    const helper = readFileSync(new URL("../functions/lib/news-gdelt.js", import.meta.url), "utf8");

    assert.match(helper, /topicText: urlTopicText\.replace/);
    assert.match(api, /const topicText = String\(article\?\.topicText \|\| ""\)\.toLowerCase\(\)/);
    assert.match(api, /return bestScore >= 2 \? bestCategory : ""/);
    assert.doesNotMatch(helper, /article\?\.socialimage/);
    assert.doesNotMatch(helper, /article\?\.description/);
});

test("GDELT seen timestamps are labelled as observations rather than publisher publication times", () => {
    const api = readFileSync(new URL("../functions/api/news.js", import.meta.url), "utf8");
    const ui = readFileSync(new URL("../news-ui.js", import.meta.url), "utf8");

    assert.match(api, /dateLabel:\s*article.dateLabel\s*\|\|\s*"Seen by GDELT"/);
    assert.match(ui, /article\.dateLabel/);
    assert.match(ui, /escapeNewsHtml\(timeLabel\)/);
});
