import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");

test("the shared dock has one chat trigger and retains the unread badge", () => {
    const dock = html.match(/<nav class="primary-navigation-dock"[\s\S]*?<\/nav>/)?.[0] || "";
    assert.match(dock, /id="worthItChatNavBtn"[^>]*aria-controls="worthItChatOverlay"/);
    assert.match(dock, /id="worthItChatNavBadge"/);
    assert.equal((html.match(/id="worthItChatNavBtn"/g) || []).length, 1);
    const theme = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");
    assert.match(theme, /#worthItChatOverlay:not\(\[hidden\]\)[^}]*\.primary-navigation-chrome\s*\{[^}]*visibility:\s*hidden/);
    const pickerCss = css.slice(css.lastIndexOf("WORTH IT OWNED CHAT MEDIA PICKER"));
    assert.ok(pickerCss.length > 0);
    assert.doesNotMatch(pickerCss, /(?:zoom\s*:\s*0\.82|--ui-scale\s*:\s*0\.82|data-ui-scale\s*=\s*"small")/i);
});

test("the page has no obsolete accessibility-scale chooser controls", () => {
    const visibleMarkup = html.replace(/<!--[\s\S]*?-->/g, "");
    assert.doesNotMatch(visibleMarkup, /<(?:button|option)\b[^>]*>\s*A(?:−|-|\+|\+\+)\s*<\/(?:button|option)>/i);
    assert.doesNotMatch(visibleMarkup, /(?:id|class)=["'][^"']*(?:ui-scale-control|accessibility-scale-picker|font-size-picker)[^"']*["']/i);
    assert.doesNotMatch(visibleMarkup, /(?:Choose|Select|Change)\s+(?:the\s+)?(?:display|accessibility|text)\s+size/i);
});

test("desktop fullscreen chat fills the viewport with a smooth transition", () => {
    const start = css.lastIndexOf("Desktop fullscreen chat: expand the overlay and its in-flow window to the viewport.");
    assert.ok(start >= 0, "the final desktop fullscreen rules exist");
    const rules = css.slice(start);
    assert.match(rules, /@media \(min-width: 761px\)[\s\S]*?\.worth-it-chat-overlay:not\(\[hidden\]\)[\s\S]*?width: calc\(100vw \/ var\(--ui-scale, 1\)\) !important;[\s\S]*?height: calc\(100dvh \/ var\(--ui-scale, 1\)\) !important;/);
    assert.match(rules, /\.worth-it-chat-overlay\.is-fullscreen:not\(\[hidden\]\)[\s\S]*?align-items: stretch !important;[\s\S]*?justify-content: stretch !important;/);
    assert.match(rules, /\.worth-it-chat-overlay\.is-fullscreen:not\(\[hidden\]\) > \.worth-it-chat-window\.is-fullscreen\s*\{[\s\S]*?position: relative !important;[\s\S]*?width: 100% !important;[\s\S]*?height: 100% !important;/);
    assert.match(rules, /width 460ms cubic-bezier\(\.22, \.75, \.18, 1\)/);
    assert.match(rules, /height 460ms cubic-bezier\(\.22, \.75, \.18, 1\)/);
    assert.match(rules, /@media \(prefers-reduced-motion: reduce\)/);
});


test("phone chat reserves more vertical room for messages without shrinking controls", () => {
    const polish = readFileSync(new URL("../chat-ux-polish.css", import.meta.url), "utf8");
    const start = polish.lastIndexOf("MOBILE CHAT: prioritize the conversation viewport on phone-sized screens.");
    assert.ok(start >= 0, "the final phone conversation-space rules exist");
    const rules = polish.slice(start);
    assert.match(rules, /@media \(max-width: 540px\)[\s\S]*?\.worth-it-chat-header\s*\{[\s\S]*?min-height:\s*96px\s*!important;[\s\S]*?padding:\s*8px 10px 8px 12px\s*!important;/);
    assert.match(rules, /\.worth-it-chat-header > \.worth-it-chat-header-actions\s*\{[\s\S]*?top:\s*8px\s*!important;/);
    assert.match(rules, /\.worth-it-chat-header > \.worth-it-chat-header-person\s*\{[\s\S]*?transform:\s*translateY\(4px\)\s*!important;/);
    assert.match(rules, /\.worth-it-chat-messages\s*\{[\s\S]*?padding:\s*12px 10px\s*!important;[\s\S]*?gap:\s*10px\s*!important;/);
    assert.match(rules, /\.worth-it-chat-compose-wrap\s*\{[\s\S]*?padding:\s*6px 8px 5px\s*!important;/);
    assert.doesNotMatch(rules, /(?:#worthItChatPlusBtn|\.worth-it-chat-media-trigger|\.worth-it-chat-voice-btn)\s*\{/,
        "the space adjustment must not shrink or hide the mobile touch controls");
});


test("image viewer close glyph moves up 4px without moving or resizing its hit target", () => {
    const start = css.lastIndexOf("Chat image lightbox: move only the X glyph up 4px");
    assert.ok(start >= 0, "the final image lightbox close-glyph adjustment exists");
    const rules = css.slice(start);
    assert.match(rules, /\.worth-it-chat-image-lightbox-close\s*\{[\s\S]*?font-size:\s*0\s*!important;/);
    assert.match(rules, /\.worth-it-chat-image-lightbox-close::before\s*\{[\s\S]*?content:\s*"×";[\s\S]*?transform:\s*translateY\(-4px\);/);
    assert.match(css, /\.worth-it-chat-image-lightbox-close\{[^}]*width:46px!important;[^}]*height:46px!important;/);
    assert.match(css, /\.worth-it-chat-image-lightbox-close\{[^}]*width:44px!important;[^}]*height:44px!important;/);
    assert.match(html, /style\.css\?v=worth-it-custom-palette-20261104c/);
});
