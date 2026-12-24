import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const communityCss = readFileSync(new URL("../community-features.css", import.meta.url), "utf8");
const customThemeSystemCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");
const settings = readFileSync(new URL("../settings.js", import.meta.url), "utf8");
const communityFeatures = readFileSync(new URL("../community-features.js", import.meta.url), "utf8");

test("applying a saved Custom Theme preserves the currently selected Studio category", () => {
    const activation = communityFeatures.match(/async function activateThemeLibraryItem\(id\)\s*\{[\s\S]*?\n\}/)?.[0] || "";
    assert.ok(activation, "saved theme activation handler exists");
    assert.match(activation, /setThemeFormValues\(theme\);\s*applyTheme\(theme\);/);
    assert.doesNotMatch(activation, /switchThemeStudioTab\(/);
    assert.match(communityFeatures, /function switchThemeStudioTab\(name\)[\s\S]*?function setupThemeStudioTabs\(\)/);
});

test("dark/light theme and the standard UI scale initialize before content is painted", () => {
    assert.match(html, /bootThemeMode = localStorage\.getItem\("worthItTheme"\) === "light" \? "light" : "dark"/);
    assert.match(html, /const snapshotMode = themeModeForBackground\(snapshotBackground\)/);
    assert.match(html, /root\.dataset\.theme = bootThemeMode/);
    assert.match(html, /root\.style\.setProperty\("--worth-it-theme-color-scheme", bootThemeMode\)/);
    assert.doesNotMatch(html, /root\.dataset\.theme = localStorage\.getItem\("worthItTheme"\)/);
    assert.match(html, /document\.documentElement\.dataset\.uiScale = "normal"/);
    assert.match(settings, /function setUIScale\(\)\s*\{[\s\S]*?setProperty\("--ui-scale", "1"\)[\s\S]*?dataset\.uiScale = "normal"/);
    assert.match(settings, /document\.documentElement\.dataset\.theme = value/);
    assert.match(settings, /document\.documentElement\.dataset\.uiScale = "normal"/);
});

test("Custom Theme native controls inherit the resolved palette scheme instead of forcing Dark", () => {
    assert.doesNotMatch(css, /html\[data-worth-it-custom-theme\]\s*\{[^}]*color-scheme\s*:\s*dark/i);
    assert.doesNotMatch(css, /html\[data-worth-it-custom-theme\]\s+body\s*\{[^}]*color-scheme\s*:\s*dark/i);
    assert.doesNotMatch(communityCss, /color-scheme\s*:\s*dark\s*!important/i);
    assert.match(customThemeSystemCss, /html\[data-worth-it-custom-theme\]\s*\{[^}]*color-scheme:\s*var\(--worth-it-theme-color-scheme, dark\)\s*!important/);
    assert.match(customThemeSystemCss, /html\[data-worth-it-custom-theme\]\s+body\s*\{[^}]*color-scheme:\s*var\(--worth-it-theme-color-scheme, dark\)\s*!important/);
    assert.match(html, /per-element-contrast=20261224a/);
});

test("both themes receive native control palettes and readable semantic status colors", () => {
    assert.match(css, /html\[data-theme="dark"\]\s*\{\s*color-scheme:\s*dark;/);
    assert.match(css, /html\[data-theme="light"\]\s*\{\s*color-scheme:\s*light;/);
    assert.match(css, /html\[data-theme="light"\]\s+select option\s*\{[^}]*color:\s*#0f172a;[^}]*background:\s*#fff;/);
    assert.match(css, /html\[data-theme="light"\] \.account-settings-status\.is-error\s*,[\s\S]*?color:\s*#b91c1c;/);
    assert.ok(css.includes('html[data-theme="light"] .worth-it-chat-compose-status.is-error'));
});

test("responsive guard lets grid/flex content and long labels shrink or wrap", () => {
    const start = css.indexOf("SITE-WIDE THEME + RESPONSIVE COMPATIBILITY GUARDS");
    assert.ok(start >= 0, "site-wide compatibility guard exists");
    const guard = css.slice(start);
    assert.match(guard, /min-width:\s*0/);
    assert.match(guard, /overflow-wrap:\s*anywhere/);
    assert.match(guard, /img:not\(\.leaflet-tile\)/);
    assert.match(guard, /#navLinks\.nav-links\.open button\s*\{[^}]*white-space:\s*normal/);
    assert.match(guard, /\.table-responsive[\s\S]*?overflow-x:\s*auto/);
});

test("A+ and A++ modal and chat dimensions compensate for global UI zoom", () => {
    const start = css.indexOf("SITE-WIDE THEME + RESPONSIVE COMPATIBILITY GUARDS");
    const guard = css.slice(start);
    assert.match(guard, /html\[data-ui-scale="large"\][\s\S]*?max-width:\s*calc\(\(100vw - 24px\) \/ var\(--ui-scale, 1\)\)/);
    assert.match(guard, /height:\s*calc\(100dvh \/ var\(--ui-scale, 1\)\)\s*!important/);
    assert.ok(guard.includes('.worth-it-chat-window:not(.is-fullscreen)'));
    assert.ok(guard.includes('.worth-it-chat-overlay.is-fullscreen'));
});

test("Random palette gets a dedicated phone-only full-width touch target without changing desktop styles", () => {
    const start = communityCss.indexOf("Phone-only polish for the Random palette action");
    assert.ok(start >= 0, "phone-only Random palette polish exists");
    const mobileRule = communityCss.slice(start);
    assert.match(mobileRule, /@media \(max-width: 600px\)/);
    assert.match(mobileRule, /#worthItThemeRandomPalette[\s\S]*?width: 100%/);
    assert.match(mobileRule, /min-height: 40px/);
    assert.match(mobileRule, /touch-action: manipulation/);
});

test("the stylesheet URL is versioned so responsive and theme safeguards are not hidden by browser cache", () => {
    assert.match(html, /style\.css\?v=[^"']+/);
});
