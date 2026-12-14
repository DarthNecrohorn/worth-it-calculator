import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const settings = readFileSync(new URL("../settings.js", import.meta.url), "utf8");
const routing = readFileSync(new URL("../routing.js", import.meta.url), "utf8");
const redirects = readFileSync(new URL("../_redirects", import.meta.url), "utf8");
const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const webShopCss = readFileSync(new URL("../web-shop.css", import.meta.url), "utf8");
const profile = readFileSync(new URL("../profile-ui.js", import.meta.url), "utf8");

const sections = [
    { key: "account", path: "/settings/account", panel: "accountProfilePanel", card: "settingsAccount", fn: "openSettingsAccount" },
    { key: "security", path: "/settings/security", panel: "securitySettingsPanel", card: "settingsSecurity", fn: "openSettingsSecurity" },
    { key: "privacy", path: "/settings/privacy", panel: "privacySettingsPanel", card: "settingsPrivacy", fn: "openSettingsPrivacy" },
    { key: "notifications", path: "/settings/notifications", panel: "notificationSettingsPanel", card: "settingsNotifications", fn: "openSettingsNotifications" },
    { key: "data", path: "/settings/data", panel: "yourDataSettingsPanel", card: "settingsData", fn: "openSettingsData" }
];

const appearance = {
    key: "appearance",
    path: "/settings/appearance",
    panel: "appearanceSettingsPanel",
    fn: "openSettingsAppearance"
};

function elementTagWithId(source, id) {
    const tag = source.match(new RegExp('<(section|div|article)[^>]*id="' + id + '"[^>]*>', "i"));
    assert.ok(tag, "Expected element #" + id);
    return tag[0];
}

test("opening /settings shows five category cards and Appearance & Accessibility below them", () => {
    const settingsPage = elementTagWithId(html, "settingsPage");
    assert.match(settingsPage, /class="worth-it-settings-page"/i);
    assert.match(settings, /function openFullSettings\(\)\s*\{\s*renderWorthItSettingsView\(""\);\s*\}/);
    assert.match(html, /class="worth-it-settings-grid" aria-label="Settings categories"/);
    for (const section of sections) {
        assert.match(elementTagWithId(html, section.panel), /\bhidden\b/, section.panel + " must be hidden in initial markup");
        assert.ok(elementTagWithId(html, section.card), "Missing category card " + section.card);
    }
    assert.doesNotMatch(html, /id="settingsAppearance"/, "Appearance is a control panel, not a sixth overview card");
    assert.doesNotMatch(elementTagWithId(html, appearance.panel), /\bhidden\b/, "Appearance controls stay visible on the overview");
    assert.doesNotMatch(html.match(/<p class="worth-it-settings-roadmap"[^>]*>/)?.[0] || "", /\bhidden\b/, "Overview caveat text stays visible");
    assert.match(elementTagWithId(html, "settingsSectionNav"), /\bhidden\b/, "Section navigation is hidden on the overview");
});

test("each of the five overview cards opens its own URL-backed section", () => {
    for (const section of sections) {
        const card = elementTagWithId(html, section.card);
        assert.match(card, new RegExp('data-settings-target="' + section.panel + '"'), section.card + " points to its panel");
        assert.match(settings, new RegExp('(?:^|\\n)\\s*' + section.key + ':\\s*\\{[\\s\\S]{0,240}?path: "' + section.path.replaceAll("/", "\\/") + '"'));
        assert.match(settings, new RegExp('openFunction: "' + section.fn + '"'));
        assert.match(settings, new RegExp('function ' + section.fn + '\\(\\)\\s*\\{\\s*renderWorthItSettingsView\\("' + section.key + '"\\);\\s*\\}'));
        assert.match(routing, new RegExp('"' + section.path.replaceAll("/", "\\/") + '": "' + section.fn + '"'));
    }
});

test("dedicated section URLs support direct navigation and browser back/forward", () => {
    assert.match(routing, /function resolveRoute\(path\)/);
    assert.match(routing, /Object\.prototype\.hasOwnProperty\.call\(SECTION_PATHS, path\)/);
    assert.match(routing, /window\.addEventListener\("popstate"/);
    assert.match(settings, /openSettingsCategory = function\(panelId\)/);
    assert.match(settings, /window\[config\.openFunction\]\(\)/);
    assert.match(html, /id="settingsBackButton"/);
    assert.match(settings, /backButton\.onclick = function \(\)[\s\S]*?backFromWorthItRoute\(overview \? "\/" : "\/settings"\)/);
    for (const path of ["/settings", ...sections.map(section => section.path), appearance.path]) {
        assert.ok(routing.includes('"' + path + '"'), "Missing route " + path);
    }
    assert.match(routing, /"\/settings\/appearance": "openSettingsAppearance"/);
});

test("only the selected detail section appears; Appearance remains on the overview", () => {
    assert.match(css, /\.worth-it-settings-page \[hidden\][^{]*\{display:none!important\}/);
    assert.match(css, /\.worth-it-settings-panel\[hidden\]/);
    assert.match(settings, /if \(hero\) hero\.hidden = !overview/);
    assert.match(settings, /if \(grid\) grid\.hidden = !overview/);
    assert.match(settings, /const shouldShow = section \? key === section : key === "appearance"/);
    assert.match(settings, /panel\.hidden = !shouldShow/);
    assert.match(settings, /panel\.style\.display = shouldShow \? "" : "none"/);
    assert.match(settings, /if \(roadmap\) roadmap\.hidden = !overview/);
});

test("the navigation assets are cache-busted together", () => {
    assert.match(html, /style\.css\?v=[^"']+/);
    assert.match(html, /settings\.js\?v=appearance-custom-reset-direct-theme-20261104e/);
    assert.match(html, /routing\.js\?v=profile-navigation-hardening-20261028b/);
});


test("profile Back returns to the previous in-app route instead of forcing Home", () => {
    const profileStart = html.indexOf('<section id="profileSection"');
    assert.ok(profileStart >= 0, "Profile section should exist");
    const profileEnd = html.indexOf("</section>", profileStart);
    const profileMarkup = html.slice(profileStart, profileEnd);
    assert.match(profileMarkup, /onclick="backFromWorthItProfile\(\)">← Back/);
    assert.doesNotMatch(profileMarkup, /onclick="showHome\(\)">← Back/);
    assert.match(routing, /window\.backFromWorthItProfile = function \(\)/);
    assert.match(routing, /worthItRoutePrevious: previousRoute/);
    assert.match(routing, /previousRoute\.startsWith\("\/"\)/);
    assert.match(routing, /window\.history\.back\(\)/);
    assert.match(routing, /showHome\.call\(window\)/);
});

test("direct route refreshes rely on automatic SPA fallback without proxying through /index.html", () => {
    assert.doesNotMatch(redirects, /^\S+\s+\S+\s+200$/m);
    assert.doesNotMatch(redirects, /^\/chat(?:\/\*)?\s+\/index\.html\s+200$/m);
    assert.doesNotMatch(redirects, /^\/settings(?:\/\*)?\s+\/index\.html\s+200$/m);
    assert.match(routing, /"\/settings": "openFullSettings"/);
    assert.match(routing, /"\/settings\/privacy": "openSettingsPrivacy"/);
    assert.match(routing, /const initialPath = normalizePath\(window\.location\.pathname\)/);
    assert.match(routing, /applyRoute\(initialPath, \{ initial: true \}\)/);
});


test("custom appearance cannot be mixed with standard Dark/Light until a full reset", () => {
    const community = readFileSync(new URL("../community-features.js", import.meta.url), "utf8");
    assert.match(settings, /root\?\.hasAttribute\("data-worth-it-custom-theme"\)/);
    assert.match(settings, /window\.resetWorthItCustomTheme/);
    assert.match(settings, /resetWorthItCustomThemeFromSettings \|\| window\.resetWorthItCustomTheme/);
    assert.match(settings, /showToast\(customThemeReset/);
    assert.match(settings, /removeAttribute\("data-worth-it-custom-theme"\)/);
    assert.match(community, /window\.resetWorthItCustomTheme=resetCustomTheme/);
    assert.match(community, /root\.removeAttribute\("data-worth-it-custom-theme"\)/);
});

test("Web Shop Back sits beside its title and restores the exact Settings route", () => {
    const shopStart = html.indexOf('id="webShopSection"');
    const shopEnd = html.indexOf("</section>", shopStart);
    assert.ok(shopStart >= 0 && shopEnd > shopStart, "Web Shop markup exists");
    const shop = html.slice(shopStart, shopEnd);
    const heading = shop.indexOf('class="web-shop-heading-row"');
    const title = shop.indexOf('id="webShopTitle"', heading);
    const back = shop.indexOf('class="web-shop-back"', heading);
    assert.ok(heading >= 0 && title > heading && back > title, "Back is aligned to the right of the Web Shop title");
    assert.match(shop, /onclick="backFromWebShop\(\)"/);
    assert.doesNotMatch(shop, /onclick="showHome\(\)">← Back to Worth It/);
    assert.match(routing, /window\.backFromWebShop = function \(\)/);
    assert.match(routing, /window\.backFromWebShop = function \(\)\s*\{\s*return window\.backFromWorthItRoute\("\/"\);/);
    assert.match(routing, /window\.backFromWorthItRoute = function \(fallbackPath\)/);
    assert.match(webShopCss, /web-shop-heading-row/);
    assert.match(webShopCss, /@media\(max-width:600px\)[\s\S]*?web-shop-heading-row/);
});


test("Settings has one Back control that follows the overview and detail hierarchy", () => {
    const settingsStart = html.indexOf('<section id="settingsPage"');
    const settingsEnd = html.indexOf('id="webShopSection"', settingsStart);
    const settingsMarkup = html.slice(settingsStart, settingsEnd);
    assert.equal((settingsMarkup.match(/id="settingsBackButton"/g) || []).length, 1);
    assert.doesNotMatch(settingsMarkup, /Back to Settings|Back to Worth It/);
    assert.match(settings, /backButton\.textContent = "Back"/);
    assert.match(settings, /backFromWorthItRoute\(overview \? "\/" : "\/settings"\)/);
    assert.match(settings, /openFullSettings\(\);/);
    assert.match(routing, /window\.backFromWorthItRoute = function \(fallbackPath\)/);
    assert.match(routing, /state\.worthItRoutePrevious/);
    assert.match(routing, /previousPath && previousPath !== currentPath && window\.history\.length > 1/);
    assert.match(routing, /window\.history\.back\(\)/);
    assert.match(routing, /worthItRoutePrevious: null/);
    assert.match(routing, /applyRoute\(target, \{ initial: false \}\)/);
});

test("opening a different page hides the UGC detail instead of stacking the next page below it", () => {
    assert.match(settings, /ugcDetail\.hidden = true/);
    assert.match(routing, /route\.kind !== "ugc-calculator"[\s\S]*?ugcDetail\.hidden = true/);
    assert.match(html, /id="ugcDetailSection"/);
});

test("Web Shop and calculator Back buttons use the shared route-aware return helper", () => {
    assert.match(routing, /window\.backFromWebShop = function \(\)\s*\{\s*return window\.backFromWorthItRoute\("\/"\);/);
    assert.match(html, /onclick="backFromWorthItRoute\('\/calculators'\)">← Back/);
});


test("Profile connection-list Back restores the prior profile entry without adding history", () => {
    assert.match(profile, /window\.backFromWorthItRoute\("\/profile\/" \+ id\)/);
    assert.match(profile, /window\.openWorthItProfileConnectionsBack = function\(\)/);
    assert.match(routing, /window\.backFromWorthItRoute = function \(fallbackPath\)/);
});


test("Appearance and all Settings sections use the single shared Back control", () => {
    assert.match(settings, /sectionNav\.hidden = overview \|\| section === "appearance"/);
    assert.match(settings, /setWorthItCustomThemeSettingsOpen\(overview \|\| section === "appearance"\)/);
    assert.match(html, /id="settingsSectionNav"[\s\S]*?settingsSectionNavTitle/);
    assert.equal((html.match(/id="settingsBackButton"/g) || []).length, 1);
    assert.match(settings, /backButton\.textContent = "Back"/);
});

test("mobile Settings and utility tool Back controls clear the fixed Home rail", () => {
    assert.match(css, /worth-it-settings-toolbar>#settingsBackButton\{margin-left:var\(--worth-it-home-rail-compact,72px\)\}/);
    assert.match(css, /html\[data-worth-it-seo-route\^="\/tools\/"\] #seoRouteContent[\s\S]*?margin-left: 44px/);
    assert.match(readFileSync(new URL("../everyday-tools.css", import.meta.url), "utf8"), /\.et-page-toolbar \{ align-items: flex-start; flex-wrap: wrap; \}/);
});


test("mobile Shop and Cryptocurrencies headings clear the fixed Home rail", () => {
    assert.match(css, /\\.shop-hero \\.shop-eyebrow,[\\s\\S]*?\\.crypto-header h2[\\s\\S]*?margin-left: calc\\(var\\(--worth-it-home-rail-compact, 72px\\) \\+ 8px\\) !important/);
});
