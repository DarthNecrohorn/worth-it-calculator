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
