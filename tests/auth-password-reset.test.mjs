import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost, onRequestOptions } from "../functions/api/auth-password-reset.js";

function makeDb() {
    const rows = new Map();
    return {
        rows,
        prepare(sql) {
            let values = [];
            return {
                bind(...args) { values = args; return this; },
                async run() {
                    if (sql.startsWith("CREATE TABLE")) return { meta: { changes: 0 } };
                    if (sql.startsWith("INSERT INTO worth_it_password_reset_limits")) {
                        const [key, now, cutoff] = values;
                        const old = rows.get(key);
                        if (!old || old <= cutoff) {
                            rows.set(key, now);
                            return { meta: { changes: 1 } };
                        }
                        return { meta: { changes: 0 } };
                    }
                    if (sql.startsWith("DELETE FROM worth_it_password_reset_limits WHERE requested_at")) {
                        const [cutoff] = values;
                        for (const [key, requestedAt] of rows.entries()) {
                            if (requestedAt <= cutoff) rows.delete(key);
                        }
                        return { meta: { changes: 1 } };
                    }
                    if (sql.startsWith("DELETE FROM worth_it_password_reset_limits WHERE email_hash")) {
                        const [key, requestedAt] = values;
                        if (rows.get(key) === requestedAt) rows.delete(key);
                        return { meta: { changes: 1 } };
                    }
                    throw new Error("Unexpected SQL in test: " + sql);
                }
            };
        }
    };
}

function makeContext({ email = "Person@Example.com", origin = "https://calcainfo.com", db = makeDb(), fetchImpl } = {}) {
    const request = new Request("https://calcainfo.com/api/auth-password-reset", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Origin": origin,
            "CF-Connecting-IP": "203.0.113.10"
        },
        body: JSON.stringify({ email, captchaToken: "turnstile-test-token" })
    });
    return {
        request,
        env: {
            SUPABASE_URL: "https://example.supabase.co",
            SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_key_12345678901234567890",
            SUPABASE_SECRET_KEY: "server-only-test-secret",
            DB: db
        },
        fetch: fetchImpl,
        db
    };
}

test("password reset endpoint sends a generic response and passes Turnstile to Supabase", async () => {
    const db = makeDb();
    let captured;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
        captured = { url: String(url), init };
        return new Response(null, { status: 200 });
    };
    try {
        const response = await onRequestPost(makeContext({ db }));
        assert.equal(response.status, 200);
        const payload = await response.json();
        assert.equal(payload.success, true);
        assert.match(payload.message, /If an account exists/);
        assert.match(captured.url, /\/auth\/v1\/recover\?redirect_to=/);
        const body = JSON.parse(captured.init.body);
        assert.equal(body.email, "person@example.com");
        assert.equal(body.gotrue_meta_security.captcha_token, "turnstile-test-token");
        assert.equal(captured.init.headers.apikey, "sb_publishable_test_key_12345678901234567890");
        assert.equal([...db.rows.keys()][0].length, 64);
        assert.doesNotMatch([...db.rows.keys()][0], /person|example/i);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test("password reset is limited to one request per normalized email per 60 minutes", async () => {
    const db = makeDb();
    const originalFetch = globalThis.fetch;
    let sends = 0;
    globalThis.fetch = async () => {
        sends += 1;
        return new Response(null, { status: 200 });
    };
    try {
        const first = await onRequestPost(makeContext({ db, email: "Person@Example.com" }));
        const second = await onRequestPost(makeContext({ db, email: " person@example.com " }));
        assert.equal(first.status, 200);
        assert.equal(second.status, 200);
        assert.equal(sends, 1);
        const firstPayload = await first.json();
        const secondPayload = await second.json();
        assert.deepEqual(secondPayload, firstPayload);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test("failed upstream requests release the cooldown for a legitimate retry", async () => {
    const db = makeDb();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response("temporary error", { status: 503 });
    try {
        const response = await onRequestPost(makeContext({ db }));
        assert.equal(response.status, 503);
        assert.equal(db.rows.size, 0);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test("password reset endpoint rejects unapproved origins but permits deployments without Turnstile", async () => {
    const badOrigin = await onRequestPost(makeContext({ origin: "https://attacker.example" }));
    assert.equal(badOrigin.status, 403);

    const request = new Request("https://calcainfo.com/api/auth-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Origin": "https://calcainfo.com" },
        body: JSON.stringify({ email: "person@example.com" })
    });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(null, { status: 200 });
    try {
        const withoutCaptcha = await onRequestPost({
            request,
            env: {
                SUPABASE_URL: "https://example.supabase.co",
                SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_key_12345678901234567890",
                SUPABASE_SECRET_KEY: "server-only-test-secret",
                DB: makeDb()
            }
        });
        assert.equal(withoutCaptcha.status, 200);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test("password reset preflight allows only the site and approved Pages preview origins", async () => {
    const allowed = await onRequestOptions({
        request: new Request("https://calcainfo.com/api/auth-password-reset", {
            method: "OPTIONS",
            headers: { Origin: "https://preview-branch.worth-it-calculator.pages.dev" }
        })
    });
    assert.equal(allowed.status, 204);
    assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), "https://preview-branch.worth-it-calculator.pages.dev");

    const blocked = await onRequestOptions({
        request: new Request("https://calcainfo.com/api/auth-password-reset", {
            method: "OPTIONS",
            headers: { Origin: "https://evil.example" }
        })
    });
    assert.equal(blocked.status, 403);
});

test("expired cooldown rows are cleaned before a new reservation", async () => {
    const db = makeDb();
    db.rows.set("expired-entry", Date.now() - (2 * 60 * 60 * 1000));
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => new Response(null, { status: 200 });
    try {
        const response = await onRequestPost(makeContext({ db, email: "fresh@example.com" }));
        assert.equal(response.status, 200);
        assert.equal(db.rows.has("expired-entry"), false);
        assert.equal(db.rows.size, 1);
    } finally {
        globalThis.fetch = originalFetch;
    }
});
