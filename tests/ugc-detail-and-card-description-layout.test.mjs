import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const css = read("ugc-calculators.css");
const maker = read("ugc-calculators.js");

test("the UGC owner rating note is a sibling of the policy panel, not stacked inside it", () => {
    const rowStart = html.indexOf('class="ugc-detail-meta-row ugc-detail-reaction-feedback-row"');
    const rowEnd = html.indexOf("</div>", html.indexOf('id="ugcDetailReactionPolicyStatus"', rowStart));
    const noteStart = html.indexOf('id="ugcDetailReactionNote"', rowStart);
    const feedbackStart = html.indexOf('class="ugc-detail-reaction-feedback"', rowStart);
    const policyStart = html.indexOf('id="ugcDetailReactionPolicy"', rowStart);
    assert.ok(rowStart >= 0 && rowEnd > rowStart);
    assert.ok(noteStart > rowStart && noteStart < feedbackStart);
    assert.ok(policyStart > feedbackStart);
    assert.match(html, /id="ugcDetailReactionNote" class="ugc-detail-reaction-note"[^>]*hidden/);
});

test("owner rating note and policy use side-by-side columns on desktop and phones", () => {
    assert.match(css, /\.ugc-detail-reaction-feedback-row\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\) minmax\(220px,\s*auto\)/);
    assert.match(css, /@media\s*\(max-width:\s*700px\)\s*\{[\s\S]*?\.ugc-detail-reaction-feedback-row\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\) minmax\(124px,\s*44%\)/);
    assert.match(css, /\.ugc-detail-reaction-feedback-row \.ugc-detail-reaction-note\s*\{[\s\S]*?border-radius:\s*9px/);
});

test("desktop profile Favorites descriptions are larger and capped before overflowing controls", () => {
    assert.match(css, /\.worth-it-profile-favourite-description\s*\{[\s\S]*?-webkit-line-clamp:\s*4;[\s\S]*?max-height:\s*5\.25em;[\s\S]*?font-size:\s*13px/);
    assert.match(css, /\.worth-it-profile-favourite-more\s*\{[\s\S]*?margin-top:\s*auto !important/);
    assert.match(css, /\.worth-it-profile-favourite-owner\s*\{\s*margin-top:\s*0 !important/);
});

test("phone Favorite cards show three lines of description before the Open prompt", () => {
    const mobileFavorites = css.slice(css.lastIndexOf("/* The Favorites tile is a little roomier"));
    assert.match(mobileFavorites, /\.worth-it-profile-favourite-description\s*\{[\s\S]*?-webkit-line-clamp:\s*3;[\s\S]*?max-height:\s*3\.75em;[\s\S]*?font-size:\s*10px/);
    assert.match(mobileFavorites, /\.worth-it-profile-favourite-more\s*\{[\s\S]*?margin-top:\s*auto !important/);
    assert.match(css, /\.worth-it-profile-favourite-open\s*\{[\s\S]*?min-height:\s*20px !important/);
});

test("UGC catalogue cards size to content and keep controls inside the card", () => {
    const layoutStart = css.lastIndexOf("/* The catalogue uses content-sized cards");
    const profileResetStart = css.indexOf("/* Final profile-favourites reset:", layoutStart);
    const layout = css.slice(layoutStart, profileResetStart >= 0 ? profileResetStart : undefined);
    assert.match(layout, /grid-template-columns:\s*repeat\(auto-fit, minmax\(min\(100%, 270px\), 1fr\)\)/);
    assert.match(layout, /align-items:\s*start !important/);
    assert.match(layout, /min-height:\s*0 !important;[\s\S]*?height:\s*auto !important;[\s\S]*?aspect-ratio:\s*auto !important/);
    assert.match(layout, /\.ugc-card-title\s*\{[\s\S]*?overflow-wrap:\s*anywhere/);
    assert.match(layout, /\.ugc-card-description\s*\{[\s\S]*?-webkit-line-clamp:\s*3 !important/);
    assert.match(layout, /\.ugc-card-actions\s*\{[\s\S]*?display:\s*grid;[\s\S]*?grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
    assert.match(layout, /\.ugc-publish-visibility-label\s*\{[\s\S]*?grid-column:\s*1 \/ -1/);
    assert.doesNotMatch(layout, /ugc-card-more/);
});

test("UGC descriptions use their full text and let CSS adapt the visible preview", () => {
    const start = maker.indexOf("function renderCatalog(rows)");
    const end = maker.indexOf("function catalogPageSize()", start);
    const render = maker.slice(start, end);
    assert.ok(start >= 0 && end > start);
    assert.match(render, /const fullDescription=String\(item\.description\|\|\"\"\)\.trim\(\)\.replace\(\/\\s\+\/g,\" \"\)/);
    assert.match(render, /text\(\"p\",\"ugc-card-description\",fullDescription\|\|\"No description provided\.\"\)/);
    assert.match(render, /descriptionNode\.title=fullDescription/);
    assert.doesNotMatch(render, /matchMedia\(/);
});


test("latest card spacing overrides keep desktop Favorites readable and separate from the title", () => {
    const latest = css.slice(css.lastIndexOf("/* PR: clearer title/description hierarchy"));
    assert.match(latest, /\.worth-it-profile-favourite-description\s*\{[\s\S]*?margin-top:\s*6px !important;[\s\S]*?font-size:\s*14px !important/);
    assert.match(latest, /\.worth-it-profile-favourite-more\s*\{[\s\S]*?margin-top:\s*5px !important;[\s\S]*?font-size:\s*11px !important/);
});

test("phone Favorite cards retain three description lines and place the prompt underneath", () => {
    const latest = css.slice(css.lastIndexOf("/* PR: clearer title/description hierarchy"));
    assert.match(latest, /\.worth-it-profile-favourite-description\s*\{[\s\S]*?margin-top:\s*4px !important;[\s\S]*?-webkit-line-clamp:\s*3 !important/);
    assert.match(latest, /\.worth-it-profile-favourite-more\s*\{[\s\S]*?margin-top:\s*6px !important/);
});

test("the catalogue sets its content view on every render and gives drafts an Open action", () => {
    const start = maker.indexOf("function renderCatalog(rows)");
    const end = maker.indexOf("function catalogPageSize()", start);
    const render = maker.slice(start, end);
    assert.match(render, /host\.dataset\.view=state\.sort/);
    assert.match(render, /state\.sort==="my-drafts"[\s\S]*?actions\.append\(button\("Open calculator →"/);
    assert.match(render, /Visibility when publishing this draft/);
    assert.match(render, /Private — only you can see it/);
    assert.match(render, /Public — anyone can discover it/);
    assert.doesNotMatch(render, /ugc-card-more/);
});


test("direct UGC deep links wait for the UGC session before opening the selected calculator", () => {
    const routing = read("routing.js");
    assert.ok(maker.includes("window.worthItUGCReady=new Promise"));
    const initStart = maker.indexOf("async function init()");
    const initEnd = maker.indexOf("window.loadWorthItUGCCatalog", initStart);
    const init = maker.slice(initStart, initEnd);
    assert.ok(init.includes("await getSession()"));
    assert.ok(init.includes("resolveWorthItUGCReady({userId:state.userId})"));
    assert.ok(routing.includes("Promise.resolve(window.worthItUGCReady).then(openUGCCalculator, openUGCCalculator)"));
    assert.ok(routing.includes("window.openWorthItUGCCalculator(route.id, { fromUrl: true })"));
});

test("Favorite UGC links open their exact calculator through SPA routing", () => {
    const routing = read("routing.js");
    const profile = read("profile-ui.js");
    assert.ok(profile.includes('open.href="/calculator/ugc/"+encodeURIComponent(String(item.id||""))'));
    assert.ok(routing.includes("const ugcCalculatorMatch = path.match"));
    assert.ok(routing.includes("window.openWorthItUGCCalculator(ugcCalculatorMatch[1].toLowerCase())"));
});

test("phone Favorite cards restore the title and show a two-line compact description", () => {
    const latest = css.slice(css.lastIndexOf("/* PR: keep Favorite-card actions"));
    assert.match(latest, /\.worth-it-profile-favourite-title\s*\{[\s\S]*?display:\s*-webkit-box !important;[\s\S]*?-webkit-line-clamp:\s*2/);
    assert.match(latest, /\.worth-it-profile-favourite-description\s*\{[\s\S]*?-webkit-line-clamp:\s*2 !important;[\s\S]*?font-size:\s*8\.5px !important/);
});

test("desktop Favorite card stats and Open control sit lower, and phone catalogue attribution is less lifted", () => {
    const latest = css.slice(css.lastIndexOf("/* PR: keep Favorite-card actions"));
    assert.match(latest, /@media\s*\(min-width:\s*701px\)[\s\S]*?\.worth-it-profile-favourite-stats\s*\{[\s\S]*?margin-top:\s*auto !important/);
    assert.match(latest, /\.worth-it-profile-favourite-open\s*\{[\s\S]*?margin-top:\s*7px !important/);
    assert.match(latest, /\.ugc-calculator-card \.ugc-card-byline\s*\{[\s\S]*?top:\s*-12px !important/);
});


test("UGC anchor clicks are handled before numeric profile-ID parsing", () => {
    const routing = read("routing.js");
    const handlerStart = routing.indexOf("const ugcCalculatorMatch = path.match");
    const handlerEnd = routing.indexOf("    });", handlerStart);
    const handler = routing.slice(handlerStart, handlerEnd);
    const openUGC = handler.indexOf("if (ugcCalculatorMatch)");
    const parseProfileId = handler.indexOf("const id = Number((connectionMatch || profileMatch)[1])");
    assert.ok(openUGC >= 0 && parseProfileId > openUGC);
});


test("the final catalogue layout cancels legacy fixed offsets", () => {
    const latest = css.slice(css.lastIndexOf("/* The catalogue uses content-sized cards"));
    assert.match(latest, /\.ugc-card-byline\s*\{[\s\S]*?position:\s*static;[\s\S]*?top:\s*auto !important;[\s\S]*?margin:\s*0 !important/);
    assert.match(latest, /\.ugc-card-description\s*\{[\s\S]*?max-height:\s*4\.2em !important;[\s\S]*?margin:\s*0 !important/);
});

test("phone UGC detail toolbar clears the fixed Home rail", () => {
    const latest = css.slice(css.lastIndexOf("/* 2026-12-14: fine-tune attribution"));
    assert.match(latest, /#ugcDetailSection \.ugc-detail-toolbar\s*\{[\s\S]*?padding-left:\s*calc\(var\(--worth-it-home-rail-compact,\s*72px\) - 12px\)/);
    assert.match(latest, /flex-wrap:\s*wrap/);
});

test("each UGC catalogue card opens its own calculator ID, including future cards", () => {
    const start = maker.indexOf("function renderCatalog(rows)");
    const end = maker.indexOf("function catalogPageSize()", start);
    const render = maker.slice(start, end);
    assert.ok(start >= 0 && end > start);
    assert.match(render, /card\.dataset\.ugcId=String\(item\.id\|\|""\)/);
    assert.equal((render.match(/window\.openWorthItUGCCalculator\(item\.id\)/g) || []).length, 3);
    assert.match(maker, /window\.openWorthItUGCCalculator=function\(id,options\)/);
    assert.match(maker, /WORTH_IT_SET_ROUTE\("\/calculator\/ugc\/"\+clean\)/);
});



// Legacy Favorite attribution assertions removed: their selectors no longer exist in style.css.



test("phone UGC catalogue cards stay two-up and use natural content height", () => {
    const phone = css.slice(css.lastIndexOf("/* Keep phone catalogue tiles two-up"));
    assert.match(phone, /grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
    assert.match(phone, /min-height:\s*0 !important/);
    assert.match(phone, /\.ugc-card-byline\s*\{[\s\S]*?margin:\s*0 !important/);
});
