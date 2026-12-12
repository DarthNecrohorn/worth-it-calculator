import { getSeoRoute, SITE_NAME } from "../../seo-routes.mjs";
import { getCanonicalOrigin, isNonCanonicalRequest } from "./seo-origin.mjs";

function escapeHtml(value) {
    return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
        .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function escapeHtmlAttribute(value) {
    return escapeHtml(value);
}

function insertIntoHead(html, tag) {
    if (/<\/head\s*>/i.test(html)) return html.replace(/<\/head\s*>/i, tag + "\n</head>");
    return tag + html;
}

function upsertMeta(html, attribute, key, content) {
    const pattern = new RegExp(
        "<meta\\b(?=[^>]*\\b" + attribute + "\\s*=\\s*[\"']" + key + "[\"'])[^>]*>",
        "i"
    );
    const tag = '<meta ' + attribute + '="' + escapeHtmlAttribute(key) +
        '" content="' + escapeHtmlAttribute(content) + '">';
    return pattern.test(html) ? html.replace(pattern, tag) : insertIntoHead(html, tag);
}

function upsertCanonical(html, canonicalUrl) {
    const pattern = /<link\b(?=[^>]*\brel\s*=\s*["']canonical["'])[^>]*>/i;
    const tag = '<link rel="canonical" href="' + escapeHtmlAttribute(canonicalUrl) + '">';
    return pattern.test(html) ? html.replace(pattern, tag) : insertIntoHead(html, tag);
}

function upsertTitle(html, title) {
    const tag = "<title>" + escapeHtmlAttribute(title) + "</title>";
    const pattern = /<title\b[^>]*>[\s\S]*?<\/title>/i;
    return pattern.test(html) ? html.replace(pattern, tag) : insertIntoHead(html, tag);
}

function upsertJsonLd(html, schema) {
    const tag = '<script type="application/ld+json">' + JSON.stringify(schema) + "</script>";
    const pattern = /<script\b(?=[^>]*\btype\s*=\s*["']application\/ld\+json["'])[^>]*>[\s\S]*?<\/script>/i;
    return pattern.test(html) ? html.replace(pattern, tag) : insertIntoHead(html, tag);
}

function replacePriorCanonicalOrigin(html, canonicalOrigin) {
    const canonicalTag = html.match(/<link\b(?=[^>]*\brel\s*=\s*["']canonical["'])[^>]*>/i)?.[0];
    const href = canonicalTag?.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!href) return html;
    try {
        const priorOrigin = new URL(href).origin;
        return priorOrigin === canonicalOrigin ? html : html.split(priorOrigin).join(canonicalOrigin);
    } catch (_) {
        return html;
    }
}

function renderSeoRouteContent(route) {
    if (!route || !route.pageType || route.indexable !== true) return "";
    const heading = route.heading || route.title;
    const eyebrow = route.pageType === "tool" ? "WORTH IT · PRACTICAL TOOL" : "WORTH IT · CALCULATOR";
    const highlights = Array.isArray(route.highlights)
        ? route.highlights.filter((item) => typeof item === "string" && item.trim())
        : [];
    const list = highlights.length
        ? '<ul class="seo-route-intro-points">' + highlights.map((item) => "<li>" + escapeHtml(item) + "</li>").join("") + "</ul>"
        : "";
    return [
        '<section id="seoRouteContent" class="seo-route-intro" aria-labelledby="seoRouteHeading">',
        '<div class="seo-route-intro-card">',
        '<p class="seo-route-intro-eyebrow">' + eyebrow + "</p>",
        '<h1 id="seoRouteHeading">' + escapeHtml(heading) + "</h1>",
        '<p class="seo-route-intro-summary">' + escapeHtml(route.intro || route.description) + "</p>",
        list,
        "</div>",
        "</section>"
    ].join("");
}

function setElementDisplay(html, id, display) {
    const marker = 'id="' + id + '"';
    const markerIndex = html.indexOf(marker);
    if (markerIndex < 0) return html;
    const tagStart = html.lastIndexOf("<", markerIndex);
    const tagEnd = html.indexOf(">", markerIndex);
    if (tagStart < 0 || tagEnd < 0) return html;

    const tag = html.slice(tagStart, tagEnd + 1);
    const styleMatch = tag.match(/\bstyle\s*=\s*(["'])(.*?)\1/i);
    const styles = styleMatch ? styleMatch[2] : "";
    const cleaned = styles
        .replace(/(?:^|;)\s*display\s*:\s*[^;]+;?/ig, "")
        .replace(/^;|;$/g, "")
        .trim();
    const nextStyle = (cleaned ? cleaned + "; " : "") + "display:" + display + ";";
    const nextTag = styleMatch
        ? tag.replace(styleMatch[0], 'style="' + escapeHtmlAttribute(nextStyle) + '"')
        : tag.replace(/>$/, ' style="' + escapeHtmlAttribute(nextStyle) + '">');
    return html.slice(0, tagStart) + nextTag + html.slice(tagEnd + 1);
}

function upsertSeoRouteContent(html, route) {");
    const pattern = new RegExp(
        "<([a-z][a-z0-9:-]*)\\b(?=[^>]*\\bid\\s*=\\s*[\"']" + escapedId + "[\"'])[^>]*>",
        "i"
    );
    return html.replace(pattern, (tag) => {
        const styleMatch = tag.match(/\bstyle\s*=\s*(["'])(.*?)\1/i);
        const styles = styleMatch ? styleMatch[2] : "";
        const cleaned = styles
            .replace(/(?:^|;)\s*display\s*:\s*[^;]+;?/ig, "")
            .replace(/^;|;$/g, "")
            .trim();
        const nextStyle = (cleaned ? cleaned + "; " : "") + "display:" + display + ";";
        if (styleMatch) {
            return tag.replace(styleMatch[0], 'style="' + escapeHtmlAttribute(nextStyle) + '"');
        }
        return tag.replace(/>$/, ' style="' + escapeHtmlAttribute(nextStyle) + '">');
    });
}

function upsertSeoRouteContent(html, route) {
    const rendered = renderSeoRouteContent(route);
    const placeholder = /<section\b(?=[^>]*\bid\s*=\s*["']seoRouteContent["'])[^>]*>[\s\S]*?<\/section>/i;
    if (placeholder.test(html)) {
        return html.replace(placeholder, rendered ||
            '<section id="seoRouteContent" class="seo-route-intro" hidden aria-labelledby="seoRouteHeading"></section>');
    }
    if (!rendered) return html;
    const appStart = html.indexOf('<main id="app">');
    return appStart >= 0
        ? html.slice(0, appStart) + rendered + "\n" + html.slice(appStart)
        : html.replace(/<body\b[^>]*>/i, (tag) => tag + rendered);
}

export function applySeoMetadata(html, route, request, env = {}) {
    if (!route) return html;
    const canonicalOrigin = getCanonicalOrigin(request, env);
    const canonicalPath = route.canonicalPath || route.path;
    const canonicalUrl = canonicalOrigin + (canonicalPath === "/" ? "/" : canonicalPath);
    const noindex = isNonCanonicalRequest(request, env) || route.indexable === false;
    const socialImage = canonicalOrigin + "/og-worth-it.svg";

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
    output = upsertMeta(output, "property", "og:image", socialImage);
    output = upsertMeta(output, "property", "og:image:secure_url", socialImage);
    output = upsertMeta(output, "property", "og:image:type", "image/svg+xml");
    output = upsertMeta(output, "property", "og:image:width", "1200");
    output = upsertMeta(output, "property", "og:image:height", "630");
    output = upsertMeta(output, "property", "og:image:alt", "Worth It — smart calculators and practical online tools");
    output = upsertMeta(output, "name", "twitter:card", "summary_large_image");
    output = upsertMeta(output, "name", "twitter:title", route.title);
    output = upsertMeta(output, "name", "twitter:description", route.description);
    output = upsertMeta(output, "name", "twitter:image", socialImage);
    output = upsertSeoRouteContent(output, route);
    if (route.pageType && route.indexable === true) {
        output = setElementDisplay(output, "homePage", "none");
        if (route.pageType === "tool" && route.sectionId) {
            output = setElementDisplay(output, route.sectionId, "block");
        } else if (route.pageType === "calculator" && route.viewId) {
            output = setElementDisplay(output, route.viewId, "block");
        }
    }

    const schema = {
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": route.title,
        "url": canonicalUrl,
        "description": route.description,
        "image": socialImage,
        "isPartOf": { "@type": "WebSite", "name": SITE_NAME, "url": canonicalOrigin + "/" }
    };
    output = upsertJsonLd(output, schema);
    return output;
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
    if (isNonCanonicalRequest(request, context.env || {}) || route.indexable === false) {
        headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    } else {
        headers.delete("X-Robots-Tag");
    }
    return new Response(transformed, {
        status: response.status, statusText: response.statusText, headers
    });
}
