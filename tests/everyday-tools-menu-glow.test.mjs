import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const themeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");

test("all thirty Little tools use one shared Dark/Light default-theme menu glow", () => {
    const menuStart = html.indexOf('<div class="nav-links" id="navLinks"');
    const headerStart = html.indexOf('<nav class="nav">', menuStart);
    assert.ok(menuStart >= 0 && headerStart > menuStart, "the Explore sidebar menu exists before the header");

    const menu = html.slice(menuStart, headerStart);
    const toolButtonCount = (menu.match(/class="nav-overflow-item nav-tool-item"/g) || []).length;
    assert.equal(toolButtonCount, 30, "the full Little tools collection lives in Explore");

    const selector = "html:not([data-worth-it-custom-theme]) #navLinks.nav-links.open .nav-tool-item:is(";
    const ruleStart = themeCss.indexOf(selector);
    assert.ok(ruleStart >= 0, "all tool menu buttons receive a high-specificity standard-theme glow rule");
    const ruleEnd = themeCss.indexOf("}", ruleStart);
    assert.ok(ruleEnd > ruleStart, "the shared glow rule is complete");
    const rule = themeCss.slice(ruleStart, ruleEnd);

    assert.ok(rule.includes("border-color: var(--worth-it-hover-glow, var(--primary, #7c5cff)) !important;"));
    assert.ok(rule.includes("0 0 0 1px color-mix(in srgb, var(--worth-it-hover-glow"));
    assert.ok(rule.includes("52%, transparent)"));
    assert.ok(rule.includes("0 0 17px color-mix(in srgb, var(--worth-it-hover-glow"));
    assert.ok(rule.includes("44%, transparent)"));
    assert.ok(!rule.includes("data-theme="),
        "the same shared rule covers both Dark Default and Light Default");

    assert.ok(themeCss.includes('html[data-worth-it-custom-theme][data-worth-it-hover-effect="glow"]'),
        "Custom Theme glow remains governed by its own selected preset");
    assert.ok(themeCss.includes('html[data-worth-it-custom-theme][data-worth-it-hover-effect="none"]'),
        "Custom Theme users who disable glow keep that preference");
    assert.ok(html.includes("nav-tool-glow-parity-20261214a"),
        "the updated theme stylesheet is cache-busted");
});
