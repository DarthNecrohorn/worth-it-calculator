import { serveSeoPage } from "../lib/seo-response.mjs";

export async function onRequest(context) {
    return serveSeoPage(context);
}
