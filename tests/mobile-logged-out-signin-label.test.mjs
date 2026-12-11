import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

const authUiStart = app.indexOf("function updateAuthUI(user)");
const authUiEnd = app.indexOf("/* =========================================================\nEMAIL / PASSWORD AUTH", authUiStart);
const authUi = app.slice(authUiStart, authUiEnd);
const mobileRuleStart = css.lastIndexOf("MOBILE — LOGGED-OUT SIGN-IN LABEL AND HEADER SPACE");
const mobileRuleEnd = css.indexOf("\n/*", mobileRuleStart + 1);
const mobileRule = css.slice(mobileRuleStart, mobileRuleEnd < 0 ? css.length : mobileRuleEnd);

test("phone header adds Sign in only after auth confirms the logged-out button is visible", () => {
    assert.ok(mobileRuleStart >= 0, "the mobile sign-in layout rule exists");
    const rule = mobileRule;

    assert.ok(rule.includes("@media (max-width: 700px)"), "the change is phone-only");
    assert.ok(rule.includes(':has(> #authBtn[style*="display: inline-flex"])'), "only the JS-confirmed visible sign-in button triggers the layout");
    assert.ok(rule.includes("#authBtn::after"), "the label bypasses the older CSS rule hiding auth-label spans");
    assert.ok(rule.includes('content: "Sign in" !important;'), "the button gains the Sign in text");
    assert.ok(rule.includes("width: 80px !important;"), "the button is widened for the icon and label");
    assert.ok(rule.includes("width: 76px !important;"), "narrow phones use a slightly smaller width");
    assert.ok(rule.includes(".nav-top-row .nav-actions"), "the right-aligned action group expands and moves Search/AI Chat left");
    assert.match(html, /id="worthItUserSearchBtn"/);
    assert.match(html, /class="ai-chat-nav-btn"/);
    assert.match(html, /<span id="authIcon">🔐<\/span>/);
    assert.match(html, /id="authBtn"/);
});

test("signed-in users retain the profile avatar and desktop remains outside the mobile override", () => {
    assert.match(authUi, /if\s*\(\s*user\s*\)[\s\S]*?btn\.style\.display\s*=\s*"none"[\s\S]*?profileBtn\.style\.display\s*=\s*"inline-flex"/);
    assert.match(authUi, /else\s*\{[\s\S]*?btn\.style\.display\s*=\s*"inline-flex"[\s\S]*?profileBtn\.style\.display\s*=\s*"none"/);
    assert.doesNotMatch(mobileRule, /@media \(min-width/);
});
