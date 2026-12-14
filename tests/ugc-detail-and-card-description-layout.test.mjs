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

test("phone catalogue cards show a shorter two-line description above the Open detail prompt", () => {
    const mobileCatalog = css.slice(css.lastIndexOf("/* Phone UGC catalogue cards reveal"));
    assert.match(mobileCatalog, /\.ugc-calculator-card \.ugc-card-description\s*\{[\s\S]*?-webkit-line-clamp:\s*2;[\s\S]*?font-size:\s*10px/);
    assert.match(mobileCatalog, /\.ugc-calculator-card \.ugc-card-more\s*\{[\s\S]*?display:\s*block !important;[\s\S]*?margin:\s*auto 0 0 !important/);
    assert.match(mobileCatalog, /\.ugc-calculator-card \.ugc-card-actions\s*\{[\s\S]*?margin-top:\s*0 !important/);
});

test("UGC catalogue previews append three dots when the source description exceeds the device limit", () => {
    const start = maker.indexOf("function cardDescriptionPreview(description)");
    const end = maker.indexOf("function renderCatalog(rows)", start);
    const preview = maker.slice(start, end);
    assert.ok(start >= 0 && end > start);
    assert.match(preview, /const limit=isDesktop\?91:120/);
    assert.match(preview, /full\.slice\(0,limit\)[\s\S]*?\+"\.\.\."/);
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

test("phone UGC catalogue cards show one ellipsized description line and a prompt above the byline", () => {
    const latest = css.slice(css.lastIndexOf("/* PR: clearer title/description hierarchy"));
    assert.match(latest, /\.ugc-calculator-card \.ugc-card-description\s*\{[\s\S]*?-webkit-line-clamp:\s*1 !important;[\s\S]*?text-overflow:\s*ellipsis/);
    assert.match(latest, /\.ugc-calculator-card \.ugc-card-more\s*\{[\s\S]*?margin:\s*3px 0 0 !important/);
    assert.match(latest, /\.ugc-calculator-card \.ugc-card-byline\s*\{[\s\S]*?margin-top:\s*auto !important/);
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


test("phone UGC catalogue spacing and desktop creator attribution use the requested positions", () => {
    const latest = css.slice(css.lastIndexOf("/* 2026-12-14: fine-tune attribution"));
    assert.match(latest, /@media\s*\(min-width:\s*701px\)[\s\S]*?\.ugc-calculator-card \.ugc-card-byline\s*\{[\s\S]*?top:\s*-10px !important/);
    assert.match(latest, /@media\s*\(max-width:\s*700px\)[\s\S]*?\.ugc-calculator-card \.ugc-card-description\s*\{[\s\S]*?margin-top:\s*7px !important/);
    assert.match(latest, /\.ugc-calculator-card \.ugc-card-more\s*\{[\s\S]*?margin:\s*1px 0 0 !important/);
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
    assert.equal((render.match(/window\.openWorthItUGCCalculator\(item\.id\)/g) || []).length, 2);
    assert.match(maker, /window\.openWorthItUGCCalculator=function\(id,options\)/);
    assert.match(maker, /WORTH_IT_SET_ROUTE\("\/calculator\/ugc\/"\+clean\)/);
});


test("phone profile Favorite attribution is lifted 10px and catalogue attribution is lowered 10px", () => {
    assert.match(css, /@media\\s*\\(max-width:\\s*640px\\)[\\s\\S]*?\\.worth-it-profile-favourite-owner\\s*\\{[\\s\\S]*?transform:\\s*translateY\\(-10px\\)/);
    assert.match(css, /@media\\s*\\(max-width:\\s*640px\\)[\\s\\S]*?\\.ugc-calculator-card \\.ugc-card-byline\\s*\\{[\\s\\S]*?transform:\\s*translateY\\(10px\\)/);
});


test("phone profile Favorite owner text remains fully visible when lifted", () => {
    const phone = css.slice(css.lastIndexOf("/* Phone-only attribution spacing"));
    assert.match(phone, /\\.worth-it-profile-favourite-owner\\s*\\{[\\s\\S]*?position:\\s*relative !important/);
    assert.match(phone, /\\.worth-it-profile-favourite-owner\\s*\\{[\\s\\S]*?z-index:\\s*2 !important/);
    assert.match(phone, /\\.worth-it-profile-favourite-owner\\s*\\{[\\s\\S]*?overflow:\\s*visible !important/);
    assert.match(phone, /\\.worth-it-profile-favourite-owner\\s*\\{[\\s\\S]*?line-height:\\s*1\\.5 !important/);
    assert.match(phone, /\\.worth-it-profile-favourite-owner\\s*\\{[\\s\\S]*?transform:\\s*translateY\\(-10px\\) !important/);
});
