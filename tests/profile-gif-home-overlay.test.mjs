import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const themeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const profileUi = readFileSync(new URL("../profile-ui.js", import.meta.url), "utf8");
const profileApi = readFileSync(new URL("../functions/api/profile-avatar.js", import.meta.url), "utf8");
const gifDecoder = readFileSync(new URL("../functions/lib/gif-frame-moderation.js", import.meta.url), "utf8");

test("Sign-in and create-account dialog layer is above the responsive primary navigation", () => {
    assert.doesNotMatch(html, /id="primaryNavigationRail"/);
    assert.ok(html.includes('id="primaryNavigationDock"'));
    assert.ok(!html.includes('class="nav-home-button"'));
    assert.match(css, /\.auth-modal-overlay[\s\S]*?z-index:\s*(?:[1-9]\d{3,}|\d{5,})/);
    assert.match(themeCss, /\.app-sidebar[\s\S]*?z-index:/);
    assert.match(themeCss, /\.primary-navigation-dock[\s\S]*?z-index:/);
});
test("profile banner stays fixed during profile scrolling but remains inside the hidden profile section", () => {
    assert.ok(css.includes(".worth-it-profile-section>.worth-it-profile-banner-image"));
    assert.ok(css.includes("position:fixed!important;inset:0!important;z-index:0!important"));
    assert.ok(css.includes(".worth-it-profile-section>.worth-it-profile-banner-image[hidden]{display:none!important}"));
    assert.ok(!css.includes("html.profile-banner-active body:before"));
    assert.ok(!css.includes("html.profile-banner-active footer{"));
    assert.ok(profileUi.includes("if(image.parentElement!==section)section.prepend(image)"));
    assert.ok(!profileUi.includes("document.body.prepend(image)"));
    assert.ok(profileUi.includes("image.hidden=true"));
    assert.ok(profileUi.includes('document.documentElement.classList.remove("profile-banner-active")'));
    assert.ok(!profileUi.includes("syncProfileBannerBackdropPosition"));
    assert.ok(!profileUi.includes("--profile-banner-top"));
});


test("GIF moderation inspects every decoded frame and rejects a still one-frame GIF", () => {
    assert.match(gifDecoder, /sheets\.frameCount=count;return sheets/);
    assert.match(profileApi, /moderationSheets\.frameCount < 2/);
    assert.match(profileApi, /decodeGifFramesToPngSheets\(bytes\)/);
    assert.match(profileApi, /await moderateAsset\(config, bytes, mimeType, target, moderationSheets\)/);
    assert.match(profileApi, /const extension = mimeType === "image\/gif" \? "\.gif" : "\.webp"/);
    assert.match(profileApi, /await uploadObject\(config, user\.id, target, filename, bytes, mimeType\)/);
});
