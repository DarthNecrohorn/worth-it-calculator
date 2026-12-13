import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const style = read("style.css");
const siteTheme = read("site-theme-system.css");
const ugc = read("ugc-calculators.css");
const profile = read("profile-ui.js");
const html = read("index.html");

test("the fixed Home rail no longer reserves horizontal space in the whole document", () => {
    assert.doesNotMatch(style, /body\s*\{\s*padding-left:\s*var\(--worth-it-home-rail-compact\)/);
    assert.match(style, /\.nav-home-button\s*\{[\s\S]*?position:\s*fixed\s*!important/);
    assert.match(siteTheme, /#navHomeButton[\s\S]*?position:\s*fixed\s*!important/);
});

test("mobile profile Back control keeps its previous left offset while profile content expands", () => {
    assert.match(style, /@media\s*\(max-width:\s*600px\)[\s\S]*?\.worth-it-profile-toolbar\s*\{\s*margin-left:\s*var\(--worth-it-home-rail-compact,\s*72px\)\s*!important/);
    assert.match(style, /\.worth-it-profile-container\s*\{[\s\S]*?margin-inline:\s*auto\s*!important/);
});

test("Notifications is layered above Home and Sign out is hidden while chat is open", () => {
    assert.match(style, /body:has\(#worthItNotificationPanel:not\(\[hidden\]\)\) \.nav\s*\{\s*z-index:\s*2147483000\s*!important/);
    assert.match(style, /body:has\(#worthItNotificationPanel:not\(\[hidden\]\)\) #worthItNotificationPanel\s*\{\s*z-index:\s*2147483001\s*!important/);
    assert.match(style, /body\.worth-it-chat-open #signOutNavBtn\s*\{\s*visibility:\s*hidden\s*!important;\s*pointer-events:\s*none\s*!important/);
});

test("desktop profile favourites show six square cards and scroll after two rows", () => {
    assert.match(ugc, /\.worth-it-profile-favourite-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(6,\s*minmax\(0,\s*1fr\)\)\s*!important/);
    assert.match(ugc, /max-height:\s*calc\(\(100cqw - 65px\) \/ 3 \+ 13px\)\s*!important/);
    assert.match(ugc, /overflow-y:\s*auto\s*!important/);
    assert.match(ugc, /\.worth-it-profile-favourite-card\s*\{[\s\S]*?aspect-ratio:\s*1\s*\/\s*1\s*!important/);
});

test("phone profile favourites show three square cards per row and scroll after two rows", () => {
    const phone = ugc.slice(ugc.lastIndexOf("@media (max-width: 640px)"));
    assert.match(phone, /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)\s*!important/);
    assert.match(phone, /max-height:\s*calc\(\(100cqw - 18px\) \* 2 \/ 3 \+ 9px\)\s*!important/);
    assert.match(phone, /overflow-y:\s*auto\s*!important/);
    assert.match(phone, /\.worth-it-profile-favourite-title,\s*\.worth-it-profile-favourite-description\s*\{\s*display:\s*none\s*!important/);
});

test("favourite cards use only the primary category and a 120-character desktop description preview", () => {
    assert.match(profile, /get_worth_it_profile_favorite_calculators/);
    assert.doesNotMatch(profile, /const subcategories\s*=/);
    assert.match(profile, /fullDescription\.length>120\?fullDescription\.slice\(0,117\)\.trimEnd\(\)\+"…"/);
    assert.match(profile, /appendProfileUgcStat\(stats,"👁",item\.views,"Views"\)/);
    assert.match(profile, /appendProfileUgcStat\(stats,"★",item\.favorites,"Favourites"\)/);
});

test("updated profile and styling assets have distinct cache revisions", () => {
    assert.match(html, /home-layout-full-width=20261213a/);
    assert.match(html, /profile-favourites-square-scroll=20261213a/);
    assert.match(html, /compact-profile-favourites=20261213a/);
});
