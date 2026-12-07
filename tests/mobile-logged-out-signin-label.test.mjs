import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

const authUiStart = app.indexOf("function updateAuthUI(user)");
const authUiEnd = app.indexOf("/* =========================================================\nEMAIL / PASSWORD AUTH", authUiStart);
const authUi = app.slice(authUiStart, authUiEnd);

test("phone header adds a visible Sign in label when the sign-in button is shown", () => {
    const ruleStart = css.lastIndexOf("MOBILE — LOGGED-OUT SIGN-IN LABEL AND HEADER SPACE");
    assert.ok(ruleStart >= 0, "the mobile sign-in layout rule exists");
    const rule = css.slice(ruleStart);

    assert.ok(rule.includes("@media (max-width: 700px)"), "the change is phone-only");
    assert.ok(rule.includes(":has(> #authBtn:not([style*=\\"display: none\\"]))"), "the rule targets only the visible logged-out auth button");
    assert.ok(rule.includes("#authBtn::after"), "the visible text does not depend on the hidden auth-label span");
    assert.ok(rule.includes('content: "Sign in" !important;'), "the button gains the Sign in text");
    assert.ok(rule.includes("width: 80px !important;"), "the button is widened for the icon and label");
    assert.ok(rule.includes("width: 76px !important;"), "narrow phones use a slightly smaller width");
    assert.ok(rule.includes(".nav-top-row .nav-actions"), "the top row controls share the adjusted flex spacing");
    assert.match(html, /id="worthItUserSearchBtn"/);
    assert.match(html, /class="ai-chat-nav-btn"/);
    assert.match(html, /<span id="authIcon">🔐<\/span>/);
    assert.match(html, /id="authBtn"/);
});

test("desktop sign-in and signed-in profile behavior remain unchanged", () => {
    assert.match(authUi, /if\s*\(\s*user\s*\)[\s\S]*?btn\.style\.display\s*=\s*"none"[\s\S]*?profileBtn\.style\.display\s*=\s*"inline-flex"/);
    assert.match(authUi, /else\s*\{[\s\S]*?btn\.style\.display\s*=\s*"inline-flex"[\s\S]*?profileBtn\.style\.display\s*=\s*"none"/);
    assert.doesNotMatch(css.slice(ruleStart), /@media \(min-width/);
});
