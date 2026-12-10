import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../auth-network-guard.js", import.meta.url), "utf8");

function loadGuard(fetchImpl, clock = { value: 1_000_000 }) {
    const window = { location: { origin: "https://worth-it-calculator.pages.dev" } };
    const context = {
        window,
        URL,
        Date: { now: () => clock.value },
        TypeError,
        Set,
        Promise,
        Math,
        String,
        Number,
        Boolean
    };
    vm.runInNewContext(source, context, { filename: "auth-network-guard.js" });
    return { window, fetch: window.worthItCreateSupabaseFetch(fetchImpl), clock };
}

function response(status) {
    return {
        ok: status >= 200 && status < 300,
        status,
        clone() { return response(status); }
    };
}

test("auth refresh requests are coalesced while unrelated Supabase requests remain independent", async () => {
    let calls = 0;
    let resolveFetch;
    const baseFetch = () => {
        calls += 1;
        return new Promise(resolve => { resolveFetch = resolve; });
    };
    const guard = loadGuard(baseFetch);
    const refreshUrl = "https://diutcnylnubljvpezhmq.supabase.co/auth/v1/token?grant_type=refresh_token";
    const first = guard.fetch(refreshUrl, { method: "POST" });
    const second = guard.fetch(refreshUrl, { method: "POST" });
    await Promise.resolve();
    assert.equal(calls, 1);
    resolveFetch(response(200));
    const [one, two] = await Promise.all([first, second]);
    assert.equal(one.status, 200);
    assert.equal(two.status, 200);

    await guard.fetch("https://diutcnylnubljvpezhmq.supabase.co/rest/v1/profiles", { method: "GET" });
    assert.equal(calls, 2);
});

test("a transient 526 creates one shared cooldown and prevents repeated outbound refresh attempts", async () => {
    let calls = 0;
    const guard = loadGuard(async () => {
        calls += 1;
        return response(526);
    });
    const refreshUrl = "https://diutcnylnubljvpezhmq.supabase.co/auth/v1/token?grant_type=refresh_token";
    const failed = await guard.fetch(refreshUrl, { method: "POST" });
    assert.equal(failed.status, 526);
    assert.equal(guard.window.worthItAuthTransportUnavailable, true);
    assert.equal(guard.window.worthItAuthRetryAfter, guard.clock.value + 30_000);

    await assert.rejects(guard.fetch(refreshUrl, { method: "POST" }), /temporarily paused/);
    assert.equal(calls, 1);
});

test("a successful refresh clears the transport cooldown", async () => {
    let calls = 0;
    const guard = loadGuard(async () => {
        calls += 1;
        return response(200);
    });
    const refreshUrl = "https://diutcnylnubljvpezhmq.supabase.co/auth/v1/token?grant_type=refresh_token";
    await guard.fetch(refreshUrl, { method: "POST" });
    assert.equal(guard.window.worthItAuthTransportUnavailable, false);
    assert.equal(guard.window.worthItAuthRetryAfter, 0);
    assert.equal(calls, 1);
});

test("the guard applies only to the Supabase refresh-token endpoint", async () => {
    let calls = 0;
    const guard = loadGuard(async () => {
        calls += 1;
        return response(503);
    });
    await guard.fetch("https://diutcnylnubljvpezhmq.supabase.co/rest/v1/profiles");
    assert.equal(guard.window.worthItAuthRetryAfter, undefined);
    assert.equal(calls, 1);
});
