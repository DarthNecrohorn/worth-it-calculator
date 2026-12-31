import test from "node:test";
import assert from "node:assert/strict";

import { onRequest } from "../functions/_middleware.js";

async function invoke(url, {
    method = "GET",
    enabled = true
} = {}) {
    let nextCalled = false;
    const response = await onRequest({
        request: new Request(url, { method }),
        env: {
            CALCAINFO_CANONICAL_HOST_REDIRECT: enabled ? "true" : "false"
        },
        async next() {
            nextCalled = true;
            return new Response("passed through", { status: 200 });
        }
    });

    return { response, nextCalled };
}

test("legacy Pages root redirects to the official CalcaInfo origin and preserves path and query", async () => {
    const { response, nextCalled } = await invoke(
        "https://worth-it-calculator.pages.dev/calculators/repair-vs-replace?source=legacy&ref=abc"
    );

    assert.equal(nextCalled, false);
    assert.equal(response.status, 301);
    assert.equal(
        response.headers.get("Location"),
        "https://calcainfo.com/calculators/repair-vs-replace?source=legacy&ref=abc"
    );
    assert.match(response.headers.get("Cache-Control"), /max-age=3600/);
});

test("legacy Pages root redirects the homepage", async () => {
    const { response, nextCalled } = await invoke(
        "https://worth-it-calculator.pages.dev/"
    );

    assert.equal(nextCalled, false);
    assert.equal(response.status, 301);
    assert.equal(response.headers.get("Location"), "https://calcainfo.com/");
});

test("HEAD requests use the same canonical redirect", async () => {
    const { response, nextCalled } = await invoke(
        "https://worth-it-calculator.pages.dev/community",
        { method: "HEAD" }
    );

    assert.equal(nextCalled, false);
    assert.equal(response.status, 301);
    assert.equal(response.headers.get("Location"), "https://calcainfo.com/community");
});

test("the redirect remains disabled until the production safety flag is enabled", async () => {
    const { response, nextCalled } = await invoke(
        "https://worth-it-calculator.pages.dev/",
        { enabled: false }
    );

    assert.equal(nextCalled, true);
    assert.equal(response.status, 200);
});

test("CalcaInfo custom domain is not redirected", async () => {
    const { response, nextCalled } = await invoke(
        "https://calcainfo.com/community"
    );

    assert.equal(nextCalled, true);
    assert.equal(response.status, 200);
});

test("www redirect remains owned by the existing Cloudflare zone rule", async () => {
    const { response, nextCalled } = await invoke(
        "https://www.calcainfo.com/community"
    );

    assert.equal(nextCalled, true);
    assert.equal(response.status, 200);
});

test("branch preview deployments remain available for PR testing", async () => {
    const { response, nextCalled } = await invoke(
        "https://rebrand-preview.worth-it-calculator.pages.dev/"
    );

    assert.equal(nextCalled, true);
    assert.equal(response.status, 200);
});

test("API POST and CORS preflight requests are not redirected", async () => {
    for (const method of ["POST", "OPTIONS"]) {
        const { response, nextCalled } = await invoke(
            "https://worth-it-calculator.pages.dev/api/auth-username-login",
            { method }
        );

        assert.equal(nextCalled, true, method);
        assert.equal(response.status, 200, method);
    }
});
