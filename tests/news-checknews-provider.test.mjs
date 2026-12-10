import test from "node:test";
import assert from "node:assert/strict";
import { classifyNewsRefreshError } from "../functions/api/news.js";
import {
    buildCheckNewsRequestUrl,
    normalizeCheckNewsPayload,
    fetchCheckNewsArticles
} from "../functions/lib/news-checknews.js";

const NOW = Date.parse("2026-12-10T17:30:00.000Z");

function article(overrides = {}) {
    return {
        title: "New technology policy announced",
        publisher: "Example News",
        url: "https://example.org/news/technology-policy",
        country: "GB",
        language: "en",
        published_at: "2026-12-10T17:00:00.000Z",
        rights: { category: "enlace", ai_use: "headline_link" },
        ...overrides
    };
}

function story(overrides = {}) {
    const id = overrides.id ?? 123;
    return {
        id,
        title: "Technology policy announcement",
        permalink: `https://checknews.org/historia.php?id=${id}`,
        category: "technology",
        country: "GB",
        language: "en",
        first_seen_at: "2026-12-10T17:00:00.000Z",
        last_activity_at: "2026-12-10T17:00:00.000Z",
        articles: [article()],
        ...overrides
    };
}

test("CheckNews request is one bounded recent search with an integration identifier", () => {
    const url = new URL(buildCheckNewsRequestUrl());

    assert.equal(url.origin, "https://www.checknews.org");
    assert.equal(url.pathname, "/api/v1/search.php");
    assert.equal(url.searchParams.get("days"), "3");
    assert.equal(url.searchParams.get("language"), "en");
    assert.equal(url.searchParams.get("limit"), "100");
    assert.equal(url.searchParams.get("max_articles"), "1");
    assert.equal(url.searchParams.get("coverage"), "0");
    assert.equal(url.searchParams.get("sort"), "recent");
    assert.equal(url.searchParams.get("agent"), "WorthItCalculator");
});

test("CheckNews normalization preserves original publisher and story links while using headline-only fields", () => {
    const articles = normalizeCheckNewsPayload({
        results: [story()]
    }, NOW);

    assert.equal(articles.length, 1);
    assert.deepEqual(articles[0], {
        title: "New technology policy announced",
        description: "",
        topicText: "",
        link: "https://example.org/news/technology-policy",
        image_url: "",
        pubDate: "2026-12-10T17:00:00.000Z",
        source_name: "Example News",
        language: "en",
        source_language: "en",
        source_country: "GB",
        newsCategory: "technology",
        storyUrl: "https://checknews.org/historia.php?id=123",
        dateLabel: "Published"
    });
    assert.deepEqual(articles.diagnostics, {
        sourceRecords: 1,
        validRecords: 1,
        normalizedArticles: 1,
        duplicateRecords: 0
    });
});

test("CheckNews category mapping covers Worth It topics and keeps lifestyle headlines content-led", () => {
    const categories = [
        ["politics", "world"],
        ["conflict", "world"],
        ["society", "world"],
        ["business", "business"],
        ["technology", "technology"],
        ["science", "science"],
        ["sports", "sports"],
        ["crime", "crime"],
        ["entertainment", "entertainment"],
        ["culture", "culture"],
        ["health", "health"],
        ["climate", "environment"],
        ["education", "education"]
    ];

    for (const [sourceCategory, expected] of categories) {
        const [normalized] = normalizeCheckNewsPayload({
            results: [story({ category: sourceCategory })]
        }, NOW);
        assert.equal(normalized.newsCategory, expected, sourceCategory);
    }

    const food = normalizeCheckNewsPayload({
        results: [story({
            title: "New restaurant menu unveiled",
            category: "lifestyle",
            articles: [article({ title: "New restaurant menu unveiled" })]
        })]
    }, NOW)[0];
    assert.equal(food.newsCategory, "food");

    const otherLifestyle = normalizeCheckNewsPayload({
        results: [story({ category: "lifestyle", articles: [article({ title: "A family celebrates a milestone" })] })]
    }, NOW)[0];
    assert.equal(otherLifestyle.newsCategory, "");
});

test("CheckNews keeps international source articles while displaying the English grouped-story title", () => {
    const articles = normalizeCheckNewsPayload({
        results: [
            story({
                id: 130,
                title: "Una noticia tecnológica",
                category: "technology",
                language: "es",
                articles: [article({
                    title: "Noticia tecnológica en español",
                    language: "es",
                    country: "ES",
                    url: "https://example.org/es/noticia"
                })]
            }),
            story({
                id: 132,
                title: "English title for an international technology story",
                category: "technology",
                language: "en",
                articles: [article({
                    title: "Noticia tecnológica original en español",
                    language: "es",
                    country: "ES",
                    publisher: "León 24 Horas",
                    url: "https://example.org/international/story"
                })]
            })
        ]
    }, NOW);

    assert.equal(articles.length, 1);
    assert.equal(articles[0].title, "English title for an international technology story");
    assert.equal(articles[0].language, "en");
    assert.equal(articles[0].source_language, "es");
    assert.equal(articles[0].source_country, "ES");
    assert.equal(articles[0].source_name, "León 24 Horas");
    assert.equal(articles[0].link, "https://example.org/international/story");
});

test("CheckNews rejects non-headline rights, unsafe URLs, stale stories and duplicate publisher links", () => {
    const articles = normalizeCheckNewsPayload({
        results: [
            story({ articles: [article({ rights: { ai_use: "disallowed" } })] }),
            story({ id: 124, permalink: "https://example.org/story/124" }),
            story({ id: 125, articles: [article({ url: "javascript:alert(1)" })] }),
            story({ id: 126, articles: [article({ rights: { ai_use: "metadata_only" } })] }),
            story({ id: 127, articles: [article({ rights: { ai_use: "unknown" } })] }),
            story({ id: 128, articles: [article({ published_at: "2026-11-01T17:00:00.000Z" })] })
        ]
    }, NOW);

    assert.equal(articles.length, 1);
    assert.equal(articles[0].storyUrl, "https://checknews.org/historia.php?id=126");
    assert.equal(articles[0].description, "");
    assert.equal(articles[0].image_url, "");
});

test("CheckNews fetch sends one JSON request with the integration header", async () => {
    let calls = 0;
    const articles = await fetchCheckNewsArticles({
        now: NOW,
        fetchImpl: async (url, options) => {
            calls++;
            assert.equal(new URL(url).searchParams.get("limit"), "100");
            assert.equal(new URL(url).searchParams.get("language"), "en");
            assert.equal(options.headers.Accept, "application/json");
            assert.equal(options.headers["X-Agent-Name"], "Worth-It-Calculator-News/1.0");
            return new Response(JSON.stringify({ results: [story()] }), {
                status: 200,
                headers: { "content-type": "application/json" }
            });
        }
    });

    assert.equal(calls, 1);
    assert.equal(articles.length, 1);
});

test("CheckNews rate-limit and network failures have sanitized stage codes", async () => {
    await assert.rejects(
        fetchCheckNewsArticles({
            now: NOW,
            fetchImpl: async () => new Response("rate limit", { status: 429 })
        }),
        /CHECKNEWS_RATE_LIMIT/
    );

    await assert.rejects(
        fetchCheckNewsArticles({
            now: NOW,
            fetchImpl: async () => {
                throw new TypeError("private transport detail");
            }
        }),
        error => {
            assert.equal(error.message, "CHECKNEWS_NETWORK_ERROR: CheckNews fetch failed (TypeError).");
            assert.equal(error.message.includes("private transport detail"), false);
            return true;
        }
    );
});

test("News endpoint uses CheckNews when GDELT rejects the shared request and exposes provider attribution", async () => {
    const { readFileSync } = await import("node:fs");
    const api = readFileSync(new URL("../functions/api/news.js", import.meta.url), "utf8");

    assert.match(api, /fetchCheckNewsArticles/);
    assert.match(api, /GDELT primary source failed/);
    assert.match(api, /CheckNews fallback failed/);
    assert.match(api, /activeNewsProvider/);
    assert.match(api, /storyUrl:\s*article\.storyUrl/);
    assert.match(api, /dateLabel:\s*article\.dateLabel\s*\|\|\s*"Seen by GDELT"/);
    assert.match(api, /CheckNews API/);
});

test("News classifies CheckNews fallback failures separately from GDELT failures", () => {
    assert.equal(
        classifyNewsRefreshError("CHECKNEWS_RATE_LIMIT: CheckNews API returned HTTP 429."),
        "CHECKNEWS_RATE_LIMIT"
    );
    assert.equal(
        classifyNewsRefreshError("CHECKNEWS_NETWORK_ERROR: CheckNews fetch failed (TypeError)."),
        "CHECKNEWS_NETWORK_ERROR"
    );
    assert.equal(
        classifyNewsRefreshError(
            "GDELT primary source failed (GDELT_RATE_LIMIT); CheckNews fallback failed (CHECKNEWS_RATE_LIMIT)."
        ),
        "CHECKNEWS_RATE_LIMIT"
    );
});
