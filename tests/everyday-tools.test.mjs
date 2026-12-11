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

test("working-day calculations can include or exclude weekends and custom holidays", () => {
    const tools = loadTools();
    assert.equal(tools.addWorkingDays("2024-02-29", 2, {
        excludeWeekends: true,
        excludeHolidays: true,
        holidays: ["2024-03-01"]
    }), "2024-03-05");
    assert.equal(tools.addWorkingDays("2024-03-04", -1, { excludeWeekends: true }), "2024-03-01");
    assert.equal(tools.dateDifference("2024-02-28", "2024-03-04", {
        excludeWeekends: true, excludeHolidays: true, holidays: ["2024-03-01"]
    }).workingDays, 2);
    assert.equal(tools.dateDifference("2024-02-28", "2024-03-04", {
        excludeWeekends: false, excludeHolidays: true, holidays: ["2024-03-01"]
    }).workingDays, 4);
    assert.equal(tools.isValidDateOnly("2024-02-29"), true);
    assert.equal(tools.isValidDateOnly("2024-02-30"), false);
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

test("text toolkit removes duplicate lines, sorts and creates URL-friendly slugs", () => {
    const tools = loadTools();
    assert.equal(tools.transformText("Apple\nbanana\napple\nBanana", "duplicates"), "Apple\nbanana");
    assert.equal(tools.transformText("pear\nApple\nbanana", "sortAZ"), "Apple\nbanana\npear");
    assert.equal(tools.transformText("Apple\nbanana\npear", "sortZA"), "pear\nbanana\nApple");
    assert.equal(tools.transformText("  Café au lait / 東京! ", "slug"), "cafe-au-lait-東京");
});

test("find and replace treats special characters literally and supports case sensitivity", () => {
    const tools = loadTools();
    const first = tools.findReplaceText("Price $5.00 and $5.00", "$5.00", "€7");
    assert.equal(first.text, "Price €7 and €7");
    assert.equal(first.replacements, 2);
    const second = tools.findReplaceText("Apple apple", "apple", "pear", true);
    assert.equal(second.text, "Apple pear");
    assert.equal(second.replacements, 1);
    assert.equal(tools.findReplaceText("unchanged", "", "x").replacements, 0);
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

test("time-zone offset helper reports seasonal UTC offsets", () => {
    const tools = loadTools();
    const winter = new Date("2026-12-11T11:00:00.000Z");
    const summer = new Date("2026-07-11T10:00:00.000Z");
    assert.equal(tools.getTimeZoneOffsetMinutes(winter, "Europe/Belgrade"), 60);
    assert.equal(tools.getTimeZoneOffsetMinutes(summer, "Europe/Belgrade"), 120);
    assert.equal(tools.getTimeZoneOffsetMinutes(winter, "Asia/Tokyo"), 540);
    assert.equal(tools.getTimeZoneOffsetMinutes(winter, "Invalid/Zone"), null);
});

test("the four independent tool sections appear in order immediately after Ship Tracking", () => {
    const shipStart = html.indexOf('id="shipTrackingSection"');
    const intro = html.indexOf("Little tools that you might be useful");
    const divider = html.indexOf('class="et-tools-divider"', intro);
    const time = html.indexOf('id="timeZoneToolSection"');
    const date = html.indexOf('id="dateCalculatorSection"');
    const text = html.indexOf('id="textToolkitSection"');
    const json = html.indexOf('id="jsonToolkitSection"');
    const unit = html.indexOf('id="unitConverterSection"');
    const profile = html.indexOf('id="profileSection"');
    assert.ok(shipStart >= 0 && intro > shipStart && divider > intro);
    assert.ok(time > divider && date > time && text > date && json > text && unit > json && profile > unit);
    assert.match(html, /id="etTimeCompareCount"/);
    assert.match(html, /id="etDateCountdown"/);
    assert.match(html, /id="etHolidayDates"/);
    assert.match(html, /id="etTextFindReplace"/);
    assert.match(html, /data-et-text-action="duplicates"/);
    assert.match(html, /data-et-text-action="slug"/);
    assert.match(html, /data-et-json-action="format"/);
    assert.match(html, /data-et-json-action="minify"/);
    assert.match(html, /data-et-json-action="validate"/);
    assert.match(html, /data-et-json-action="tree"/);
    assert.doesNotMatch(html, /id="everydayToolsSection"/);
    assert.doesNotMatch(html, /WonderWorld|wonderWorldSection|wonderworld-game\.js|wonderworld-ui\.js|Explore, combine/);
    const ids = [...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]);
    assert.equal(ids.length, new Set(ids).size, "the page must not contain duplicate element IDs");
});

test("tool code is loaded before the router and safely handles local JSON and text only", () => {
    assert.ok(html.indexOf("everyday-tools.js") < html.indexOf("everyday-tools-ui.js"));
    assert.ok(html.indexOf("everyday-tools-ui.js") < html.indexOf("routing.js"));
    assert.match(routeSource, /"\/tools"\s*:\s*"openEverydayTools"/);
    assert.match(routeSource, /preserveCurrentRoute = name === "openShipTracking"[\s\S]{0,160}preserveRoute === true/);
    assert.match(uiSource, /openShipTracking\(\{ preserveRoute: true \}\)/);
    assert.match(routeSource, /path === "\/wonderworld"[\s\S]{0,80}legacy-redirect/);
    assert.match(uiSource, /openEverydayTools/);
    assert.match(uiSource, /JSON\.parse\(source\)/);
    assert.match(uiSource, /JSON\.stringify\(parsed/);
    assert.match(uiSource, /createElement\("details"\)/);
    assert.doesNotMatch(uiSource, /fetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|\.innerHTML\s*=/);
    assert.match(html, /Private by design/);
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