import { isWorthItAdminRequest, adminRequiredResponse } from "../lib/admin-auth.js";
import { buildGdeltDocRequestUrl, fetchGdeltDocArticles } from "../lib/news-gdelt.js";

export async function onRequestGet(context) {
    if (!await isWorthItAdminRequest(context)) {
        return adminRequiredResponse();
    }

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

        return Response.json({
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
        });
    } catch (error) {
        return Response.json({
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
            status: 502,
            headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store"
            }
        });
    }
}
