import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const themeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");

test("all thirty Little tools use one shared Dark/Light default-theme menu glow", () => {
    const navStart = html.indexOf('<nav class="nav">');
    const navEnd = html.indexOf("</nav>", navStart);
    assert.ok(navStart >= 0 && navEnd > navStart, "the primary navigation exists");

    const nav = html.slice(navStart, navEnd);
    const buttons = [...nav.matchAll(/<button\\b(?=[^>]*class="nav-overflow-item nav-tool-item")[^>]*>/g)];
    assert.equal(buttons.length, 30, "the full Little tools collection is present");

    const glowRule = themeCss.match(
        /html:not\\(\\[data-worth-it-custom-theme\\]\\) #navLinks\\.nav-links\\.open \\.nav-tool-item:is\\([\\s\\S]*?\\):not\\(\\:disabled\\)\\s*\\{([\\s\\S]*?)\\}/
    );
    assert.ok(glowRule, "all tool menu buttons receive a high-specificity standard-theme glow rule");

    const declarations = glowRule[1];
    assert.match(declarations, /border-color:\\s*var\\(--worth-it-hover-glow,\\s*var\\(--primary,\\s*#7c5cff\\)\\)/);
    assert.match(declarations, /0 0 0 1px color-mix\\(in srgb, var\\(--worth-it-hover-glow/);
    assert.match(declarations, /52%, transparent\\)/);
    assert.match(declarations, /0 0 17px color-mix\\(in srgb, var\\(--worth-it-hover-glow/);
    assert.match(declarations, /44%, transparent\\)/);

    assert.doesNotMatch(glowRule[0], /data-theme=/,
        "the same shared rule covers both Dark Default and Light Default");
    assert.match(themeCss, /html\\[data-worth-it-custom-theme\\]\\[data-worth-it-hover-effect="glow"\\]/,
        "Custom Theme glow remains governed by its own selected preset");
    assert.match(themeCss, /html\\[data-worth-it-custom-theme\\]\\[data-worth-it-hover-effect="none"\\]/,
        "Custom Theme users who disable glow keep that preference");
    assert.ok(html.includes("nav-tool-glow-parity-20261214a"),
        "the updated theme stylesheet is cache-busted");
});
