export function getCanonicalOrigin(request, env = {}) {
    const requestOrigin = new URL(request.url).origin;
    const configured = String(env.SEO_CANONICAL_ORIGIN || "").trim();
    if (!configured) return requestOrigin;
    try {
        const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(configured) ? configured : "https://" + configured;
        const parsed = new URL(candidate);
        if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
            parsed.pathname !== "/" || parsed.search || parsed.hash) return requestOrigin;
        return parsed.origin;
    } catch (_) {
        return requestOrigin;
    }
}

export function isNonCanonicalRequest(request, env = {}) {
    const url = new URL(request.url);
    const canonicalOrigin = getCanonicalOrigin(request, env);
    const isPreviewPagesHost =
        url.hostname.toLowerCase().endsWith(".pages.dev") &&
        url.hostname.split(".").length > 3;
    return url.origin !== canonicalOrigin || isPreviewPagesHost;
}
