import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const settings = readFileSync(new URL("../settings.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");

test("old UI scale preference is cleared and the site starts at standard A size", () => {
    assert.match(html, /localStorage\.removeItem\("worthItUIScale"\)/);
    assert.match(html, /dataset\.uiScale = "normal"/);
    assert.match(html, /setProperty\("--ui-scale", "1"\)/);
    assert.match(settings, /function setUIScale\(\)\s*\{[\s\S]*?setProperty\("--ui-scale", "1"\)/);
    assert.doesNotMatch(html, /id="size(?:Small|Normal|Large|XL)Btn"/);
    assert.doesNotMatch(html, /id="settingsPageSize(?:Small|Normal|Large|XL)Btn"/);
    assert.doesNotMatch(settings, /sizeSmallBtn|settingsPageSizeSmallBtn/);
    assert.match(css, /zoom:\s*var\(--ui-scale,1\)/);
    assert.doesNotMatch(css, /COMMUNITY CHAT — LOCK PHONE PANEL TO THE A− SCALE/);
});

test("compact and full Settings retain guidance but show only device-appropriate instructions", () => {
    assert.equal((html.match(/How to zoom in/g) || []).length, 2);
    assert.equal((html.match(/Computer with a mouse/g) || []).length, 2);
    assert.equal((html.match(/Keyboard only \\(no mouse\\)/g) || []).length, 2);
    assert.equal((html.match(/Phone or tablet/g) || []).length, 2);
    assert.equal((html.match(/pinch apart to zoom in/g) || []).length, 2);
    assert.match(html, /Ctrl<\\/kbd>\\s*\\+\\s*<kbd>0<\\/kbd> to reset zoom/);

    /* Desktop hides the phone/tablet instruction in both Settings surfaces. */
    assert.ok(themeCss.includes("@media (min-width:701px)"));
    assert.ok(themeCss.includes("body .settings-panel .settings-zoom-help > p:nth-of-type(3)"));
    assert.ok(themeCss.includes("body .worth-it-settings-zoom-help > .worth-it-settings-zoom-method:nth-of-type(3)"));

    /* Phone/tablet hides computer and keyboard instructions in the full Settings view.
       The compact popover already hides its first two instructions in its phone media rule. */
    assert.ok(themeCss.includes("@media (max-width:700px)"));
    assert.ok(themeCss.includes("body .worth-it-settings-zoom-help > .worth-it-settings-zoom-method:nth-of-type(1)"));
    assert.ok(themeCss.includes("body .worth-it-settings-zoom-help > .worth-it-settings-zoom-method:nth-of-type(2)"));
    assert.match(themeCss, /body \.settings-panel \.settings-zoom-help > p:nth-of-type\(1\)[\\s\\S]*?display:none !important/);

    assert.match(html, /site-theme-system\\.css\\?v=[^"']*zoom-help-device-specific=20261211a/);
});
