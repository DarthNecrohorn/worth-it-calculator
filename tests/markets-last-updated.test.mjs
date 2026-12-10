import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const marketsApi = readFileSync(new URL("../functions/api/markets.js", import.meta.url), "utf8");
const marketsUi = readFileSync(new URL("../markets-ui.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("cold-cache Markets responses return the same timestamp stored in Cache API", () => {
    assert.match(marketsApi, /const timestampedResponse = responseWithCacheTimestamp\(/);
    assert.match(marketsApi, /await cache\.put\(\s*resultCacheKey,\s*timestampedResponse\.clone\(\)/);
    assert.match(marketsApi, /return timestampedResponse;/);
    assert.match(marketsApi, /headers\.set\(\s*CACHE_TIMESTAMP_HEADER,/);
    assert.match(marketsApi, /const CACHE_TIMESTAMP_HEADER =\s*"X-Worth-It-Cache-Time"/);
});

test("Markets UI reads the server timestamp instead of using the page-open time", () => {
    assert.match(marketsUi, /response\.headers\.get\("X-Worth-It-Cache-Time"\)/);
    assert.match(marketsUi, /updateMarketsLastUpdated\(data\?\.cacheUpdatedAtMs\)/);
    assert.match(marketsUi, /date\.toLocaleString\(undefined,\s*\{\s*dateStyle: "medium",\s*timeStyle: "short"/);
    assert.match(html, /class="markets-block-header markets-block-header-updated"/);
    assert.match(html, /id="marketsLastUpdated"/);
    assert.match(html, /class="markets-last-updated"/);
});

test("the Markets last-updated label has a desktop right alignment and mobile fallback", () => {
    assert.match(marketsUi, /\.markets-block-header-updated\s*\{[\s\S]*?justify-content:space-between/);
    assert.match(marketsUi, /\.markets-last-updated\s*\{[\s\S]*?text-align:right/);
    assert.match(marketsUi, /@media \(max-width:640px\)[\s\S]*?\.markets-block-header-updated\s*\{[\s\S]*?align-items:flex-start/);
    assert.match(html, /last-updated=20261210a/);
});

test("Markets date formatting rejects missing timestamps and preserves the exact ISO instant", () => {
    const start = marketsUi.indexOf("function formatMarketsLastUpdated(");
    const end = marketsUi.indexOf("function updateMarketsLastUpdated(", start);
    assert.ok(start >= 0 && end > start, "Markets timestamp formatter exists");

    const format = vm.runInNewContext(
        marketsUi.slice(start, end) + "; formatMarketsLastUpdated;",
        { Date }
    );

    assert.equal(format(null), null);
    assert.equal(format("invalid"), null);

    const timestamp = Date.parse("2026-12-10T13:01:00.000Z");
    const formatted = format(timestamp);
    assert.equal(formatted.dateTime, "2026-12-10T13:01:00.000Z");
    assert.ok(formatted.label.length > 0);
});
