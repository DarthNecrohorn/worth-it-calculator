import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const guest = readFileSync(new URL("../guest-mode.js", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

test("a late authenticated session always closes a signup modal opened during route hydration", () => {
    const start = guest.indexOf("function setAuthState(user, eventName)");
    const end = guest.indexOf("function showAuthUnavailableNotice()", start);
    const block = guest.slice(start, end);
    assert.ok(start >= 0 && end > start);
    assert.match(block, /if \(isAuthenticated\) \{[\s\S]*?if \(isSignupModalOpen\(\)[\s\S]*?closeAuthModal\(true\)/);
    assert.doesNotMatch(block, /autoPromptActive && isSignupModalOpen/);
});

test("the central auth modal refuses registration after an authenticated session is resolved", () => {
    const start = app.indexOf("function openAuthModal(mode = \"signin\")");
    const end = app.indexOf("function closeAuthModal(force)", start);
    const block = app.slice(start, end);
    assert.ok(start >= 0 && end > start);
    assert.match(block, /mode === "signup"[\s\S]*?window\.worthItAuthStateResolved[\s\S]*?window\.worthItCurrentAuthUser[\s\S]*?return;/);
});


test("email signup confirmation redirects back to the exact current Preview origin", () => {
    const signupStart = app.indexOf('} else if (authModalMode === "signup") {');
    const signupEnd = app.indexOf('} else if (authModalMode === "reset") {', signupStart);
    assert.ok(signupStart >= 0 && signupEnd > signupStart, "signup flow is present");
    const signup = app.slice(signupStart, signupEnd);
    assert.match(
        signup,
        /emailRedirectTo:\s*window\.location\.origin\s*\+\s*["']\/["']/,
        "confirmation must return to the Preview host that initiated registration"
    );
    assert.doesNotMatch(
        signup,
        /emailRedirectTo:\s*["']https?:\/\//,
        "signup must not hardcode the production hostname"
    );
});

test("confirmed signup clears the one-time callback fragment and requires a fresh sign-in", () => {
    const start = app.indexOf("function handleEmailConfirmationLanding(event, session)");
    const end = app.indexOf("window.supabaseClient.auth.onAuthStateChange", start);
    assert.ok(start >= 0 && end > start, "email confirmation landing handler is present");
    const handler = app.slice(start, end);
    assert.match(handler, /callbackParams\.get\("type"\) !== "signup"/);
    assert.match(handler, /window\.history\.replaceState\([\s\S]*?window\.location\.pathname \+ window\.location\.search/);
    assert.match(handler, /window\.supabaseClient\.auth\.signOut\(\{\s*scope:\s*"local"\s*\}\)/);
    assert.match(handler, /openAuthModal\("signin"\)/);
    assert.match(handler, /Your email has been successfully confirmed/);
});
