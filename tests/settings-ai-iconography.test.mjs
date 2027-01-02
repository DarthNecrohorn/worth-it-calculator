import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const themeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");
const styleCss = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const themeCssFinal = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");

test("Settings navigation buttons use crisp theme-aware SVG gears instead of emoji", () => {
  const desktopStart = html.indexOf('class="primary-navigation-item primary-settings-nav-item"');
  const mobileStart = html.indexOf('class="mobile-primary-navigation-item primary-settings-nav-item"');
  const desktop = html.slice(desktopStart, html.indexOf("</button>", desktopStart));
  const mobile = html.slice(mobileStart, html.indexOf("</button>", mobileStart));
  for (const button of [desktop, mobile]) {
    assert.ok(button, "Settings navigation button exists");
    assert.match(button, /aria-label="Settings"/);
    assert.ok(button.includes('<svg class="worth-it-icon worth-it-icon-settings"'));
    assert.ok(button.includes('stroke="currentColor"') || button.includes('<path'));
    assert.doesNotMatch(button, /⚙/u);
  }
});

test("AI Chat robot SVG is visibly larger without changing the launcher button dimensions", () => {
  assert.ok(themeCss.includes(
    ".ai-chat-nav-btn .worth-it-icon{width:clamp(22px,1.55em,26px);height:clamp(22px,1.55em,26px)}"
  ));
  const launcherRule = styleCss.match(/\.ai-chat-nav-btn\s*\{([^}]*)\}/)?.[1] || "";
  assert.doesNotMatch(launcherRule, /\b(?:width|height|min-width|max-width|min-height|max-height)\s*:/);
});

test("Settings gear drawing is enlarged without changing the responsive navigation button box", () => {
  assert.match(themeCssFinal, /\.primary-settings-nav-item > \.worth-it-icon-settings[\s\S]*?transform:\s*scale\(1\.18\)[\s\S]*?transform-box:\s*fill-box[\s\S]*?transform-origin:\s*center/);
});
