import { getSeoRoute, SITE_NAME } from "../../seo-routes.mjs";
import { getCanonicalOrigin, isNonCanonicalRequest } from "./seo-origin.mjs";

function escapeHtmlAttribute(value) {
    return String(value ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;")
        .replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function insertIntoHead(html, tag) {
    if (/<\\/head\\s*>/i.test(html)) return html.replace(/<\\/head\\s*>/i, tag + "\\n</head>");
    return tag + html;
}

function upsertMeta(html, attribute, key, content) {
    const escapedKey = String(key).replace(/[.*+?^$(){}|[\\]\\\\]/g, "\\\\$&");
    const pattern = new RegExp(
        "<meta\\\\b(?=[^>]*\\\\b" + attribute + "\\\\s*=\\\\s*[\"']" +
        escapedKey + "[\"'])[^>]*>",
        "i"
    );
    const tag = '<meta ' + attribute + '="' + escapeHtmlAttribute(key) +
        '" content="' + escapeHtmlAttribute(content) + '">';
    return pattern.test(html) ? html.replace(pattern, tag) : insertIntoHead(html, tag);
}

function upsertCanonical(html, canonicalUrl) {
    const pattern = /<link\\\\b(?=[^>]*\\\\brel\\\\s*=\\\\s*["']canonical["'])[^>]*>/i;
    const tag = '<link rel="canonical" href="' + escapeHtmlAttribute(canonicalUrl) + '">';
    return pattern.test(html) ? html.replace(pattern, tag) : insertIntoHead(html, tag);
}

function upsertTitle(html, title) {
    const tag = "<title>" + escapeHtmlAttribute(title) + "</title>";
    const pattern = /<title\\\\b[^>]*>[\\\\s\\\\S]*?<\\\\/title>/i;
    return pattern.test(html) ? html.replace(pattern, tag) : insertIntoHead(html, tag);
}

function upsertJsonLd(html, schema) {
    const tag = '<script type="application/ld+json">' + JSON.stringify(schema) + "</script>";
    const pattern = /<script\\\\b(?=[^>]*\\\\btype\\\\s*=\\\\s*["']application\\\\/ld\\\\+json["'])[^>]*>[\\\\s\\\\S]*?<\\\\/script>/i;
    return pattern.test(html) ? html.replace(pattern, tag) : insertIntoHead(html, tag);
}

function replacePriorCanonicalOrigin(html, canonicalOrigin) {
    const canonicalTag = html.match(/<link\\\\b(?=[^>]*\\\\brel\\\\s*=\\\\s*["']canonical["'])[^>]*>/i)?.[0];
    const href = canonicalTag?.match(/\\\\bhref\\\\s*=\\\\s*["']([^"']+)["']/i)?.[1];
    if (!href) return html;
    try {
        const priorOrigin = new URL(href).origin;
        return priorOrigin === canonicalOrigin ? html : html.split(priorOrigin).join(canonicalOrigin);
    } catch (_) {
        return html;
    }
}

export function applySeoMetadata(html, route, request, env = {}) {
    if (!route) return html;
    const canonicalOrigin = getCanonicalOrigin(request, env);
    const canonicalPath = route.canonicalPath || route.path;
    const canonicalUrl = canonicalOrigin + (canonicalPath === "/" ? "/" : canonicalPath);
    const noindex = isNonCanonicalRequest(request, env);

    let output = replacePriorCanonicalOrigin(String(html), canonicalOrigin);
    output = upsertTitle(output, route.title);
    output = upsertMeta(output, "name", "description", route.description);
    output = upsertMeta(output, "name", "robots",
        noindex ? "noindex, nofollow, noarchive" : "index,follow,max-image-preview:large");
    output = upsertCanonical(output, canonicalUrl);
    output = upsertMeta(output, "property", "og:type", "website");
    output = upsertMeta(output, "property", "og:site_name", SITE_NAME);
    output = upsertMeta(output, "property", "og:title", route.title);
    output = upsertMeta(output, "property", "og:description", route.description);
    output = upsertMeta(output, "property", "og:url", canonicalUrl);
    output = upsertMeta(output, "name", "twitter:card", "summary");
    output = upsertMeta(output, "name", "twitter:title", route.title);
    output = upsertMeta(output, "name", "twitter:description", route.description);

    const schema = {
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": route.title,
        "url": canonicalUrl,
        "description": route.description,
        "isPartOf": { "@type": "WebSite", "name": SITE_NAME, "url": canonicalOrigin + "/" }
    };
    return upsertJsonLd(output, schema);
}

export async function serveSeoPage(context) {
    const request = context.request;
    const route = getSeoRoute(new URL(request.url).pathname);
    if (!route) return context.next();

    const response = await context.next();
    const contentType = response.headers.get("content-type") || "";
    if (!response.ok || !contentType.toLowerCase().includes("text/html")) return response;

    const transformed = applySeoMetadata(
        await response.text(), route, request, context.env || {}
    );
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-md5");
    headers.delete("etag");
    headers.set("content-type", "text/html; charset=utf-8");
    if (isNonCanonicalRequest(request, context.env || {})) {
        headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    } else {
        headers.delete("X-Robots-Tag");
    }
    return new Response(transformed, {
        status: response.status, statusText: response.statusText, headers
    });
}
