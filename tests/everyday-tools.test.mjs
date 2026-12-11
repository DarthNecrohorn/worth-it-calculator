import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const coreSource = readFileSync(new URL("../everyday-tools.js", import.meta.url), "utf8");
const uiSource = readFileSync(new URL("../everyday-tools-ui.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const routeSource = readFileSync(new URL("../routing.js", import.meta.url), "utf8");

function loadTools() {
    const window = {};
    vm.runInNewContext(coreSource, { window, Intl, Date, Number, String, Array, Set, Object, Math });
    return window.WorthItEverydayTools;
}

test("unit converter provides everyday measurement groups", () => {
    const tools = loadTools();
    assert.deepEqual(Object.keys(tools.UNIT_GROUPS), [
        "length", "mass", "temperature", "area", "volume", "speed", "digital"
    ]);
    for (const group of Object.values(tools.UNIT_GROUPS)) {
        assert.ok(group.units.length >= 3);
    }
});

test("length, mass, area and volume conversions use standard factors", () => {
    const tools = loadTools();
    assert.equal(tools.convertUnit(100, "length", "cm", "m"), 1);
    assert.equal(tools.convertUnit(1, "length", "mi", "km"), 1.609344);
    assert.equal(tools.convertUnit(1, "mass", "kg", "lb"), 2.20462262185);
    assert.equal(tools.convertUnit(1, "area", "ha", "m2"), 10000);
    assert.equal(tools.convertUnit(1, "volume", "gal", "l"), 3.785411784);
});

test("temperature conversions handle scale differences and reject below absolute zero", () => {
    const tools = loadTools();
    assert.equal(tools.convertUnit(0, "temperature", "c", "f"), 32);
    assert.equal(tools.convertUnit(100, "temperature", "c", "f"), 212);
    assert.equal(tools.convertUnit(32, "temperature", "f", "c"), 0);
    assert.equal(tools.convertUnit(-274, "temperature", "c", "k"), null);
});

test("digital conversion distinguishes decimal and binary units", () => {
    const tools = loadTools();
    assert.equal(tools.convertUnit(1, "digital", "kb", "b"), 1000);
    assert.equal(tools.convertUnit(1, "digital", "kib", "b"), 1024);
    assert.equal(tools.convertUnit(1, "digital", "gb", "mb"), 1000);
});

test("invalid unit values and unknown units return null", () => {
    const tools = loadTools();
    assert.equal(tools.convertUnit("not a number", "length", "m", "km"), null);
    assert.equal(tools.convertUnit(4, "unknown", "m", "km"), null);
    assert.equal(tools.convertUnit(4, "length", "m", "furlong"), null);
});

test("date difference handles leap years and counts business days", () => {
    const tools = loadTools();
    const result = tools.dateDifference("2024-02-28", "2024-03-04");
    assert.equal(result.calendarDays, 5);
    assert.equal(result.businessDays, 3);
    assert.equal(result.weeks, 0);
    assert.equal(result.remainingDays, 5);
    assert.equal(tools.dateDifference("2024-03-04", "2024-02-28").calendarDays, 5);
    assert.equal(tools.dateDifference("2024-02-30", "2024-03-01"), null);
});

test("date addition and subtraction handle month boundaries and leap day", () => {
    const tools = loadTools();
    assert.equal(tools.addCalendarDays("2024-02-28", 1), "2024-02-29");
    assert.equal(tools.addCalendarDays("2024-02-29", 1), "2024-03-01");
    assert.equal(tools.addCalendarDays("2025-01-01", -1), "2024-12-31");
    assert.equal(tools.addCalendarDays("2025-01-01", 1.5), null);
    assert.equal(tools.addCalendarDays("2025-01-01", 100001), null);
});

test("text statistics count Unicode words, lines and estimated reading time", () => {
    const tools = loadTools();
    const result = tools.countText("Hello, world!\nZašto je ovo korisno? 😊");
    assert.equal(result.words, 6);
    assert.equal(result.lines, 2);
    assert.equal(result.sentences, 2);
    assert.equal(result.characters, Array.from("Hello, world!\nZašto je ovo korisno? 😊").length);
    assert.equal(result.charactersNoSpaces, Array.from("Hello,world!Zaštojeovokorisno?😊").length);
    assert.equal(result.readingMinutes, 1);
    assert.equal(tools.countText("   ").words, 0);
});

test("text transformations preserve content while applying requested formatting", () => {
    const tools = loadTools();
    assert.equal(tools.transformText("hello world", "uppercase"), "HELLO WORLD");
    assert.equal(tools.transformText("HELLO WORLD", "lowercase"), "hello world");
    assert.equal(tools.transformText("hello world from worth it", "title"), "Hello World From Worth It");
    assert.equal(tools.transformText("  hello   world  \n\n\n next  ", "clean"), "hello world\n\nnext");
});

test("time-zone menus keep UTC first, auto-select the device zone and place Belgrade sixth", () => {
    const tools = loadTools();
    assert.equal(tools.TIME_ZONES[0][0], "UTC", "UTC should remain the first available time zone");
    assert.equal(tools.TIME_ZONES.findIndex(([zone]) => zone === "Europe/Belgrade"), 5,
        "Belgrade should be the sixth option, not the first");
    assert.match(uiSource, /const localZone = Intl\.DateTimeFormat\(\)\.resolvedOptions\(\)\.timeZone;/,
        "the starting time zone should be detected automatically from the browser");
    assert.match(uiSource, /setOptions\(\$\("etTimeFrom"\), zones, startingZone\)/,
        "the detected time zone should be selected when it is available");
    assert.match(uiSource, /function localDateTimeValue\(date\) \{[\s\S]*?date\.getHours\(\)[\s\S]*?date\.getMinutes\(\)/,
        "the initial clock value should use the same local time as the automatically selected zone");
    assert.match(uiSource, /\$\("etTimeInput"\)\.value = localDateTimeValue\(today\)/,
        "the time converter should initialize using the local date-time helper");
});

test("time zone conversion applies offsets and daylight-saving rules", () => {
    const tools = loadTools();
    const winter = tools.localDateTimeToInstant("2026-12-11T12:00", "Europe/Belgrade");
    assert.ok(winter instanceof Date);
    assert.equal(winter.toISOString(), "2026-12-11T11:00:00.000Z");
    assert.match(tools.formatInTimeZone(winter, "America/New_York"), /06:00/);
    const summer = tools.localDateTimeToInstant("2026-07-11T12:00", "Europe/Belgrade");
    assert.equal(summer.toISOString(), "2026-07-11T10:00:00.000Z");
    assert.equal(tools.localDateTimeToInstant("2026-03-29T02:30", "Europe/Belgrade"), null,
        "nonexistent local clock times during the spring DST jump should be rejected");
});

test("ambiguous autumn clock times choose the earlier occurrence", () => {
    const tools = loadTools();
    const result = tools.localDateTimeToInstant("2026-10-25T02:30", "Europe/Belgrade");
    assert.ok(result instanceof Date);
    assert.equal(result.toISOString(), "2026-10-25T00:30:00.000Z");
});

test("Everyday Tools replaces the game section and provides the four utilities", () => {
    assert.match(html, /id="everydayToolsSection"/);
    assert.match(html, /id="etUnitCategory"/);
    assert.match(html, /id="etDateMode"/);
    assert.match(html, /id="etTimeInput"/);
    assert.match(html, /id="etTextInput"/);
    assert.match(html, /Everyday Tools/);
    assert.match(html, /Quick tools for everyday tasks/);
    assert.doesNotMatch(html, /WonderWorld|wonderWorldSection|wonderworld-game\.js|wonderworld-ui\.js|Explore, combine/);
    const ids = [...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]);
    assert.equal(ids.length, new Set(ids).size, "the page must not contain duplicate element IDs");
});

test("tools are loaded before the route resolver and do not send input to external services", () => {
    assert.ok(html.indexOf("everyday-tools.js") < html.indexOf("everyday-tools-ui.js"));
    assert.ok(html.indexOf("everyday-tools-ui.js") < html.indexOf("routing.js"));
    assert.match(routeSource, /"\/tools"\s*:\s*"openEverydayTools"/);
    assert.match(routeSource, /path === "\/wonderworld"[\s\S]{0,80}legacy-redirect/);
    assert.match(uiSource, /openEverydayTools/);
    assert.doesNotMatch(uiSource, /fetch\s*\(|XMLHttpRequest|localStorage|sessionStorage/);
    assert.match(html, /Private by design/);
});