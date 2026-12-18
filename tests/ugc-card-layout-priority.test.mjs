import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const script = read("ugc-calculators.js");
const style = read("ugc-calculators.css");

test("responsive UGC card detection checks essential content, clipping and real sibling collisions", () => {
    assert.match(script, /function ugcCardHasLayoutCollision\(card\)/);
    assert.match(script, /\.ugc-card-description,\.ugc-card-more,\.ugc-card-byline,\.ugc-card-actions/);
    assert.match(script, /rect\.top<cardRect\.top-1\|\|rect\.bottom>cardRect\.bottom\+1/);
    assert.match(script, /aNode\.contains\(bNode\)\|\|bNode\.contains\(aNode\)/);
    assert.match(script, /ugc-publish-visibility-label/);
    assert.match(script, /node\.scrollHeight>node\.clientHeight\+2\|\|node\.scrollWidth>node\.clientWidth\+2/);
});

test("the responsive compact fallback preserves essential controls and lets only affected UGC cards grow", () => {
    assert.match(style, /#ugcCommunitySection #ugcCalculatorGrid \.ugc-calculator-card\.ugc-card-overflow-compact\s*\{[\s\S]*?aspect-ratio:\s*auto\s*!important;[\s\S]*?height:\s*auto\s*!important;[\s\S]*?overflow:\s*visible\s*!important;/);
    assert.match(style, /\.ugc-card-overflow-compact \.ugc-subcategory-chip[\s\S]*?\.ugc-card-description[\s\S]*?\.ugc-card-more \{ display:none !important; \}/);
    assert.doesNotMatch(style, /\.ugc-card-overflow-compact \.ugc-card-actions\s*\{\s*display:\s*none/);
    assert.doesNotMatch(style, /\.ugc-card-overflow-compact \.ugc-publish-visibility\s*\{\s*display:\s*none/);
});

test("phone-only portrait sizing remains scoped to community UGC calculator cards", () => {
    const phoneStart = style.lastIndexOf("/* Mobile-only UGC catalogue cards:");
    const fallbackStart = style.indexOf("/* Responsive UGC card collision fallback:");
    const phone = style.slice(phoneStart, fallbackStart);
    assert.match(phone, /@media\s*\(max-width:\s*640px\)/);
    assert.match(phone, /#ugcCommunitySection #ugcCalculatorGrid \.ugc-calculator-card\s*\{[\s\S]*?min-height:\s*278px\s*!important/);
    assert.doesNotMatch(phone, /\.worth-it-profile-favourite-grid\s*\{/);
});

test("catalogue observation reruns after populated and empty renders, including post-publish refresh", () => {
    assert.match(script, /host\.appendChild\(text\("p","ugc-empty",empty\)\);observeUgcCardLayouts\(host\);return;/);
    assert.match(script, /host\.appendChild\(card\);\s*\}\);\s*observeUgcCardLayouts\(host\);/);
    assert.match(script, /function publishCalculator\(id,visibility\)[\s\S]*?setActiveSort\("mine"\);await loadCatalog\(\);/);
    assert.match(script, /requestAnimationFrame\(\(\)=>requestAnimationFrame\(\(\)=>cards\.forEach\(fitUgcCardLayout\)\)\)/);
});
