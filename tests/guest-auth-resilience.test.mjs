import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const guest = readFileSync(new URL("../guest-mode.js", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const calls = readFileSync(new URL("../chat-enhancements.js", import.meta.url), "utf8");
const community = readFileSync(new URL("../community-features.js", import.meta.url), "utf8");

test("primary, MFA, and recovery Supabase clients use the same retry-aware Auth fetch", () => {
    assert.match(app, /const worthItSupabaseFetch =/);
    assert.match(app, /global:\s*\{\s*fetch:\s*worthItSupabaseFetch\s*\}/);
    assert.equal((app.match(/fetch:\s*worthItSupabaseFetch/g) || []).length, 3);
});

test("temporary Auth failures remain distinct from a confirmed guest sign-out", () => {
    assert.match(guest, /Number\(window\.worthItAuthRetryAfter \|\| 0\) > Date\.now\(\)/);
    assert.match(guest, /if \(user === null\) \{[\s\S]*?showAuthUnavailableNotice\(\)/);
    assert.match(guest, /if \(user === false\) return denyGuestAction\(reason\)/);
    assert.match(guest, /A temporary Auth\/SSL outage is not a guest sign-out/);
    assert.match(guest, /CalcaInfo account services are temporarily unavailable/);
});

test("the Auth guard is loaded after supabase-js but before app initialization", () => {
    const sdk = html.indexOf("supabase-js@2.117.1");
    const guard = html.indexOf("auth-network-guard.js");
    const appScript = html.indexOf("app.js?v=");
    assert.ok(sdk >= 0 && guard > sdk && appScript > guard);
    assert.match(html, /app\.js\?[^"]*auth-refresh-circuit-breaker=20261210a/);
    assert.match(html, /guest-mode\.js\?[^"]*auth-resilience=20261210a/);
    assert.match(html, /chat-enhancements\.js\?[^"]*auth-poll-cooldown=20261210a/);
});

test("incoming call polling pauses while the shared Auth refresh cooldown is active", () => {
    assert.match(calls, /if \(Number\(window\.worthItAuthRetryAfter \|\| 0\) > Date\.now\(\)\) return/);
});

test("the page becomes visible within 12 seconds if Supabase Auth cannot finish theme hydration", () => {
    const start = community.indexOf("async function hydrateInitialThemeBeforePaint()");
    const end = community.indexOf("async function saveCustomTheme()", start);
    const hydrate = community.slice(start, end);
    assert.ok(start >= 0 && end > start, "initial theme hydration is present");
    assert.match(hydrate, /initialThemeHydrationFailsafe=window\.setTimeout\(/);
    assert.match(hydrate, /themeRequest\+=1/);
    assert.match(hydrate, /applyTheme\(resetPending\?DEFAULT_THEME:\(bootstrapTheme\|\|DEFAULT_THEME\)\)/);
    assert.match(hydrate, /releaseInitialThemeCover\(\)/);
    assert.match(hydrate, /\},12000\)/);
});

test("the main navigation toggle remains usable without Supabase Auth", () => {
    const start = app.indexOf("function setExploreMenuOpen(isOpen)");
    const end = app.indexOf("window.toggleMenu = toggleMenu;", start);
    const toggle = app.slice(start, end);
    assert.ok(start >= 0 && end > start, "navigation toggle function exists");
    assert.match(toggle, /navLinks\.classList\.toggle\("open", isOpen\)/);
    assert.doesNotMatch(toggle, /supabaseClient|worthItAuthReady|\.auth\b/);
    assert.doesNotMatch(guest, /guardFunction\(["']toggleMenu["']/);
});
