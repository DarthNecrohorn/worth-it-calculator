import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const communityCss = readFileSync(new URL("../community-features.css", import.meta.url), "utf8");
const siteThemeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");

test("Explore has one state update and Settings uses it when leaving the sidebar", () => {
    const settings = readFileSync(new URL("../settings.js", import.meta.url), "utf8");
    assert.match(app, /function setExploreMenuOpen\(isOpen\)[\s\S]*?navLinks\.inert = !isOpen[\s\S]*?aria-expanded/);
    assert.match(settings, /window\.closeExploreMenu\?\.\(\)/);
    assert.doesNotMatch(settings, /getElementById\("navLinks"\).*classList/);
});

test("Explore sections and public tools live together inside the sidebar menu", () => {
    const start = html.indexOf('<div class="nav-links" id="navLinks"');
    const end = html.indexOf('<nav class="nav">', start);
    assert.ok(start >= 0 && end > start, "Explore menu is inside the sidebar before the header");
    const menu = html.slice(start, end);
    for (const handler of [
        'onclick="openWeather()"',
        'onclick="openDiscounts()"',
        'onclick="openMarketsFromMenu()"',
        'onclick="openMoneyFromMenu()"',
        'onclick="openCryptoFromMenu()"',
        'onclick="openWaterLevelsFromMenu()"',
        'onclick="openShipTrackingFromMenu()"'
    ]) assert.ok(menu.includes(handler), "Expected " + handler + " inside Explore");
    assert.equal((menu.match(/data-explore-tool/g) || []).length, 30);
});

test("Explore is no longer nested in the header or rendered as a header overlay", () => {
    const menuStart = html.indexOf('id="navLinks"');
    const headerStart = html.indexOf('<nav class="nav">', menuStart);
    assert.ok(menuStart >= 0 && headerStart > menuStart);
    assert.doesNotMatch(siteThemeCss, /\.nav-inner:has\(> #navLinks\.nav-links\.open\)/);
    assert.match(siteThemeCss, /\.app-sidebar\s*\{[\s\S]*?position:\s*fixed/);
    assert.match(siteThemeCss, /#navLinks\.nav-links\s*\{[\s\S]*?position:\s*static/);
    assert.match(html, /style\.css\?v=[^"]*nav-shell-refactor=20270102c/);
    assert.match(html, /app\.js\?v=[^"]*nav-shell-refactor=20270102c/);
});

test("header utility controls remain independent of the sidebar Explore surface", () => {
    const navStart = html.indexOf('<nav class="nav">');
    const navEnd = html.indexOf("</nav>", navStart);
    const nav = html.slice(navStart, navEnd);
    assert.match(nav, /class="signout-nav-btn" id="signOutNavBtn"/);
    assert.match(siteThemeCss, /\.nav-inner > \.nav-right-stack\s*\{[\s\S]*?grid-column:\s*4/);
    assert.match(siteThemeCss, /\.nav-inner > \.nav-right-stack\s*\{[\s\S]*?position:\s*static/);
    assert.doesNotMatch(siteThemeCss, /#navLinks\.nav-links\.open\s*\{[^}]*z-index:\s*2147483000/);
});



test("desktop Explore uses a static sidebar list and mobile Explore is viewport-bounded", () => {
    assert.doesNotMatch(communityCss, /Side drawer: state changes immediately/);
    assert.match(siteThemeCss, /#navLinks\.nav-links\s*\{[\s\S]*?position:\s*static/);
    assert.match(siteThemeCss, /body:has\(#navLinks\.open\) \.app-sidebar\s*\{[\s\S]*?width:\s*var\(--calcainfo-sidebar-expanded\)/);

    const canonical = siteThemeCss.slice(siteThemeCss.lastIndexOf("CALCAINFO NAVIGATION — SINGLE RESPONSIVE LAYOUT SYSTEM"));
    assert.doesNotMatch(canonical, /transition:\s*(?:width|margin-left)\b/, "sidebar and content resize together without animating layout");
    const mobileDrawer = canonical.slice(canonical.indexOf("@media (max-width: 760px)"));
    assert.match(mobileDrawer, /#navLinks\.nav-links\s*\{[\s\S]*?position:\s*fixed[\s\S]*?top:\s*calc\(var\(--calcainfo-header-height\) \+ 7px\)[\s\S]*?bottom:\s*calc\(var\(--calcainfo-dock-height\)/);
    assert.match(mobileDrawer, /#navLinks\.nav-links\.open\s*\{[\s\S]*?display:\s*flex/);
    assert.doesNotMatch(canonical, /--worth-it-primary-nav-stack-height|top: 88px !important|top: 114px !important/);
});

test("the fixed header reserves its height in the page and defines the sidebar offset", () => {
    assert.match(siteThemeCss, /\.nav\s*\{[^}]*position:\s*fixed[^}]*top:\s*0[^}]*height:\s*var\(--calcainfo-header-height\)/);
    assert.match(siteThemeCss, /(?:^|\n)body\s*\{[^}]*padding-top:\s*var\(--calcainfo-header-height\)/);
    assert.match(siteThemeCss, /(?:^|\n)html\s*\{[^}]*scroll-padding-top:\s*var\(--calcainfo-header-height\)/);
    assert.match(siteThemeCss, /\.app-sidebar\s*\{[^}]*position:\s*fixed[^}]*top:\s*var\(--calcainfo-header-height\)/);
    assert.match(siteThemeCss, /#navLinks > \.nav-scroll-content\s*\{[^}]*overflow-y:\s*auto[^}]*overscroll-behavior:\s*contain/);
});

test("header layout uses one grid without legacy absolute offsets", () => {
    assert.match(siteThemeCss, /--calcainfo-header-height:\s*76px/);
    assert.match(siteThemeCss, /grid-template-columns:\s*max-content max-content minmax\(0,\s*1fr\) max-content/);
    assert.match(siteThemeCss, /\.nav-inner > \.logo\s*\{[\s\S]*?position:\s*static[\s\S]*?grid-column:\s*2[\s\S]*?justify-self:\s*start/);
    assert.doesNotMatch(siteThemeCss, /The compact header has two predictable left-side rows/);
    assert.doesNotMatch(siteThemeCss, /--worth-it-primary-nav-stack-height/);
    assert.match(siteThemeCss, /\.nav-inner > \.menu-btn:hover/);
    assert.match(siteThemeCss, /\.nav-inner > \.menu-btn:focus-visible/);
    assert.match(siteThemeCss, /\.nav-inner > \.menu-btn:active/);
    assert.match(html, /nav-shell-refactor=20270102c/);
});

test("the homepage no longer reserves a large block for outdated calculator statistics", () => {
    const home = html.slice(html.indexOf('<section id="homePage">'), html.indexOf('<div id="calculatorExploreStage"'));
    assert.doesNotMatch(home, /Decision calculators|Long-term comparisons|Free to use/);
});
