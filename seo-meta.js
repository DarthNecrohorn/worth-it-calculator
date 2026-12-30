import { getSeoRoute, SITE_NAME } from "./seo-routes.mjs?v=web-shop-seo-and-ugc-canonical-20261214a";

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

function isPreviewOrigin(canonicalOrigin) {
    const host = window.location.hostname.toLowerCase();
    const previewPagesHost = host.endsWith(".pages.dev") && host.split(".").length > 3;
    return window.location.origin !== canonicalOrigin || previewPagesHost;
}

function updateRouteContent(route) {
    const section = document.getElementById("seoRouteContent");
    if (!section) return;

    if (!route || !route.pageType || route.indexable !== true) {
        section.hidden = true;
        section.replaceChildren();
        return;
    }

    const card = document.createElement("div");
    card.className = "seo-route-intro-card";

    const eyebrow = document.createElement("p");
    eyebrow.className = "seo-route-intro-eyebrow";
    eyebrow.textContent = route.pageType === "tool"
        ? "CALCAINFO · PRACTICAL TOOL"
        : route.pageType === "shop"
            ? "CALCAINFO · DIGITAL ECONOMY"
            : "CALCAINFO · CALCULATOR";

    const heading = document.createElement("h1");
    heading.id = "seoRouteHeading";
    heading.textContent = route.heading || route.title;

    const summary = document.createElement("p");
    summary.className = "seo-route-intro-summary";
    summary.textContent = route.intro || route.description;

    card.append(eyebrow, heading, summary);

    const highlights = Array.isArray(route.highlights)
        ? route.highlights.filter((item) => typeof item === "string" && item.trim())
        : [];
    if (highlights.length) {
        const list = document.createElement("ul");
        list.className = "seo-route-intro-points";
        highlights.forEach((item) => {
            const li = document.createElement("li");
            li.textContent = item;
            list.appendChild(li);
        });
        card.appendChild(list);
    }

    section.replaceChildren(card);
    section.hidden = false;
}

function updateStructuredData(route, canonicalUrl, origin, socialImage) {
    const schema = {
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": route.title,
        "url": canonicalUrl,
        "description": route.description,
        "image": socialImage,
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
    const root = document.documentElement;
    if (root) {
        if (route && typeof route.path === "string") {
            root.dataset.worthItSeoRoute = route.path;
        } else {
            delete root.dataset.worthItSeoRoute;
        }
    }

    // Public SEO copy sits outside the app sections. Always clear it when
    // entering an app route that has no SEO manifest entry.
    if (!route) {
        updateRouteContent(null);
        return;
    }
    if (!document.head) return;

    const origin = getCanonicalOrigin();
    const canonicalPath = route.canonicalPath || route.path;
    const canonicalUrl = origin + (canonicalPath === "/" ? "/" : canonicalPath);
    const socialImage = origin + "/og-worth-it.svg";
    const noindex = route.indexable === false || isPreviewOrigin(origin);

    document.title = route.title;
    upsertMeta("name", "description", route.description);
    upsertMeta("name", "robots",
        noindex ? "noindex, nofollow, noarchive" : "index,follow,max-image-preview:large");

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
    upsertMeta("property", "og:image", socialImage);
    upsertMeta("property", "og:image:secure_url", socialImage);
    upsertMeta("property", "og:image:type", "image/svg+xml");
    upsertMeta("property", "og:image:width", "1200");
    upsertMeta("property", "og:image:height", "630");
    upsertMeta("property", "og:image:alt", "CalcaInfo — calculators, AI-powered insights and practical online tools");
    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", route.title);
    upsertMeta("name", "twitter:description", route.description);
    upsertMeta("name", "twitter:image", socialImage);

    updateRouteContent(route);
    updateStructuredData(route, canonicalUrl, origin, socialImage);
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
