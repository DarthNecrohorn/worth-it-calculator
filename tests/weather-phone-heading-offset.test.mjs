import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../weather-compact.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("phone Weather heading and subtitle clear the fixed Home rail", () => {
    const latest = css.slice(css.lastIndexOf("/* 2026-12-14: keep the Weather heading"));
    assert.match(latest, /@media \\(max-width: 600px\\)/);
    assert.match(latest, /#weatherSection \\.section-header h2,[\\s\\S]*?#weatherSection \\.section-header p/);
    assert.match(latest, /margin-left: calc\\(var\\(--worth-it-home-rail-compact, 72px\\) \\+ 12px\\)/);
    assert.match(html, /weather-compact\\.css\\?v=[^"]*phone-heading-home-rail-offset=20261214a/);
});
