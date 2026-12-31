import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const themeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");

test("profile visibility explains that existing public image URLs are not revoked", () => {
    assert.match(html, /Friends only lets accepted friends open it\./i);
    assert.match(html, /Private hides the profile page from everyone except you\./i);
    assert.match(html, /name and avatar may still appear in existing chats/i);
    assert.match(html, /cannot revoke direct image URLs someone already has/i);
});

test("Security settings do not claim project email alerts are already enabled or verified", () => {
    assert.match(html, /CalcaInfo has not verified whether their switches are enabled or whether delivery works/i);
    assert.doesNotMatch(html, /The seven project-level security notification switches have been enabled in Supabase/i);
});


test("Settings Custom Themes promo puts its Premium label on a separate unbroken line", () => {
    const promoStart = html.indexOf('<div class="settings-custom-theme-promo-head">');
    assert.notEqual(promoStart, -1);
    const premiumStart = html.indexOf('<span class="settings-custom-theme-premium">', promoStart);
    assert.notEqual(premiumStart, -1);
    const promoEnd = html.indexOf("</div>", premiumStart);
    assert.notEqual(promoEnd, -1);
    const promoMarkup = html.slice(promoStart, promoEnd + 6);

    assert.ok(promoMarkup.includes('<div class="settings-custom-theme-promo-title">'));
    assert.ok(promoMarkup.includes("<strong>Try Custom Themes</strong>"));
    assert.ok(promoMarkup.includes('<span class="settings-custom-theme-premium">SAVE WITH PREMIUM</span>'));
    assert.ok(promoMarkup.indexOf("settings-custom-theme-promo-title") < promoMarkup.indexOf("settings-custom-theme-premium"));

    assert.ok(themeCss.includes("body .settings-custom-theme-promo-head"));
    assert.ok(themeCss.includes("flex-direction:column"));
    assert.ok(themeCss.includes("body .settings-custom-theme-premium"));
    assert.ok(themeCss.includes("white-space:nowrap"));
    assert.ok(html.includes("settings-custom-theme-promo-stack=20261211a"));
});
