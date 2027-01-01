import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
    BASIC_CALCULATOR_ROUTE,
    CALCULATOR_ROUTES,
    COMMUNITY_ROUTE,
    HOME_ROUTE,
    TOOL_ROUTES,
    WEB_SHOP_ROUTE,
    getCalculatorSlugForType,
    getCalculatorTypeForSlug,
    getSeoRoute,
    getSitemapRoutes
} from "../seo-routes.mjs";
import { applySeoMetadata } from "../functions/lib/seo-response.mjs";
import { createRobotsResponse, createSitemapResponse } from "../functions/lib/seo-sitemap.mjs";

test("SEO route manifest contains all public tools and built-in calculators exactly once", () => {
    assert.equal(TOOL_ROUTES.length, 30);
    assert.equal(CALCULATOR_ROUTES.length, 50);
    assert.equal(getSitemapRoutes().length, 62);

    const paths = getSitemapRoutes().map((route) => route.path);
    assert.equal(new Set(paths).size, paths.length);
    assert.equal(getSeoRoute("/"), HOME_ROUTE);
    assert.equal(getSeoRoute("/community"), COMMUNITY_ROUTE);
    assert.equal(getSeoRoute("/web-shop"), WEB_SHOP_ROUTE);
    assert.equal(getSeoRoute("/calculators/basic-calculator"), BASIC_CALCULATOR_ROUTE);
});


test("all six legal pages are registered as indexable server-rendered SEO routes", () => {
    const legalPaths = [
        ["/terms-of-use", "Terms of Use", "Acceptance"],
        ["/community-rules", "Community Rules", "Respect Everyone"],
        ["/privacy-policy", "Privacy Policy", "What We Collect"],
        ["/cookie-storage-policy", "Cookie & Storage Policy", "Current Approach"],
        ["/affiliate-disclosure", "Affiliate Disclosure", "Affiliate Relationships"],
        ["/disclaimer", "Disclaimer", "General Information Only"]
    ];
    const legalRoutes = getSitemapRoutes().filter((route) => route.pageType === "legal");
    assert.equal(legalRoutes.length, 6);
    for (const [path, heading, marker] of legalPaths) {
        const route = getSeoRoute(path);
        assert.ok(route, path + " should resolve directly");
        assert.equal(route.pageType, "legal");
        assert.equal(route.indexable, true);
        assert.equal(route.heading, heading);
        assert.ok(route.title.endsWith("| CalcaInfo"));
        assert.ok(route.description.length >= 50);
        assert.ok(route.legalContent.includes(marker), path + " should contain its actual legal document body");
        assert.equal(legalRoutes.filter((item) => item.path === path).length, 1);
        const output = applySeoMetadata(
            "<html><head></head><body><main id=\\"app\\"><section id=\\"homePage\\"><h1>Home</h1></section></main></body></html>",
            route,
            new Request("https://calcainfo.com" + path)
        );
        assert.ok(output.includes("<title>" + route.title + "</title>"), path + " should have a unique server title");
        assert.ok(output.includes('name=\\"description\\" content=\\"' + route.description + '\\"'), path + " should have a server description");
        assert.ok(output.includes('rel=\\"canonical\\" href=\\"https://calcainfo.com' + path + '\\"'), path + " should have a canonical URL");
        assert.ok(output.includes('name=\\"robots\\" content=\\"index,follow,max-image-preview:large\\"'), path + " should be indexable");
        assert.ok(output.includes('id=\\"seoRouteContent\\"') && output.includes(route.legalContent), path + " should include the full legal body in the initial HTML");
        assert.ok(output.includes('id=\\"homePage\\" style=\\"display:none;\\"'), path + " should hide the SPA home view on the legal route");
    }
});
\ntest("Community legal footer links resolve to the existing in-app legal documents", () => {
    const community = readFileSync(new URL("../community.html", import.meta.url), "utf8");
    const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
    const legalPaths = [
        ["terms", "/terms-of-use"],
        ["community", "/community-rules"],
        ["privacy", "/privacy-policy"],
        ["cookies", "/cookie-storage-policy"],
        ["affiliate", "/affiliate-disclosure"],
        ["disclaimer", "/disclaimer"]
    ];
    const footerStart = community.indexOf('<nav class="community-legal-links"');
    const footerEnd = community.indexOf("</nav>", footerStart);
    assert.ok(footerStart >= 0 && footerEnd > footerStart, "the Community footer should contain its legal navigation");
    const footer = community.slice(footerStart, footerEnd);
    assert.ok(app.includes("const WORTH_IT_LEGAL_PATHS"), "the app should define its legal routes");
    assert.ok(app.includes("function getLegalKeyFromLocation()"), "direct legal URLs should be resolved on page load");

    for (const [key, path] of legalPaths) {
        assert.ok(app.includes(key + ': "' + path + '"'), key + " should map to its canonical legal path");
        assert.ok(footer.includes('href="' + path + '"'), key + " should be linked from the Community footer");
    }
});

test("direct legal routes update document and social metadata using the canonical site origin", () => {
    const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
    assert.ok(app.includes("function updateCalcaInfoLegalMetadata(key)"));
    assert.ok(app.includes("document.title = title"));
    assert.ok(app.includes('meta[property="og:title"]'));
    assert.ok(app.includes('meta[name="twitter:title"]'));
    assert.ok(app.includes('"https://calcainfo.com"'));
    assert.ok(app.includes("function restoreCalcaInfoLegalMetadata()"));
    assert.ok(app.includes("restoreCalcaInfoLegalMetadata();"));
});

test("all tool routes have unique titles, descriptions and canonical paths", () => {
    assert.equal(new Set(TOOL_ROUTES.map((route) => route.path)).size, 30);
    for (const route of TOOL_ROUTES) {
        assert.ok(route.title.endsWith("| CalcaInfo"), route.path);
        assert.ok(route.description.length >= 50, route.path);
        assert.equal(getSeoRoute(route.path), route);
        assert.equal(route.canonicalPath || route.path, route.path);
    }
});

test("all 30 tool SEO routes match existing HTML sections and browser tool routes", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const ui = readFileSync(new URL("../everyday-tools-ui.js", import.meta.url), "utf8");
    for (const route of TOOL_ROUTES) {
        assert.ok(html.includes('id="' + route.sectionId + '"'), route.path + " should have a real HTML section");
        assert.ok(ui.includes('"' + route.sectionId + '"'), route.path + " should map to the existing UI section");
        assert.ok(ui.includes('"' + route.path + '"'), route.path + " should remain an existing browser route");
    }
});

test("the branded Open Graph artwork is a 1200 by 630 SVG asset", () => {
    const svg = readFileSync(new URL("../og-worth-it.svg", import.meta.url), "utf8");
    assert.ok(svg.startsWith("<svg"));
    assert.ok(svg.includes('width="1200" height="630"'));
    assert.ok(svg.includes("CalcaInfo"));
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
    const ugcRoute = getSeoRoute("/calculator/ugc/00000000-0000-4000-8000-000000000001");
    assert.equal(ugcRoute.indexable, false);
    assert.equal(ugcRoute.canonicalPath, "/calculator/ugc/00000000-0000-4000-8000-000000000001");
    assert.equal(getSeoRoute("/calculator/ugc/00000000-0000-4000-8000-000000000001/").canonicalPath, ugcRoute.canonicalPath);
    assert.equal(getSeoRoute("/calculator/ugc/not-a-uuid"), null);
});

test("only calculator routes with an existing calculation implementation are indexable", () => {
    const source = readFileSync(new URL("../calculators.js", import.meta.url), "utf8");
    const appSource = readFileSync(new URL("../app.js", import.meta.url), "utf8");
    const active = CALCULATOR_ROUTES.filter((route) => route.indexable).map((route) => route.type).sort();

    assert.equal(active.length, 22);
    assert.equal(CALCULATOR_ROUTES.filter((route) => route.indexable === false).length, 28);
    assert.ok(appSource.includes('type === "cars"'), "EV vs Gas should use the separate cars app");
    for (const type of active.filter((item) => item !== "cars")) {
        assert.ok(source.includes(type + ":{"), type + " should have a generic calculator configuration");
    }
});

test("all indexable public tool and calculator routes have unique server-rendered H1 content", () => {
    const targetIds = [
        ...TOOL_ROUTES.map((route) => route.sectionId),
        "genericApp",
        "carsApp",
        "calculatorApp",
        "webShopSection"
    ];
    const sections = targetIds.map((id) =>
        '<section id="' + id + '" class="app" style="display:none;"></section>'
    ).join("");
    const html = [
        "<html><head></head><body>",
        '<section id="seoRouteContent" class="seo-route-intro" hidden></section>',
        '<main id="app"><section id="homePage"><h1>Is it really worth it?</h1></section>',
        sections,
        "</main></body></html>"
    ].join("");
    const routes = [
        ...TOOL_ROUTES,
        WEB_SHOP_ROUTE,
        BASIC_CALCULATOR_ROUTE,
        ...CALCULATOR_ROUTES.filter((route) => route.indexable)
    ];
    const headings = new Set();

    for (const route of routes) {
        const output = applySeoMetadata(
            html,
            route,
            new Request("https://worth-it.example" + route.path)
        );
        assert.ok(output.includes('<h1 id="seoRouteHeading">' + route.heading.replace(/&/g, "&amp;") + "</h1>"), route.path);
        assert.ok(output.includes('id="homePage" style="display:none;"'), route.path);
        assert.ok(!output.includes('id="seoRouteContent" class="seo-route-intro" hidden'), route.path);

        const targetId = route.sectionId || route.viewId;
        const marker = 'id="' + targetId + '"';
        const markerIndex = output.indexOf(marker);
        const tagStart = output.lastIndexOf("<", markerIndex);
        const tagEnd = output.indexOf(">", markerIndex);
        assert.ok(markerIndex >= 0 && tagEnd > tagStart, route.path);
        assert.ok(output.slice(tagStart, tagEnd).includes('style="display:block;"'), route.path);
        headings.add(route.heading);
    }
    assert.equal(headings.size, routes.length);
});

test("unimplemented calculator placeholders are noindex and omitted from the sitemap", () => {
    const route = getSeoRoute("/calculators/fuel-cost");
    const output = applySeoMetadata(
        "<html><head></head><body></body></html>",
        route,
        new Request("https://worth-it.example" + route.path)
    );
    assert.ok(output.includes('name="robots" content="noindex, nofollow, noarchive"'));
    assert.equal(getSitemapRoutes().some((item) => item.path === route.path), false);
});

test("server metadata includes canonical, Open Graph, Twitter and WebPage JSON-LD values", () => {
    const route = getSeoRoute("/tools/unit-converter");
    const request = new Request("https://worth-it.example/tools/unit-converter");
    const html = "<!doctype html><html><head><title>Old title</title><meta name=\"description\" content=\"Old description\"></head><body><main>Existing app</main></body></html>";
    const output = applySeoMetadata(html, route, request);

    assert.match(output, /<title>Unit Converter \| CalcaInfo<\/title>/);
    assert.match(output, /name="description" content="Convert length, weight, temperature/);
    assert.match(output, /rel="canonical" href="https:\/\/worth-it\.example\/tools\/unit-converter"/);
    assert.match(output, /property="og:title" content="Unit Converter \| CalcaInfo"/);
    assert.match(output, /property="og:image" content="https:\/\/worth-it\.example\/og-worth-it\.svg"/);
    assert.match(output, /property="og:image:type" content="image\/svg\+xml"/);
    assert.match(output, /name="twitter:card" content="summary_large_image"/);
    assert.match(output, /name="twitter:image" content="https:\/\/worth-it\.example\/og-worth-it\.svg"/);
    assert.match(output, /"image":"https:\/\/worth-it\.example\/og-worth-it\.svg"/);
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

test("Web Shop is server-rendered with its own canonical SEO metadata and UGC IDs stay non-indexable", () => {
    const shopFunction = readFileSync(new URL("../functions/web-shop.js", import.meta.url), "utf8");
    assert.match(shopFunction, /serveSeoPage/);
    const shopRoute = getSeoRoute("/web-shop");
    const shopHtml = [
        "<html><head></head><body>",
        '<section id="seoRouteContent" class="seo-route-intro" hidden></section>',
        '<main id="app"><section id="homePage"></section><section id="webShopSection" style="display:none;"></section></main>',
        "</body></html>"
    ].join("");
    const shopOutput = applySeoMetadata(shopHtml, shopRoute, new Request("https://worth-it.example/web-shop"));
    assert.ok(shopOutput.includes("<title>CalcaInfo Web Shop: Premium &amp; Digital Economy</title>"));
    assert.ok(shopOutput.includes('rel="canonical" href="https://worth-it.example/web-shop"'));
    assert.ok(shopOutput.includes('id="webShopSection" style="display:block;"'));
    assert.ok(shopOutput.includes("CALCAINFO · DIGITAL ECONOMY"));

    const ugcPath = "/calculator/ugc/685bb587-aa8e-4a48-aba0-3e7d33c641c5";
    const ugcRoute = getSeoRoute(ugcPath);
    const ugcOutput = applySeoMetadata("<html><head></head><body>UGC detail</body></html>", ugcRoute, new Request("https://worth-it.example" + ugcPath));
    assert.ok(ugcOutput.includes('name="robots" content="noindex, nofollow, noarchive"'));
    assert.ok(ugcOutput.includes('rel="canonical" href="https://worth-it.example' + ugcPath + '"'));
    assert.equal(getSitemapRoutes().some(route => route.path.startsWith("/calculator/ugc/")), false);
});

test("Web Shop SEO intro is cleared when navigating to a section without an SEO route", () => {
    const seoMeta = readFileSync(new URL("../seo-meta.js", import.meta.url), "utf8");
    assert.equal(getSeoRoute("/weather"), null);
    assert.match(seoMeta, /if \(!route\) \{\s*updateRouteContent\(null\);\s*return;/);
    assert.match(seoMeta, /root\.dataset\.worthItSeoRoute = route\.path/);
    assert.match(seoMeta, /delete root\.dataset\.worthItSeoRoute/);
});

test("phone Web Shop SEO intro moves only its eyebrow and H1 clear of the Home rail", () => {
    const style = readFileSync(new URL("../style.css", import.meta.url), "utf8");
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

    assert.match(style, /html\[data-worth-it-seo-route="\/web-shop"\] #seoRouteContent \.seo-route-intro-eyebrow,[\s\S]*?html\[data-worth-it-seo-route="\/web-shop"\] #seoRouteContent \.seo-route-intro-card h1\s*\{\s*margin-left:\s*calc\(var\(--worth-it-home-rail-compact,\s*72px\)\s*\+\s*38px\)/);
    assert.match(style, /html\[data-worth-it-seo-route="\/web-shop"\] #seoRouteContent \.seo-route-intro-eyebrow\s*\{\s*font-size:\s*10px/);
    assert.match(html, /style\.css\?v=[^"]*seo-route-content-web-shop-heading-20261214a/);
    assert.match(html, /seo-meta\.js\?v=seo-route-content-web-shop-isolation-20261214a/);

    const shopHeadingRules = style.slice(style.lastIndexOf("Keep the Web Shop's server-rendered SEO heading"));
    assert.doesNotMatch(shopHeadingRules, /seo-route-intro-summary\s*\{[^}]*margin-left/);
    assert.doesNotMatch(shopHeadingRules, /seo-route-intro-points\s*\{[^}]*margin-left/);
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
    assert.equal(urlCount, 62);
    assert.match(xml, /https:\/\/future-domain\.example\//);
    assert.match(xml, /https:\/\/future-domain\.example\/tools\/qr-code-generator/);
    assert.match(xml, /https:\/\/future-domain\.example\/tools\/percentage-discount-calculator/);
    assert.match(xml, /https:\/\/future-domain\.example\/tools\/unit-price-comparator/);
    assert.match(xml, /https:\/\/future-domain\.example\/tools\/stopwatch-countdown-timer/);
    assert.match(xml, /https:\/\/future-domain\.example\/tools\/aspect-ratio-calculator/);
    assert.match(xml, /https:\/\/future-domain\.example\/tools\/markdown-previewer/);
    assert.match(xml, /https:\/\/future-domain\.example\/tools\/random-list-picker/);
    assert.match(xml, /https:\/\/future-domain\.example\/calculators\/savings/);
    assert.match(xml, /https:\/\/future-domain\.example\/web-shop/);
    assert.doesNotMatch(xml, /calculators\/fuel-cost/);
    assert.doesNotMatch(xml, /calculators\/mortgage-affordability/);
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
