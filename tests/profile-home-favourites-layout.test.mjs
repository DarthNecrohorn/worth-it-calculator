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
    assert.match(style, /body:has\(#worthItNotificationPanel:not\(\[hidden\]\)\) #navHomeButton\s*\{\s*z-index:\s*49999\s*!important/);
        assert.match(style, /body:has\(#worthItChatOverlay:not\(\[hidden\]\)\) #signOutNavBtn,[\s\S]*?display:\s*none\s*!important/);
});

test("desktop profile favourites reuse four-column content-sized UGC catalogue cards", () => {
    const profileCards = ugc.slice(ugc.indexOf("/* Profile favourites reuse"), ugc.indexOf("/* The catalogue uses content-sized cards"));
    assert.match(profileCards, /#worthItProfileFavouriteCalculators\.worth-it-profile-favourite-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)\s*!important/);
    assert.match(ugc, /\.worth-it-profile-favourite-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)\s*!important/);
    assert.match(profileCards, /max-height:\s*none\s*!important/);
    assert.match(profileCards, /#worthItProfileFavouriteCalculators\s*>\s*\.ugc-calculator-card\s*\{[\s\S]*?aspect-ratio:\s*auto\s*!important/);
    assert.match(profileCards, /\.ugc-card-byline/);
    assert.match(profileCards, /\.ugc-card-actions/);
});

test("phone profile favourites reuse two-column UGC cards without a nested two-row scroll area", () => {
    const profileCards = ugc.slice(ugc.indexOf("/* Profile favourites reuse"), ugc.indexOf("/* The catalogue uses content-sized cards"));
    assert.match(profileCards, /@media\s*\(max-width:\s*780px\)[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)\s*!important/);
    assert.match(ugc, /@media\s*\(max-width:\s*640px\)[\s\S]*?\.worth-it-profile-favourite-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)\s*!important/);
    assert.doesNotMatch(profileCards, /max-height:\s*100cqw/);
    const phoneMatchStart = ugc.lastIndexOf("/* Profile favourites match the public UGC catalogue card on phones. */");
    const phoneMatch = ugc.slice(phoneMatchStart);
    assert.match(phoneMatch, /#worthItProfileFavouriteCalculators\s+\.ugc-card-description\s*\{[\s\S]*?display:\s*-webkit-box !important[\s\S]*?-webkit-line-clamp:\s*2 !important/);
    assert.match(phoneMatch, /#worthItProfileFavouriteCalculators\s+\.ugc-card-more\s*\{[\s\S]*?display:\s*none !important/);
    assert.match(phoneMatch, /#worthItProfileFavouriteCalculators\s+\.ugc-card-stats\s*\{[\s\S]*?flex-wrap:\s*nowrap !important/);
    assert.match(phoneMatch, /#worthItProfileFavouriteCalculators\s+\.ugc-card-byline\s*\{[\s\S]*?flex-direction:\s*row !important/);
    assert.match(phoneMatch, /#worthItProfileFavouriteCalculators\s+\.ugc-subcategory-chip\s*\{[\s\S]*?display:\s*none !important/);
});

test("profile favourite cards keep the catalogue category tags and compact description preview", () => {
    assert.match(profile, /get_worth_it_profile_favorite_calculators/);
    assert.match(profile, /const mainCategoryLabel=/);
    assert.match(profile, /Array\.isArray\(item\.subcategories\)/);
    assert.match(profile, /ugc-subcategory-chip/);
    assert.match(profile, /\.slice\(0,2\)/);
    assert.match(profile, /fullDescription\.length>220\?fullDescription\.slice\(0,217\)\.trimEnd\(\)\+"…"/);
    assert.match(profile, /appendProfileUgcStat\(stats,"👁",item\.views,"Views"\)/);
    assert.match(profile, /appendProfileUgcStat\(stats,"★",item\.favorites,"Favourites"\)/);
    const profileCards = ugc.slice(ugc.indexOf("/* Profile favourites reuse"), ugc.indexOf("/* The catalogue uses content-sized cards"));
    assert.match(profileCards, /#worthItProfileFavouriteCalculators\s+\.ugc-card-description\s*\{/);
    assert.match(profileCards, /#worthItProfileFavouriteCalculators\s+\.ugc-card-byline[\s\S]*?\.ugc-card-owner/);
});
test("phone profile favourite cards keep text, statistics and actions in separate rows", () => {
    const mobileFix = ugc.slice(ugc.lastIndexOf("/* Mobile profile favourites:"));
    assert.notEqual(ugc.lastIndexOf("/* Mobile profile favourites:"), -1);
    assert.match(mobileFix, /@media\s*\(max-width:\s*640px\)/);
    assert.match(mobileFix, /#worthItProfileFavouriteCalculators\s+\.ugc-card-byline\s*\{[\s\S]*?flex-direction:\s*column[\s\S]*?margin:\s*0\s*!important/);
    assert.doesNotMatch(mobileFix, /margin-bottom:\s*-\d/);
    assert.match(mobileFix, /#worthItProfileFavouriteCalculators\s+\.ugc-card-stats\s*\{[\s\S]*?display:\s*grid[\s\S]*?repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(mobileFix, /#worthItProfileFavouriteCalculators\s+\.ugc-card-actions\s*>\s*a\.ugc-action-primary\s*\{[\s\S]*?min-height:\s*36px/);
});
test("updated profile and styling assets have distinct cache revisions", () => {
    assert.match(html, /home-layout-full-width=20261213a/);
    assert.match(html, /profile-favourites-square-scroll=20261213a/);
    assert.match(html, /compact-profile-favourites=20261213a/);
    assert.match(html, /profile-favourites-phone-flow=20261219a/);
});

test("profile favourites neutralize catalogue-only phone offsets", () => {
    const finalReset = ugc.slice(ugc.lastIndexOf("/* Final profile-favourites reset:"));
    assert.notEqual(ugc.lastIndexOf("/* Final profile-favourites reset:"), -1);
    assert.match(html, /profile-favourites-offset-reset=20261219a/);
    assert.match(finalReset, /@media\s*\(max-width:\s*700px\)/);
    assert.match(finalReset, /#worthItProfileFavouriteCalculators\s+\.ugc-card-description\s*\{[\s\S]*?margin:\s*0\s*!important[\s\S]*?transform:\s*none\s*!important/);
    assert.match(finalReset, /#worthItProfileFavouriteCalculators\s+\.ugc-card-byline\s*\{[\s\S]*?position:\s*static\s*!important[\s\S]*?transform:\s*none\s*!important/);
    assert.match(finalReset, /#worthItProfileFavouriteCalculators\s+\.ugc-card-owner\s*\{[\s\S]*?transform:\s*none\s*!important/);
});
