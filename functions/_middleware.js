import { getSeoRoute } from "../seo-routes.mjs";
import { serveSeoPage } from "./lib/seo-response.mjs";

const LEGACY_PRODUCTION_HOST = "worth-it-calculator.pages.dev";
const CANONICAL_ORIGIN = "https://calcainfo.com";
const REDIRECT_FLAG = "CALCAINFO_CANONICAL_HOST_REDIRECT";

function isRedirectEnabled(env) {
    return String(env?.[REDIRECT_FLAG] || "").trim().toLowerCase() === "true";
}

/**
 * Optional canonical-host redirect.
 *
 * Enable only after sign-in on calcainfo.com has been verified:
 * set CALCAINFO_CANONICAL_HOST_REDIRECT=true in the Cloudflare Pages
 * Production environment and redeploy.
 *
 * The exact-host comparison deliberately leaves branch preview deployments
 * such as preview.<project>.pages.dev untouched.
 */
export async function onRequest(context) {
    const request = context.request;
    const url = new URL(request.url);

    if (
        !isRedirectEnabled(context.env) ||
        url.hostname.toLowerCase() !== LEGACY_PRODUCTION_HOST ||
        !["GET", "HEAD"].includes(request.method.toUpperCase())
    ) {
        const seoRoute = getSeoRoute(url.pathname);
        if (seoRoute?.pageType === "legal") {
            return serveSeoPage(context);
        }
        return context.next();
    }

    const destination = new URL(
        url.pathname + url.search,
        CANONICAL_ORIGIN
    );

    return new Response(null, {
        status: 301,
        headers: {
            Location: destination.toString(),
            "Cache-Control": "public, max-age=3600"
        }
    });
}
