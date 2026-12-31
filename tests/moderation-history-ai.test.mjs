import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onRequestPost } from "../functions/api/profile-description.js";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = read("supabase/worth-it-moderation-history.sql");
const adminPanel = read("admin-panel.js");
const ugc = read("ugc-calculators.js");
const index = read("index.html");
const css = read("feedback-admin-overlays.css");
const profileDescription = read("functions/api/profile-description.js");

function request(description) {
    return new Request("https://calcainfo.com/api/profile-description", {
        method: "POST",
        headers: {
            Origin: "https://calcainfo.com",
            Authorization: "Bearer profile-test-token",
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ description })
    });
}
function geminiResult(decision, reason) {
    return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ decision, reason }) }] } }]
    }), { status: 200 });
}
async function withFetch(mock, callback) {
    const previous = globalThis.fetch;
    globalThis.fetch = mock;
    try { return await callback(); }
    finally { globalThis.fetch = previous; }
}
function apiContext(description) {
    return {
        request: request(description),
        env: {
            SUPABASE_URL: "https://supabase.example",
            SUPABASE_PUBLISHABLE_KEY: "publishable-test",
            SUPABASE_SERVICE_ROLE_KEY: "service-test",
            GEMINI_API_KEY: "gemini-test"
        }
    };
}

test("moderation history RPC is owner-only, read-only and filter-bounded", () => {
    assert.match(migration, /admin_list_worth_it_moderation_actions/);
    assert.match(migration, /security definer/i);
    assert.match(migration, /lower\(coalesce\(auth\.jwt\(\)->>'email',''\)\) <> 'pedjasebez3545@gmail\.com'/i);
    assert.match(migration, /revoke all on function public\.admin_list_worth_it_moderation_actions[^;]+from public, anon/i);
    assert.match(migration, /grant execute on function public\.admin_list_worth_it_moderation_actions[^;]+to authenticated/i);
    assert.match(migration, /limit least\(greatest\(coalesce\(p_limit,100\),1\),200\)/i);
    assert.match(migration, /status_filter = 'all' or r\.computed_status = status_filter/i);
    assert.match(migration, /count\(\*\) over \(\)::bigint/i);
    assert.doesNotMatch(migration, /\b(insert into|update public\.worth_it_moderation_actions|delete from public\.worth_it_moderation_actions)\b/i);
});

test("Admin Panel exposes auditable moderation history and revoke retains the record", () => {
    assert.match(adminPanel, /data-admin-section="moderation-history"/);
    assert.match(adminPanel, /admin_list_worth_it_moderation_actions/);
    assert.match(adminPanel, /admin_revoke_worth_it_moderation/);
    assert.match(adminPanel, /The audit record will remain in Moderation History/);
    assert.match(adminPanel, /await loadModerationHistory\(\)/);
    assert.match(index, /admin-panel\.js\?v=[^"]*moderation-history=20261231a/);
    assert.match(index, /feedback-admin-overlays\.css\?v=[^"]*moderation-history=20261231a/);
    assert.match(css, /\.admin-moderation-history-card/);
});

test("UGC waits for primary auth hydration before its first session snapshot", () => {
    const init = ugc.slice(ugc.indexOf("async function init(){"), ugc.indexOf("window.loadWorthItUGCCatalog"));
    assert.match(init, /await primaryAuthReady/);
    assert.ok(init.indexOf("await primaryAuthReady") < init.indexOf("await getSession()"));
    assert.match(init, /resolveWorthItUGCReady\(\{userId:state\.userId\}\)/);
});

test("profile descriptions call Gemini before saving and fail closed", () => {
    assert.match(profileDescription, /moderateProfileDescription\(config, description\)/);
    assert.match(profileDescription, /PROFILE_DESCRIPTION_MODERATION_UNAVAILABLE/);
    assert.match(profileDescription, /The description was not saved/);
    assert.match(profileDescription, /untrusted user content/);
});

test("safe profile descriptions are AI-approved before the database save", async () => {
    const calls = [];
    await withFetch(async (url, options = {}) => {
        const path = String(url);
        calls.push(path);
        if (path.endsWith("/auth/v1/user")) {
            return new Response(JSON.stringify({ id: "profile-user", email: "member@example.test" }), { status: 200 });
        }
        if (path.includes("/rest/v1/worth_it_profiles?")) {
            return new Response(JSON.stringify([{ description_changed_at: null }]), { status: 200 });
        }
        if (path.includes("generativelanguage.googleapis.com")) {
            assert.equal(options.headers["x-goog-api-key"], "gemini-test");
            const body = JSON.parse(options.body);
            assert.equal(body.generationConfig.temperature, 0);
            assert.match(body.contents[0].parts[0].text, /untrusted user content/i);
            return geminiResult("allow", "none");
        }
        if (path.endsWith("/rpc/update_worth_it_profile_description")) {
            return new Response(JSON.stringify({ success: true, description: "I enjoy building calculators." }), { status: 200 });
        }
        throw new Error("Unexpected request: " + path);
    }, async () => {
        const response = await onRequestPost(apiContext("I enjoy building calculators."));
        assert.equal(response.status, 200);
        assert.equal((await response.json()).success, true);
        assert.equal(calls.length, 4);
        assert.ok(calls[2].includes("generativelanguage.googleapis.com"));
        assert.ok(calls[3].endsWith("/rpc/update_worth_it_profile_description"));
    });
});

test("unsafe profile descriptions are rejected without writing to Supabase", async () => {
    let writes = 0;
    await withFetch(async url => {
        const path = String(url);
        if (path.endsWith("/auth/v1/user")) return new Response(JSON.stringify({ id: "profile-user" }), { status: 200 });
        if (path.includes("/rest/v1/worth_it_profiles?")) return new Response(JSON.stringify([{ description_changed_at: null }]), { status: 200 });
        if (path.includes("generativelanguage.googleapis.com")) return geminiResult("reject", "targeted_harassment");
        if (path.endsWith("/rpc/update_worth_it_profile_description")) {
            writes++;
            return new Response(JSON.stringify({ success: true }), { status: 200 });
        }
        throw new Error("Unexpected request: " + path);
    }, async () => {
        const response = await onRequestPost(apiContext("unsafe test text"));
        assert.equal(response.status, 422);
        assert.match((await response.json()).error, /must not target or harass/i);
        assert.equal(writes, 0);
    });
});

test("profile descriptions fail closed when Gemini moderation is unavailable", async () => {
    let writes = 0;
    await withFetch(async url => {
        const path = String(url);
        if (path.endsWith("/auth/v1/user")) return new Response(JSON.stringify({ id: "profile-user" }), { status: 200 });
        if (path.includes("/rest/v1/worth_it_profiles?")) return new Response(JSON.stringify([{ description_changed_at: null }]), { status: 200 });
        if (path.includes("generativelanguage.googleapis.com")) return new Response("provider unavailable", { status: 503 });
        if (path.endsWith("/rpc/update_worth_it_profile_description")) {
            writes++;
            return new Response(JSON.stringify({ success: true }), { status: 200 });
        }
        throw new Error("Unexpected request: " + path);
    }, async () => {
        const response = await onRequestPost(apiContext("A safe description."));
        assert.equal(response.status, 503);
        assert.match((await response.json()).error, /not saved/i);
        assert.equal(writes, 0);
    });
});

test("profile description cooldown avoids an unnecessary Gemini request", async () => {
    let geminiCalls = 0;
    let writes = 0;
    await withFetch(async url => {
        const path = String(url);
        if (path.endsWith("/auth/v1/user")) return new Response(JSON.stringify({ id: "profile-user" }), { status: 200 });
        if (path.includes("/rest/v1/worth_it_profiles?")) {
            return new Response(JSON.stringify([{ description_changed_at: new Date(Date.now() - 60000).toISOString() }]), { status: 200 });
        }
        if (path.includes("generativelanguage.googleapis.com")) {
            geminiCalls++;
            return geminiResult("allow", "none");
        }
        if (path.endsWith("/rpc/update_worth_it_profile_description")) {
            writes++;
            return new Response(JSON.stringify({ success: true }), { status: 200 });
        }
        throw new Error("Unexpected request: " + path);
    }, async () => {
        const response = await onRequestPost(apiContext("Still a safe description."));
        assert.equal(response.status, 429);
        assert.equal((await response.json()).code, "PROFILE_DESCRIPTION_COOLDOWN");
        assert.equal(geminiCalls, 0);
        assert.equal(writes, 0);
    });
});
