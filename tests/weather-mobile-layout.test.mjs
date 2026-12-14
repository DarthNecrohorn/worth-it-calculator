import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../web-shop.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("phone Web Shop shifts only its eyebrow and title clear of the fixed Home rail", () => {
    const mobileBlock = css.match(/@media \(max-width: 600px\) \{[\s\S]*?#webShopSection \.web-shop-eyebrow[\s\S]*?\n\}/)?.[0] || "";

    assert.ok(mobileBlock, "mobile Web Shop heading rules exist");
    assert.match(mobileBlock, /\.web-shop-heading-block\s*\{[^}]*padding-left:\s*0/);
    assert.match(mobileBlock, /\.web-shop-eyebrow,[\s\S]*?\.web-shop-title\s*\{[^}]*margin-left:\s*calc\(var\(--worth-it-home-rail-compact,\s*72px\)\s*\+\s*38px\)/);
    assert.match(mobileBlock, /\.web-shop-eyebrow\s*\{[^}]*font-size:\s*10px/);
    assert.match(mobileBlock, /\.web-shop-back\s*\{[^}]*margin-left:\s*auto/);
    assert.doesNotMatch(mobileBlock, /\.web-shop-subtitle\s*\{[^}]*margin-left/);
});

test("mobile Weather and Web Shop styles use refreshed cache keys", () => {
    assert.match(html, /web-shop\.css\?v=[^"]*mobile-heading-title-offset=20261214d/);
    assert.match(html, /weather-compact\.css\?v=weather-mobile-pages-theme-glow-20261214a/);
    assert.match(html, /weather-ui\.js\?v=weather-mobile-pagination-five-pages-20261214a/);
});
