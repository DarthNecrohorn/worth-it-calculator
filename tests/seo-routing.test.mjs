import test from "node:test";
import assert from "node:assert/strict";

import {
    BASIC_CALCULATOR_ROUTE,
    CALCULATOR_ROUTES,
    COMMUNITY_ROUTE,
    HOME_ROUTE,
    TOOL_ROUTES,
    getCalculatorSlugForType,
    getCalculatorTypeForSlug,
    getSeoRoute,
    getSitemapRoutes
} from "../seo-routes.mjs";
import { applySeoMetadata } from "../functions/lib/seo-response.mjs";
import { createRobotsResponse, createSitemapResponse } from "../functions/lib/seo-sitemap.mjs";

test("SEO route manifest contains all public tools and built-in calculators exactly once", () => {
    assert.equal(TOOL_ROUTES.length, 14);
    assert.equal(CALCULATOR_ROUTES.length, 50);
    assert.equal(getSitemapRoutes().length, 67);

    const paths = getSitemapRoutes().map((route) => route.path);
    assert.equal(new Set(paths).size, paths.length);
    assert.equal(getSeoRoute("/"), HOME_ROUTE);
    assert.equal(getSeoRoute("/community"), COMMUNITY_ROUTE);
    assert.equal(getSeoRoute("/calculators/basic-calculator"), BASIC_CALCULATOR_ROUTE);
});

test("all tool routes have unique titles, descriptions and canonical paths", () => {
    assert.equal(new Set(TOOL_ROUTES.map((route) => route.path)).size, 14);
    for (const route of TOOL_ROUTES) {
        assert.ok(route.title.endsWith("| Worth It"), route.path);
        assert.ok(route.description.length >= 50, route.path);
        assert.equal(getSeoRoute(route.path), route);
        assert.equal(route.canonicalPath || route.path, route.path);
    }
});

test("all 50 readable calculator routes map to the original calculator types", () => {
    assert.equal(new Set(CALCULATOR_ROUTES.map((route) => route.type)).size, 50);
    assert.equal(new Set(CALCULATOR_ROUTES.map((route) => route.slug)).size, 50);

    CALCULATOR_ROUTES.forEach((route, index) => {
        assert.equal(getSeoRoute(route.path), route, route.path);
        assert.equal(getCalculatorTypeForSlug(route.slug), route.type);
        assert.equal(getCalculatorSlugForType(route.type), route.slug);
        assert.equal(getSeoRoute("/calculator/" + (index + 1)), route,
            "legacy route should retain the same calculator and canonical metadata");
    });
});

test("calculator route lookup normalizes trailing slashes and preserves the old basic route", () => {
    assert.equal(getSeoRoute("/tools/unit-converter/"), getSeoRoute("/tools/unit-converter"));
    assert.equal(getSeoRoute("/calculator/0"), BASIC_CALCULATOR_ROUTE);
    assert.equal(getCalculatorTypeForSlug("basic-calculator"), "basic");
    assert.equal(getCalculatorSlugForType("scientific"), "basic-calculator");
    assert.equal(getSeoRoute("/calculator/ugc/00000000-0000-4000-8000-000000000001"), null);
});

test("server metadata includes canonical, Open Graph, Twitter and WebPage JSON-LD values", () => {
    const route = getSeoRoute("/tools/unit-converter");
    const request = new Request("https://worth-it.example/tools/unit-converter");
    const html = "<!doctype html><html><head><title>Old title</title><meta name=\"description\" content=\"Old description\"></head><body><main>Existing app</main></body></html>";
    const output = applySeoMetadata(html, route, request);

    assert.match(output, /<title>Unit Converter \| Worth It<\/title>/);
    assert.match(output, /name="description" content="Convert length, weight, temperature/);
    assert.match(output, /rel="canonical" href="https:\/\/worth-it\.example\/tools\/unit-converter"/);
    assert.match(output, /property="og:title" content="Unit Converter \| Worth It"/);
    assert.match(output, /name="twitter:card" content="summary"/);
    assert.match(output, /application\/ld\+json/);
    assert.match(output, /"@type":"WebPage"/);
    assert.match(output, /<main>Existing app<\/main>/);
});

test("SEO metadata uses the configured canonical origin and keeps preview requests noindex", () => {
    const route = getSeoRoute("/tools/date-calculator");
    const env = { SEO_CANONICAL_ORIGIN: "https://future-domain.example" };
    const productionRequest = new Request("https://worth-it-calculator.pages.dev/tools/date-calculator");
    const output = applySeoMetadata("<html><head></head><body></body></html>", route, productionRequest, env);
    assert.match(output, /rel="canonical" href="https:\/\/future-domain\.example\/tools\/date-calculator"/);
    assert.match(output, /name="robots" content="noindex, nofollow, noarchive"/);

    const previewRequest = new Request("https://seo-preview.worth-it-calculator.pages.dev/tools/date-calculator");
    const previewOutput = applySeoMetadata("<html><head></head><body></body></html>", route, previewRequest);
    assert.match(previewOutput, /name="robots" content="noindex, nofollow, noarchive"/);
});

test("existing community canonical and JSON-LD origins migrate to the configured domain", () => {
    const html = [
        "<html><head>",
        '<link rel="canonical" href="https://old-project.pages.dev/community">',
        '<script type="application/ld+json">{"url":"https://old-project.pages.dev/community"}</script>',
        "</head><body>Community</body></html>"
    ].join("");
    const request = new Request("https://future-domain.example/community");
    const output = applySeoMetadata(html, COMMUNITY_ROUTE, request);
    assert.match(output, /rel="canonical" href="https:\/\/future-domain\.example\/community"/);
    assert.match(output, /"url":"https:\/\/future-domain\.example\/community"/);
    assert.doesNotMatch(output, /old-project\.pages\.dev/);
});

test("generated sitemap contains all public canonical routes on the configured origin", async () => {
    const request = new Request("https://worth-it-calculator.pages.dev/sitemap.xml");
    const response = createSitemapResponse(request, {
        SEO_CANONICAL_ORIGIN: "https://future-domain.example"
    });
    const xml = await response.text();
    const urlCount = (xml.match(/<url>/g) || []).length;

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /application\/xml/);
    assert.match(response.headers.get("X-Robots-Tag"), /noindex, nofollow, noarchive/);
    assert.equal(urlCount, 67);
    assert.match(xml, /https:\/\/future-domain\.example\//);
    assert.match(xml, /https:\/\/future-domain\.example\/tools\/qr-code-generator/);
    assert.match(xml, /https:\/\/future-domain\.example\/calculators\/mortgage-affordability/);
    assert.doesNotMatch(xml, /pages\.dev/);
});

test("generated robots.txt points to the configured sitemap origin", async () => {
    const request = new Request("https://worth-it-calculator.pages.dev/robots.txt");
    const response = createRobotsResponse(request, {
        SEO_CANONICAL_ORIGIN: "https://future-domain.example"
    });
    const body = await response.text();

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/plain/);
    assert.match(response.headers.get("X-Robots-Tag"), /noindex, nofollow, noarchive/);
    assert.match(body, /User-agent: \*/);
    assert.match(body, /Allow: \/\n/);
    assert.match(body, /Sitemap: https:\/\/future-domain\.example\/sitemap\.xml/);
});
