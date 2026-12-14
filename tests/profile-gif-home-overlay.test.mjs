import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const profileApi = readFileSync(new URL("../functions/api/profile-avatar.js", import.meta.url), "utf8");
const gifDecoder = readFileSync(new URL("../functions/lib/gif-frame-moderation.js", import.meta.url), "utf8");

test("Home rail stays behind sign-in and create-account overlays", () => {
    assert.match(css, /body:has\(\.auth-modal-overlay\.open\) \.nav-home-button\s*\{z-index:1199!important\}/);
    assert.match(css, /\.auth-modal-overlay\s*\{[\s\S]*?z-index:\s*1200/);
});

test("Home rail stays behind Find People overlay on phones and desktop", () => {
    assert.match(css, /body:has\(\.worth-it-user-search-overlay:\s*not\(\[hidden\]\)\) \.nav-home-button\s*\{z-index:12019!important\}/);
    assert.match(html, /class="worth-it-user-search-card" role="dialog" aria-modal="true"/);
    assert.match(css, /\.worth-it-chat-manage-dialog,\.worth-it-user-search-overlay\s*\{[^}]*z-index:12020/);
    assert.match(html, /id="worthItUserSearchDialog"/);
});

test("profile banner uses a stable small viewport and displays the full image without cover zoom", () => {
    assert.match(css, /\.profile-banner-backdrop\{[^}]*height:calc\(100svh - var\(--profile-banner-top,72px\)\)!important[^}]*object-fit:contain;object-position:top center/);
    assert.doesNotMatch(css, /\.profile-banner-backdrop\{[^}]*height:calc\(100dvh - var\(--profile-banner-top,72px\)\)!important/);
});

test("GIF moderation inspects every decoded frame and rejects a still one-frame GIF", () => {
    assert.match(gifDecoder, /sheets\.frameCount=count;return sheets/);
    assert.match(profileApi, /moderationSheets\.frameCount < 2/);
    assert.match(profileApi, /decodeGifFramesToPngSheets\(bytes\)/);
    assert.match(profileApi, /await moderateAsset\(config, bytes, mimeType, target, moderationSheets\)/);
    assert.match(profileApi, /const extension = mimeType === "image\/gif" \? "\.gif" : "\.webp"/);
    assert.match(profileApi, /await uploadObject\(config, user\.id, target, filename, bytes, mimeType\)/);
});
