import { isWorthItAdminRequest, adminRequiredResponse } from "../lib/admin-auth.js";
import { buildGdeltDocRequestUrl, fetchGdeltDocArticles } from "../lib/news-gdelt.js";

export async function onRequestGet(context) {
    if (!await isWorthItAdminRequest(context)) {
        return adminRequiredResponse();
    }

    const requestUrl = new URL(context.request.url);
    const environment = String(context.env?.ENVIRONMENT || "").toLowerCase();
    const pagesBranch = String(context.env?.CF_PAGES_BRANCH || "").toLowerCase();
    const isProduction =
        requestUrl.hostname === "worth-it-calculator.pages.dev" ||
        pagesBranch === "main" ||
        environment === "production";

    if (isProduction) {
        return Response.json({
            ok: false,
            readOnly: true,
            productionNewsSystemTouched: false,
            diagnostic: "gdelt-doc-news-test",
            error: "Direct upstream News diagnostics are disabled on production. Inspect /api/news instead."
        }, {
            status: 409,
            headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store"
            }
        });
    }

    const cache = caches.default;
    const cacheKey = new Request(
        requestUrl.origin + requestUrl.pathname + "?gdelt-test-cache=v2",
        { method: "GET" }
    );
    const cachedDiagnostic = await cache.match(cacheKey);
    if (cachedDiagnostic) {
        const response = new Response(cachedDiagnostic.body, cachedDiagnostic);
        response.headers.set("X-GDELT-Diagnostic-Cache", "HIT");
        response.headers.set("Cache-Control", "no-store");
        return response;
    }

    const cacheDiagnosticResponse = response => {
        response.headers.set("X-GDELT-Diagnostic-Cache", "MISS");
        const cached = new Response(response.body, response);
        cached.headers.set("Cache-Control", "public, max-age=60, s-maxage=60");
        const write = cache.put(cacheKey, cached).catch(error => {
            console.warn("Could not cache the Preview GDELT diagnostic:", error);
        });
        if (typeof context?.waitUntil === "function") context.waitUntil(write);
        else void write;
        return response;
    };

    const started = Date.now();

    try {
        const articles = await fetchGdeltDocArticles();
        const sourceDomains = new Set(
            articles
                .map(article => article.source_name)
                .filter(Boolean)
        );

        const now = Date.now();
        const fresh6h = articles.filter(article =>
            now - Date.parse(article.pubDate) <= 6 * 60 * 60 * 1000
        ).length;

        const fresh24h = articles.filter(article =>
            now - Date.parse(article.pubDate) <= 24 * 60 * 60 * 1000
        ).length;

        return cacheDiagnosticResponse(Response.json({
            ok: articles.length > 0,
            readOnly: true,
            productionNewsSystemTouched: false,
            diagnostic: "gdelt-doc-news-test",
            provider: "GDELT DOC 2.0",
            requestCount: 1,
            requestUrl: buildGdeltDocRequestUrl(),
            generatedAt: new Date().toISOString(),
            elapsedMs: Date.now() - started,
            summary: {
                returned: articles.length,
                fresh6h,
                fresh24h,
                uniqueDomains: sourceDomains.size
            },
            sample: articles.slice(0, 30).map(article => ({
                title: article.title,
                url: article.link,
                source: article.source_name,
                seenAt: article.pubDate,
                language: article.language,
                sourceCountry: article.source_country
            })),
            licensingNote: "GDELT metadata is attributed to the GDELT Project. The diagnostic does not fetch publisher article text or images."
        }, {
            status: articles.length > 0 ? 200 : 502,
            headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store"
            }
        }));
    } catch (error) {
        const retryAfterMs = Number(error?.retryAfterMs || 0);
        const headers = {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store"
        };
        if (retryAfterMs > 0) {
            headers["Retry-After"] = String(Math.max(1, Math.ceil(retryAfterMs / 1000)));
        }
        return cacheDiagnosticResponse(Response.json({
            ok: false,
            readOnly: true,
            productionNewsSystemTouched: false,
            diagnostic: "gdelt-doc-news-test",
            provider: "GDELT DOC 2.0",
            requestCount: 1,
            generatedAt: new Date().toISOString(),
            elapsedMs: Date.now() - started,
            error: error instanceof Error ? error.message : String(error)
        }, {
            status: error?.upstreamStatus === 429 ? 429 : 502,
            headers
        }));
    }
}
