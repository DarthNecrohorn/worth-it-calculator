import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const profileUi = readFileSync(new URL("../profile-ui.js", import.meta.url), "utf8");
const profileApi = readFileSync(new URL("../functions/api/profile-avatar.js", import.meta.url), "utf8");
const gifDecoder = readFileSync(new URL("../functions/lib/gif-frame-moderation.js", import.meta.url), "utf8");

test("Sign-in and create-account dialog layer is above the Home rail and global navigation", () => {
    assert.ok(css.includes(".nav-home-button{z-index:39999!important}"));
    assert.ok(css.includes(".auth-modal-overlay.open{z-index:2147483647!important}"));
    assert.ok(!css.includes("body:has(.auth-modal-overlay.open) .nav-home-button{visibility:hidden!important;pointer-events:none!important}"));
    assert.ok(css.includes(".worth-it-user-search-overlay:not([hidden]){z-index:60000!important}"));
    assert.ok(css.includes(".nav{"));
    assert.ok(css.includes("z-index:50000 !important"));
    assert.ok(html.includes('id="worthItUserSearchDialog"'));
    assert.ok(html.includes('class="nav-home-button"'));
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
