import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

const authUiStart = app.indexOf("function updateAuthUI(user)");
const authUiEnd = app.indexOf("/* =========================================================\nEMAIL / PASSWORD AUTH", authUiStart);
const authUi = app.slice(authUiStart, authUiEnd);

test("phone header shows the Sign in label when the user is logged out", () => {
    const ruleStart = css.lastIndexOf("MOBILE — SHOW SIGN-IN LABEL FOR LOGGED-OUT PHONE USERS");
    assert.ok(ruleStart >= 0, "the logged-out phone header rule exists");
    const rule = css.slice(ruleStart);

    assert.ok(rule.includes("@media (max-width: 700px)"), "the label is limited to the phone/mobile breakpoint");
    assert.ok(rule.includes(".auth-wrap:has(> #authBtn:not([style*=\"display: none\"]))"), "the rule only targets a visible sign-in button");
    assert.ok(rule.includes("> #authBtn > .auth-label {\n        display: inline !important;"), "the existing Sign in label is revealed");
    assert.ok(rule.includes("width: max-content !important;"), "the button and wrapper can expand to fit the label");
    assert.ok(rule.includes("@media (max-width: 380px)"), "narrow phones retain a compact control size");
    assert.ok(html.includes('<span id="authIcon">🔐</span>'));
    assert.ok(html.includes('<span class="auth-label" id="authLabel">Sign in</span>'));
});

test("signed-in users keep the existing profile avatar instead of the Sign in button", () => {
    assert.ok(authUiStart >= 0 && authUiEnd > authUiStart, "the existing auth state handler is present");
    assert.match(authUi, /if\s*\(\s*user\s*\)[\s\S]*?btn\.style\.display\s*=\s*"none"[\s\S]*?profileBtn\.style\.display\s*=\s*"inline-flex"/);
    assert.match(authUi, /else\s*\{[\s\S]*?btn\.style\.display\s*=\s*"inline-flex"[\s\S]*?profileBtn\.style\.display\s*=\s*"none"/);
});
