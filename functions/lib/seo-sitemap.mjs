import { getSitemapRoutes } from "../../seo-routes.mjs";
import { getCanonicalOrigin, isNonCanonicalRequest } from "./seo-origin.mjs";

function escapeXml(value) {
    return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function createSitemapResponse(request, env = {}) {
    const origin = getCanonicalOrigin(request, env);
    const entries = getSitemapRoutes().map((route) => {
        const path = route.canonicalPath || route.path;
        const loc = origin + (path === "/" ? "/" : path);
        return "  <url><loc>" + escapeXml(loc) + "</loc></url>";
    });
    const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...entries,
        "</urlset>"
    ].join("\\n") + "\\n";
    const headers = new Headers({
        "content-type": "application/xml; charset=utf-8",
        "cache-control": "public, max-age=300"
    });
    if (isNonCanonicalRequest(request, env)) {
        headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    }
    return new Response(xml, { status: 200, headers });
}

export function createRobotsResponse(request, env = {}) {
    const origin = getCanonicalOrigin(request, env);
    const body = [
        "User-agent: *",
        "Allow: /",
        "",
        "Sitemap: " + origin + "/sitemap.xml",
        ""
    ].join("\\n");
    const headers = new Headers({
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "public, max-age=300"
    });
    if (isNonCanonicalRequest(request, env)) {
        headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    }
    return new Response(body, { status: 200, headers });
}
