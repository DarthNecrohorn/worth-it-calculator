import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");

const authUiStart = app.indexOf("function updateAuthUI(user)");
const authUiEnd = app.indexOf("/* =========================================================\nEMAIL / PASSWORD AUTH", authUiStart);
const authUi = app.slice(authUiStart, authUiEnd);

test("phone header shows Sign in only in the resolved signed-out auth state", () => {
    assert.match(authUi, /document\.documentElement\.classList\.toggle\(\s*"worth-it-auth-signed-out",\s*!currentAuthUser\s*\)/);

    const ruleStart = css.lastIndexOf("MOBILE — SHOW SIGN-IN LABEL FOR LOGGED-OUT PHONE USERS — AUTH STATE CLASS");
    assert.ok(ruleStart >= 0, "the auth-state-driven mobile header rule exists");
    const rule = css.slice(ruleStart);

    assert.ok(rule.includes("@media (max-width: 700px)"), "the change is restricted to phone/mobile width");
    assert.ok(rule.includes("html.worth-it-auth-signed-out #authBtn .auth-label"), "only the signed-out state reveals the label");
    assert.ok(rule.includes("display: inline !important;"), "the existing Sign in label is shown");
    assert.ok(rule.includes("width: max-content !important;"), "the button can expand to fit the text");
    assert.ok(rule.includes("@media (max-width: 380px)"), "narrow phones keep a smaller compact button");
    assert.ok(html.includes('<span id="authIcon">🔐</span>'));
    assert.ok(html.includes('<span class="auth-label" id="authLabel">Sign in</span>'));
});

test("signed-in auth state removes the signed-out class and keeps the profile avatar", () => {
    assert.match(authUi, /if\s*\(\s*user\s*\)[\s\S]*?btn\.style\.display\s*=\s*"none"[\s\S]*?profileBtn\.style\.display\s*=\s*"inline-flex"/);
    assert.match(authUi, /else\s*\{[\s\S]*?btn\.style\.display\s*=\s*"inline-flex"[\s\S]*?profileBtn\.style\.display\s*=\s*"none"/);
    assert.match(authUi, /document\.documentElement\.classList\.toggle\(\s*"worth-it-auth-signed-out",\s*!currentAuthUser\s*\)/);
});
