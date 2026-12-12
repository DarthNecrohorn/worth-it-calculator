import { createSitemapResponse } from "./lib/seo-sitemap.mjs";

export async function onRequest(context) {
    const method = context.request.method;
    if (method !== "GET" && method !== "HEAD") {
        return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    const response = createSitemapResponse(context.request, context.env || {});
    return method === "HEAD"
        ? new Response(null, { status: response.status, statusText: response.statusText, headers: response.headers })
        : response;
}
