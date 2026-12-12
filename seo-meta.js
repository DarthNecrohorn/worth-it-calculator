import { getSeoRoute, SITE_NAME } from "./seo-routes.mjs";

function upsertMeta(attribute, key, content) {
    const selector = "meta[" + attribute + "]";
    const element = Array.from(document.head.querySelectorAll(selector))
        .find((item) => item.getAttribute(attribute) === key);
    const meta = element || document.createElement("meta");
    if (!element) {
        meta.setAttribute(attribute, key);
        document.head.appendChild(meta);
    }
    meta.setAttribute("content", String(content));
}

function getCanonicalOrigin() {
    const canonical = document.head.querySelector('link[rel="canonical"]');
    try {
        return canonical ? new URL(canonical.href).origin : window.location.origin;
    } catch (_) {
        return window.location.origin;
    }
}

function updateStructuredData(route, canonicalUrl, origin) {
    const schema = {
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": route.title,
        "url": canonicalUrl,
        "description": route.description,
        "isPartOf": {
            "@type": "WebSite",
            "name": SITE_NAME,
            "url": origin + "/"
        }
    };
    let script = document.head.querySelector('script[type="application/ld+json"]');
    if (!script) {
        script = document.createElement("script");
        script.type = "application/ld+json";
        document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(schema);
}

function updateSeoForCurrentRoute() {
    const route = getSeoRoute(window.location.pathname);
    if (!route || !document.head) return;

    const origin = getCanonicalOrigin();
    const canonicalPath = route.canonicalPath || route.path;
    const canonicalUrl = origin + (canonicalPath === "/" ? "/" : canonicalPath);

    document.title = route.title;
    upsertMeta("name", "description", route.description);

    const robots = document.head.querySelector('meta[name="robots"]');
    if (!robots || !/noindex/i.test(robots.content || "")) {
        upsertMeta("name", "robots", "index,follow,max-image-preview:large");
    }

    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
        canonical = document.createElement("link");
        canonical.rel = "canonical";
        document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    upsertMeta("property", "og:type", "website");
    upsertMeta("property", "og:site_name", SITE_NAME);
    upsertMeta("property", "og:title", route.title);
    upsertMeta("property", "og:description", route.description);
    upsertMeta("property", "og:url", canonicalUrl);
    upsertMeta("name", "twitter:card", "summary");
    upsertMeta("name", "twitter:title", route.title);
    upsertMeta("name", "twitter:description", route.description);
    updateStructuredData(route, canonicalUrl, origin);
}

const originalPushState = window.history.pushState;
window.history.pushState = function (...args) {
    const result = originalPushState.apply(this, args);
    updateSeoForCurrentRoute();
    return result;
};

const originalReplaceState = window.history.replaceState;
window.history.replaceState = function (...args) {
    const result = originalReplaceState.apply(this, args);
    updateSeoForCurrentRoute();
    return result;
};

window.addEventListener("popstate", updateSeoForCurrentRoute);
window.addEventListener("pageshow", updateSeoForCurrentRoute);
updateSeoForCurrentRoute();
