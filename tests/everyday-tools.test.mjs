import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const coreSource = readFileSync(new URL("../everyday-tools.js", import.meta.url), "utf8");
const uiSource = readFileSync(new URL("../everyday-tools-ui.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const routeSource = readFileSync(new URL("../routing.js", import.meta.url), "utf8");
const everydayCss = readFileSync(new URL("../everyday-tools.css", import.meta.url), "utf8");
const communityCss = readFileSync(new URL("../community-features.css", import.meta.url), "utf8");
const searchSource = readFileSync(new URL("../tools-menu-search.js", import.meta.url), "utf8");
const calculatorThemeCss = readFileSync(new URL("../community-features.css", import.meta.url), "utf8");
const ugcCss = readFileSync(new URL("../ugc-calculators.css", import.meta.url), "utf8");
const siteThemeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");

function loadTools() {
    const window = {};
    vm.runInNewContext(coreSource, { window, Intl, Date, Number, String, Array, Set, Object, Math, URL });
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

test("the hamburger menu lists thirty separate utility pages immediately after Ship Tracking", () => {
    const shipMenu = html.indexOf('onclick="openShipTrackingFromMenu()"');
    const heading = html.indexOf('class="nav-overflow-tools-heading"');
    const divider = html.indexOf('class="nav-overflow-tools-divider"');
    assert.ok(shipMenu >= 0 && heading > shipMenu && divider > heading);
    assert.match(html, /Little tools that you might find useful/);
    const menuNames = [
        "openTimeZoneToolFromMenu", "openDateCalculatorFromMenu", "openTextToolkitFromMenu",
        "openUnitConverterFromMenu", "openJsonToolkitFromMenu", "openTimestampConverterFromMenu",
        "openUrlEncoderFromMenu", "openCsvJsonConverterFromMenu", "openQrCodeGeneratorFromMenu",
        "openImageToolboxFromMenu", "openPasswordGeneratorFromMenu", "openPdfToolkitFromMenu",
        "openColorToolkitFromMenu", "openTextDiffCheckerFromMenu",
        "openPercentageDiscountCalculatorFromMenu", "openUnitPriceComparatorFromMenu",
        "openStopwatchCountdownFromMenu", "openAspectRatioCalculatorFromMenu",
        "openMarkdownPreviewerFromMenu", "openRandomListPickerFromMenu",
        "openBarcodeGeneratorFromMenu", "openUuidGeneratorFromMenu", "openSha256ToolFromMenu",
        "openXmlFormatterFromMenu", "openYamlJsonConverterFromMenu", "openHtmlEntityEncoderFromMenu",
        "openCssGradientGeneratorFromMenu", "openCssShadowGeneratorFromMenu", "openBarcodeScannerFromMenu",
        "openFaviconGeneratorFromMenu"
    ];
    let previous = divider;
    for (const name of menuNames) {
        const position = html.indexOf(name + "()", previous);
        assert.ok(position > previous, name + " should appear in the menu in order");
        previous = position;
    }
});

test("all thirty tools are standalone sections outside Ship Tracking", () => {
    const shipStart = html.indexOf('<section class="ship-tracking-section" id="shipTrackingSection"');
    const shipEnd = html.indexOf("</section>", shipStart);
    const profile = html.indexOf('id="profileSection"');
    const ids = [
        "timeZoneToolSection", "dateCalculatorSection", "textToolkitSection", "unitConverterSection",
        "jsonToolkitSection", "timestampConverterSection", "urlEncoderSection", "csvJsonConverterSection",
        "qrCodeGeneratorSection", "imageToolboxSection", "passwordGeneratorSection",
        "pdfToolkitSection", "colorToolkitSection", "textDiffCheckerSection",
        "percentageDiscountToolSection", "unitPriceComparatorSection", "stopwatchCountdownSection",
        "aspectRatioCalculatorSection", "markdownPreviewerSection", "randomListPickerSection",
        "barcodeGeneratorSection", "uuidGeneratorSection", "sha256ChecksumSection", "xmlFormatterSection",
        "yamlJsonConverterSection", "htmlEntityEncoderSection", "cssGradientGeneratorSection",
        "cssShadowGeneratorSection", "barcodeScannerSection", "faviconGeneratorSection"
    ];
    assert.ok(shipStart >= 0 && shipEnd > shipStart && profile > shipEnd);
    assert.doesNotMatch(html.slice(shipStart, shipEnd), /et-tool-page|et-tools-area|Little tools that you might find useful/);
    let previous = shipEnd;
    for (const id of ids) {
        const position = html.indexOf('id="' + id + '"');
        assert.ok(position > previous && position < profile, id + " should be its own section after Ship Tracking");
        assert.match(html.slice(position - 100, position + 100), /<section class="section et-tool-page"[^>]*style="display:none;"/);
        previous = position;
    }
    assert.match(html, /id="etTimeCompareCount"/);
    assert.match(html, /id="etDateCountdown"/);
    assert.match(html, /id="etHolidayDates"/);
    assert.match(html, /id="etTextFindReplace"/);
    assert.match(html, /id="etJsonInput"/);
    assert.match(html, /id="etTimestampInput"/);
    assert.match(html, /id="etUrlInput"/);
    assert.match(html, /id="etCsvJsonInput"/);
    assert.doesNotMatch(html, /id="everydayToolsSection"|id="everydayToolsArea"|Everyday Tools<\/strong>/);
    assert.doesNotMatch(html, /WonderWorld|wonderWorldSection|wonderworld-game\.js|wonderworld-ui\.js|Explore, combine/);
    const allIds = [...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]);
    assert.equal(allIds.length, new Set(allIds).size, "the page must not contain duplicate element IDs");
});

test("each utility has its own shareable route and the old tools routes redirect safely", () => {
    const routes = [
        ["/tools/time-zone-converter", "openTimeZoneTool"],
        ["/tools/date-calculator", "openDateCalculator"],
        ["/tools/text-toolkit", "openTextToolkit"],
        ["/tools/unit-converter", "openUnitConverter"],
        ["/tools/json-toolkit", "openJsonToolkit"],
        ["/tools/timestamp-converter", "openTimestampConverter"],
        ["/tools/url-encoder-decoder", "openUrlEncoder"],
        ["/tools/csv-json-converter", "openCsvJsonConverter"],
        ["/tools/qr-code-generator", "openQrCodeGenerator"],
        ["/tools/image-toolbox", "openImageToolbox"],
        ["/tools/password-generator", "openPasswordGenerator"],
        ["/tools/pdf-toolkit", "openPdfToolkit"],
        ["/tools/color-toolkit", "openColorToolkit"],
        ["/tools/text-diff-checker", "openTextDiffChecker"],
        ["/tools/percentage-discount-calculator", "openPercentageDiscountCalculator"],
        ["/tools/unit-price-comparator", "openUnitPriceComparator"],
        ["/tools/stopwatch-countdown-timer", "openStopwatchCountdown"],
        ["/tools/aspect-ratio-calculator", "openAspectRatioCalculator"],
        ["/tools/markdown-previewer", "openMarkdownPreviewer"],
        ["/tools/random-list-picker", "openRandomListPicker"],
        ["/tools/barcode-generator", "openBarcodeGenerator"],
        ["/tools/uuid-generator", "openUuidGenerator"],
        ["/tools/sha-256-checksum-tool", "openSha256Tool"],
        ["/tools/xml-formatter-validator", "openXmlFormatter"],
        ["/tools/yaml-json-converter", "openYamlJsonConverter"],
        ["/tools/html-entity-encoder", "openHtmlEntityEncoder"],
        ["/tools/css-gradient-generator", "openCssGradientGenerator"],
        ["/tools/css-shadow-generator", "openCssShadowGenerator"],
        ["/tools/qr-barcode-scanner", "openBarcodeScanner"],
        ["/tools/favicon-app-icon-generator", "openFaviconGenerator"]
    ];
    for (const [path, opener] of routes) {
        assert.match(routeSource, new RegExp('"' + path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '"\\s*:\\s*"' + opener + '"'));
        assert.match(uiSource, new RegExp(opener + ':'));
        assert.match(html, new RegExp(opener + 'FromMenu\\(\\)'));
    }
    assert.match(routeSource, /path === "\/wonderworld" \|\| path === "\/tools"[\s\S]{0,100}target: "\/tools\/time-zone-converter"/);
});

test("CSV parser handles quoted separators, escaped quotes, multiline fields and auto-detection", () => {
    const tools = loadTools();
    const input = 'name,notes\r\nAda,"comma, inside"\r\nGrace,"said ""hello""\nand left"\r\n';
    const rows = JSON.parse(tools.csvToJson(input, "auto", true, 2));
    assert.equal(rows.length, 2);
    assert.equal(rows[0].name, "Ada");
    assert.equal(rows[0].notes, "comma, inside");
    assert.equal(rows[1].notes, 'said "hello"\nand left');

    const semicolon = JSON.parse(tools.csvToJson("name;score\nA;10\nB;20", "auto", true));
    assert.equal(semicolon[1].score, "20");
    const arrays = JSON.parse(tools.csvToJson("a,b\n1,2", ",", false));
    assert.equal(arrays[0][0], "a");
    assert.equal(arrays[1][1], "2");
    assert.throws(() => tools.csvToJson('name,notes\nAda,"not closed', ",", true), /not closed/);
});

test("JSON to CSV uses stable columns and quotes values correctly", () => {
    const tools = loadTools();
    const csv = tools.jsonToCsv(JSON.stringify([
        { name: "Ada", note: "hello, world" },
        { name: "Grace", note: 'said "hello"' }
    ]), ",");
    assert.equal(csv, 'name,note\r\nAda,"hello, world"\r\nGrace,"said ""hello"""');
    assert.equal(tools.jsonToCsv('[["name","value"],["A","1"]]', ","), "name,value\r\nA,1");
    assert.throws(() => tools.jsonToCsv('{"name":"Ada"}', ","), /requires an array/);
});


test("percentage discount and percentage change calculations are correct",()=>{const x=loadTools(),discount=x.calculateDiscount(250,20),increase=x.calculatePercentageChange(80,100),decrease=x.calculatePercentageChange(100,75);assert.equal(x.calculatePercentageOf(250,20),50);assert.equal(discount.discountAmount,50);assert.equal(discount.finalPrice,200);assert.equal(discount.discountPercent,20);assert.equal(increase.change,20);assert.equal(increase.percentage,25);assert.equal(increase.direction,"increase");assert.equal(decrease.change,-25);assert.equal(decrease.percentage,-25);assert.equal(decrease.direction,"decrease");assert.equal(x.calculateDiscount(100,101),null);assert.equal(x.calculatePercentageChange(0,1),null);});
test("unit price comparator normalizes quantities and rejects mixed unit categories",()=>{const x=loadTools(),n=x.compareUnitPrices(250,500,"g",360,800,"g");assert.equal(n.perUnitA,500);assert.equal(n.perUnitB,450);assert.equal(n.winner,"b");assert.equal(n.unitLabel,"kg");assert.equal(x.compareUnitPrices(2,500,"ml",5,1,"l").winner,"a");assert.equal(x.compareUnitPrices(10,6,"item",20,12,"item").winner,"tie");assert.equal(x.compareUnitPrices(10,1,"kg",10,1,"l"),null);});
test("aspect ratio and countdown helpers cover standard ratios and boundaries",()=>{const x=loadTools();assert.equal(x.calculateAspectRatio(1920,1080,1280).ratio,"16:9");assert.equal(x.calculateAspectRatio(1920,1080,1280).targetHeight,720);assert.equal(x.calculateAspectRatio(1080,1920).ratio,"9:16");assert.equal(x.calculateAspectRatio(0,1080),null);assert.equal(x.countdownDurationMs(1,30),90000);assert.equal(x.countdownDurationMs(0,0),null);assert.equal(x.countdownDurationMs(1,60),null);assert.equal(x.formatTimerDuration(90560),"01:30.56");assert.equal(x.formatTimerDuration(3661000),"01:01:01.00");});
test("random list picker avoids previous items and removes duplicate entries",()=>{const x=loadTools(),n=x.pickRandomItems("Ada\nGrace\nLinus",2,{avoidRepeats:true,previousItems:["Ada"],random:()=>0}),shuffled=x.shuffleListItems("A\nB\nA\n\nC",()=>0);assert.equal(n.picked.length,2);assert.equal(n.picked[0],"Grace");assert.equal(n.picked[1],"Linus");assert.equal(n.remainingCount,0);assert.equal(shuffled.length,3);assert.equal(shuffled[0],"B");assert.equal(shuffled[1],"C");assert.equal(shuffled[2],"A");});
test("new standalone tool UI uses site theme tokens and safe Markdown DOM rendering",()=>{for(const id of ["etPercentResult","etCompareStatus","etTimerDisplay","etAspectRatioResult","etMarkdownPreview","etRandomResults"])assert.ok(html.includes('id="'+id+'"'));assert.match(uiSource,/function appendMarkdownInline/);assert.match(uiSource,/function renderMarkdownPreview/);assert.doesNotMatch(uiSource,/\.innerHTML\s*=/);assert.match(everydayCss,/background:\s*var\(--et-soft\)/);assert.match(everydayCss,/color:\s*var\(--text\)/);});

test("calculator scripts have no stray punctuation text node before them", () => {
    assert.ok(html.includes('<script src="calculators.js"></script>'));
    assert.ok(!html.includes(',<script src="calculators.js"></script>'));
});

test("timestamp, URL and CSV/JSON tools expose local browser-only controls", () => {
    assert.match(uiSource, /new Date\(milliseconds\)/);
    assert.match(uiSource, /encodeURIComponent\(source\)/);
    assert.match(uiSource, /decodeURIComponent\(source\)/);
    assert.match(uiSource, /TOOLS\.csvToJson\(source/);
    assert.match(uiSource, /TOOLS\.jsonToCsv\(source/);
    assert.match(uiSource, /setOptions\(\$\("etTimestampZone"\)/);
    assert.doesNotMatch(uiSource, /fetch\s*\(|XMLHttpRequest|localStorage|sessionStorage|\.innerHTML\s*=/);
});

test("all utility assets load before routing and inputs are not transmitted or persisted", () => {
    assert.ok(html.indexOf("everyday-tools.js") < html.indexOf("everyday-tools-ui.js"));
    assert.ok(html.indexOf("everyday-tools-ui.js") < html.indexOf("routing.js"));
    assert.match(routeSource, /"\/tools\/time-zone-converter"\s*:\s*"openTimeZoneTool"/);
    assert.match(uiSource, /function openToolPage\(sectionId\)/);
    assert.match(uiSource, /window\[name\] = \(\) => openToolPage\(sectionId\)/);
    assert.match(uiSource, /JSON\.parse\(source\)/);
    assert.match(uiSource, /JSON\.stringify\(parsed/);
    assert.match(uiSource, /createElement\("details"\)/);
    assert.match(html, /Private by design/);
});


test("standalone tool UI initializes without the removed hub and each menu button opens its own page", () => {
    const sectionIds = [
        "timeZoneToolSection", "dateCalculatorSection", "textToolkitSection", "unitConverterSection",
        "jsonToolkitSection", "timestampConverterSection", "urlEncoderSection", "csvJsonConverterSection",
        "qrCodeGeneratorSection", "imageToolboxSection", "passwordGeneratorSection",
        "pdfToolkitSection", "colorToolkitSection", "textDiffCheckerSection",
        "percentageDiscountToolSection", "unitPriceComparatorSection", "stopwatchCountdownSection",
        "aspectRatioCalculatorSection", "markdownPreviewerSection", "randomListPickerSection"
    ];
    const sections = sectionIds.map(id => ({ id, style: { display: "none" } }));
    const document = {
        getElementById(id) {
            return sections.find(section => section.id === id) || null;
        },
        querySelector(selector) {
            return selector === "#app > .et-tool-page" ? sections[0] : null;
        },
        querySelectorAll(selector) {
            return selector === "#app > section" ? sections : [];
        },
        documentElement: { classList: { remove() {} }, style: {} },
        body: { style: {} }
    };
    const window = {
        location: { pathname: "/", search: "", hash: "" },
        history: {
            state: {},
            pushState(state, _title, path) {
                this.state = state;
                window.location.pathname = path;
                window.location.search = "";
                window.location.hash = "";
            }
        },
        WorthItEverydayTools: loadTools(),
        scrollTo() {}
    };

    vm.runInNewContext(uiSource, {
        window, document, Intl, Date, Number, String, Array, Set, Object, Math
    });

    const menuOpeners = [
        ["openTimeZoneToolFromMenu", "timeZoneToolSection", "/tools/time-zone-converter"],
        ["openDateCalculatorFromMenu", "dateCalculatorSection", "/tools/date-calculator"],
        ["openTextToolkitFromMenu", "textToolkitSection", "/tools/text-toolkit"],
        ["openUnitConverterFromMenu", "unitConverterSection", "/tools/unit-converter"],
        ["openJsonToolkitFromMenu", "jsonToolkitSection", "/tools/json-toolkit"],
        ["openTimestampConverterFromMenu", "timestampConverterSection", "/tools/timestamp-converter"],
        ["openUrlEncoderFromMenu", "urlEncoderSection", "/tools/url-encoder-decoder"],
        ["openCsvJsonConverterFromMenu", "csvJsonConverterSection", "/tools/csv-json-converter"],
        ["openQrCodeGeneratorFromMenu", "qrCodeGeneratorSection", "/tools/qr-code-generator"],
        ["openImageToolboxFromMenu", "imageToolboxSection", "/tools/image-toolbox"],
        ["openPasswordGeneratorFromMenu", "passwordGeneratorSection", "/tools/password-generator"],
        ["openPdfToolkitFromMenu", "pdfToolkitSection", "/tools/pdf-toolkit"],
        ["openColorToolkitFromMenu", "colorToolkitSection", "/tools/color-toolkit"],
        ["openTextDiffCheckerFromMenu", "textDiffCheckerSection", "/tools/text-diff-checker"],
        ["openPercentageDiscountCalculatorFromMenu", "percentageDiscountToolSection", "/tools/percentage-discount-calculator"],
        ["openUnitPriceComparatorFromMenu", "unitPriceComparatorSection", "/tools/unit-price-comparator"],
        ["openStopwatchCountdownFromMenu", "stopwatchCountdownSection", "/tools/stopwatch-countdown-timer"],
        ["openAspectRatioCalculatorFromMenu", "aspectRatioCalculatorSection", "/tools/aspect-ratio-calculator"],
        ["openMarkdownPreviewerFromMenu", "markdownPreviewerSection", "/tools/markdown-previewer"],
        ["openRandomListPickerFromMenu", "randomListPickerSection", "/tools/random-list-picker"]
    ];

    for (const [opener, targetId, expectedPath] of menuOpeners) {
        assert.equal(typeof window[opener], "function", opener + " must be registered after the UI initializes");
        window[opener]();
        assert.equal(window.location.pathname, expectedPath, opener + " should set its own URL");
        for (const section of sections) {
            assert.equal(section.style.display, section.id === targetId ? "block" : "none",
                opener + " should show only " + targetId);
        }
    }
});


test("utility controls execute real text, unit, date, time-zone, JSON, timestamp, URL and CSV conversions", () => {
    class MockElement {
        constructor(id = "") {
            this.id = id;
            this.value = "";
            this.textContent = "";
            this.checked = false;
            this.hidden = false;
            this.style = {};
            this.dataset = {};
            this.children = [];
            this.listeners = Object.create(null);
            this.classList = { remove() {}, add() {} };
        }
        addEventListener(type, handler) {
            (this.listeners[type] ||= []).push(handler);
        }
        dispatch(type) {
            for (const handler of this.listeners[type] || []) handler({ target: this });
        }
        replaceChildren(...children) {
            this.children = [...children];
        }
        appendChild(child) {
            this.children.push(child);
            return child;
        }
        append(...children) {
            this.children.push(...children);
        }
        setAttribute(name, value) {
            this[name] = value;
        }
        toggleAttribute(name, force) {
            this[name] = force === undefined ? !this[name] : Boolean(force);
            return this[name];
        }
        closest() {
            return null;
        }
        focus() {}
        select() {}
        remove() {}
    }

    const sectionIds = [
        "timeZoneToolSection", "dateCalculatorSection", "textToolkitSection", "unitConverterSection",
        "jsonToolkitSection", "timestampConverterSection", "urlEncoderSection", "csvJsonConverterSection"
    ];
    const sections = sectionIds.map(id => {
        const section = new MockElement(id);
        section.style.display = "none";
        return section;
    });
    const elements = new Map();
    const getElement = id => {
        if (!elements.has(id)) elements.set(id, new MockElement(id));
        return elements.get(id);
    };
    getElement("etUnitCategory").value = "length";
    getElement("etUnitValue").value = "1";
    getElement("etDateMode").value = "difference";
    getElement("etDateExcludeWeekends").checked = true;
    getElement("etDateExcludeHolidays").checked = true;
    getElement("etTimeCompareCount").value = "3";
    getElement("etJsonIndent").value = "2";
    getElement("etTimestampUnit").value = "auto";
    getElement("etTimestampZone").value = "local";
    getElement("etUrlMode").value = "encode";
    getElement("etUrlType").value = "component";
    getElement("etCsvJsonMode").value = "csvToJson";
    getElement("etCsvDelimiter").value = "auto";
    getElement("etCsvHasHeaders").checked = true;

    const textButtons = [new MockElement("uppercase")];
    textButtons[0].dataset.etTextAction = "uppercase";
    const jsonButtons = ["format", "minify", "validate", "tree"].map(action => {
        const button = new MockElement(action);
        button.dataset.etJsonAction = action;
        return button;
    });
    const document = {
        getElementById(id) {
            return sections.find(section => section.id === id) || getElement(id);
        },
        querySelector(selector) {
            return selector === "#app > .et-tool-page" ? sections[0] : null;
        },
        querySelectorAll(selector) {
            if (selector === "#app > section") return sections;
            if (selector === "[data-et-text-action]") return textButtons;
            if (selector === "[data-et-json-action]") return jsonButtons;
            return [];
        },
        createElement() {
            return new MockElement();
        },
        documentElement: { classList: { remove() {} }, style: {} },
        body: { style: {} }
    };
    const window = {
        WorthItEverydayTools: loadTools(),
        scrollTo() {}
    };

    vm.runInNewContext(uiSource, {
        window, document, Intl, Date, Number, String, Array, Set, Object, Math, Blob
    });

    getElement("etTextInput").value = "hello world";
    getElement("etTextInput").dispatch("input");
    assert.equal(getElement("etTextWords").textContent, "2");
    textButtons[0].dispatch("click");
    assert.equal(getElement("etTextInput").value, "HELLO WORLD");

    getElement("etUnitValue").value = "2";
    getElement("etUnitValue").dispatch("input");
    assert.match(getElement("etUnitResult").textContent, /6\.56167979\s*ft/);

    assert.match(getElement("etDateResult").textContent, /calendar days/,
        "the date calculator should initialize a real date-difference result");

    getElement("etTimeFrom").value = "Europe/Belgrade";
    getElement("etTimeTo").value = "America/New_York";
    getElement("etTimeInput").value = "2026-12-11T12:00";
    getElement("etTimeInput").dispatch("input");
    assert.doesNotMatch(getElement("etTimeResult").textContent, /Choose a valid/,
        "the time-zone converter should convert a valid city time");

    getElement("etJsonInput").value = '{"name":"Ada","active":true}';
    jsonButtons.find(button => button.dataset.etJsonAction === "format").dispatch("click");
    assert.match(getElement("etJsonOutput").textContent, /"name": "Ada"/);
    assert.match(getElement("etJsonStatus").textContent, /Valid JSON/);

    getElement("etTimestampInput").value = "0";
    getElement("etTimestampInput").dispatch("input");
    assert.match(getElement("etTimestampResult").textContent, /1970/);

    getElement("etUrlInput").value = "hello world";
    getElement("etUrlConvert").dispatch("click");
    assert.equal(getElement("etUrlOutput").value, "hello%20world");

    getElement("etCsvJsonInput").value = "name,score\nAda,10";
    getElement("etCsvJsonConvert").dispatch("click");
    assert.match(getElement("etCsvJsonOutput").value, /"name": "Ada"/);
    assert.match(getElement("etCsvJsonStatus").textContent, /successfully/);
});


test("color toolkit converts HEX, RGB and HSL and calculates WCAG contrast", () => {
    const tools = loadTools();
    assert.equal(JSON.stringify(tools.hexToRgb("#fff")), JSON.stringify({ r: 255, g: 255, b: 255 }));
    assert.equal(JSON.stringify(tools.hexToRgb("#123456")), JSON.stringify({ r: 18, g: 52, b: 86 }));
    assert.equal(tools.hexToRgb("invalid"), null);
    assert.equal(tools.rgbToHex({ r: 255, g: 0, b: 16 }), "#FF0010");
    const hsl = tools.rgbToHsl({ r: 255, g: 0, b: 0 });
    assert.equal(Math.round(hsl.h), 0);
    assert.equal(Math.round(hsl.s), 100);
    assert.equal(Math.round(hsl.l), 50);
    assert.equal(tools.contrastRatio("#000000", "#FFFFFF"), 21);
    assert.equal(tools.contrastRatio("#FFFFFF", "#FFFFFF"), 1);
    assert.equal(tools.colorPalette("#7567DC").length, 8);
});

test("password generator uses a secure random source and includes selected character groups", () => {
    const tools = loadTools();
    let next = 11;
    const secureSource = {
        getRandomValues(buffer) {
            buffer[0] = next++ % 100;
            return buffer;
        }
    };
    const password = tools.generatePassword({
        length: 40, lowercase: true, uppercase: true, numbers: true, symbols: true
    }, secureSource);
    assert.equal(password.length, 40);
    assert.match(password, /[a-z]/);
    assert.match(password, /[A-Z]/);
    assert.match(password, /[2-9]/);
    assert.match(password, /[!@#$%^&*()_+=\[\]{}:,.?\-]/);
    assert.throws(() => tools.generatePassword({ length: 6 }, secureSource), /between 8 and 128/);
    assert.throws(() => tools.generatePassword({
        length: 20, lowercase: false, uppercase: false, numbers: false, symbols: false
    }, secureSource), /at least one/);
    assert.throws(() => tools.generatePassword({ length: 20 }, null), /secure random-number generator/);
});

test("PDF page range parser validates, expands and de-duplicates page selections", () => {
    const tools = loadTools();
    assert.equal(Array.from(tools.parsePageRanges("1-3,5,5,8-10", 10)).join(","), "0,1,2,4,7,8,9");
    assert.equal(Array.from(tools.parsePageRanges("", 3)).join(","), "0,1,2");
    assert.throws(() => tools.parsePageRanges("4-2", 5), /between 1 and 5/);
    assert.throws(() => tools.parsePageRanges("1,6", 5), /between 1 and 5/);
    assert.throws(() => tools.parsePageRanges("abc", 5), /page numbers/);
});

test("text diff checker identifies added, removed and unchanged lines", () => {
    const tools = loadTools();
    const result = tools.diffText("alpha\nsame\nremoved", "alpha\nsame\nadded\nlast");
    assert.equal(result.added, 2);
    assert.equal(result.removed, 1);
    assert.equal(result.unchanged, 2);
    assert.equal(Array.from(result.changes, change => change.type).join(","), "equal,equal,remove,add,add");
    const ignored = tools.diffText("Hello   world", "hello world", {
        ignoreWhitespace: true, ignoreCase: true
    });
    assert.equal(ignored.added, 0);
    assert.equal(ignored.removed, 0);
    assert.equal(ignored.unchanged, 1);
    assert.throws(() => tools.diffText("a\n".repeat(801), "b"), /too large/);
});

test("vendored QR code generator creates a real QR matrix and SVG output", () => {
    const source = readFileSync(new URL("../vendor/qrcode-generator.js", import.meta.url), "utf8");
    const sandbox = {};
    vm.runInNewContext(source, sandbox);
    assert.equal(typeof sandbox.qrcode, "function");
    const qr = sandbox.qrcode(0, "M");
    qr.addData("https://worth-it-calculator.pages.dev");
    qr.make();
    assert.ok(qr.getModuleCount() >= 21);
    assert.match(qr.createSvgTag({ cellSize: 8, margin: 4, scalable: true }), /<svg/);
});


test("utility menu search runs on every page and filters matching buttons until cleared", () => {
    const labels = [
        "Time Zone Converter Compare world clocks",
        "Date Calculator Plan dates and working days",
        "Text Toolkit Clean and transform text",
        "Unit Converter Convert everyday measurements",
        "JSON Toolkit Format and validate JSON",
        "Timestamp Converter Convert Unix timestamps",
        "URL Encoder / Decoder Encode and decode URL text",
        "CSV / JSON Converter Convert tables and JSON",
        "QR Code Generator Create QR codes for text, links and Wi-Fi",
        "Image Toolbox Resize and convert images",
        "Password Generator Create strong random passwords",
        "PDF Toolkit Merge, extract, reorder and rotate pages",
        "Color Toolkit Build palettes and check contrast",
        "Text Diff Checker Compare two versions of text",
        "Percentage & Discount Calculator Calculate percentages, discounts and price changes",
        "Unit Price Comparator Compare prices by weight, volume or item",
        "Stopwatch & Countdown Timer Track elapsed time, laps and countdowns",
        "Aspect Ratio Calculator Calculate image, video and screen proportions",
        "Markdown Previewer Write Markdown and preview formatted text",
        "Random List Picker Pick random items or shuffle a list",
"Barcode Generator Create EAN-13 and UPC-A barcodes",
"UUID Generator Generate secure random IDs",
"SHA-256 Checksum Tool Hash text and files locally",
"XML Formatter & Validator Format and validate XML documents",
"YAML ↔ JSON Converter Convert YAML and JSON formats",
"HTML Entity Encoder Encode and decode HTML entities",
"CSS Gradient Generator Build live CSS gradients",
"CSS Shadow Generator Create CSS box shadows",
"QR & Barcode Scanner Scan codes with a supported camera",
"Favicon & App Icon Generator Create PNG icons in six sizes"
    ];
    let buttons = labels.map(textContent => ({ textContent, hidden: false }));
    const handlers = {};
    let mutationCallback;
    const nav = {};
    class MockMutationObserver {
        constructor(callback) { mutationCallback = callback; }
        observe(target, options) {
            assert.equal(target, nav);
            assert.equal(options.childList, true);
            assert.equal(options.subtree, true);
        }
    }
    let search = { id: "navToolsSearch", value: "", dataset: {} };
    let statusWrites = 0;
    const status = {
        _text: "",
        get textContent() { return this._text; },
        set textContent(value) { statusWrites += 1; this._text = value; }
    };
    const document = {
        documentElement: { dataset: {} },
        addEventListener(type, callback) { (handlers[type] ||= []).push(callback); },
        getElementById(id) {
            if (id === "navToolsSearch") return search;
            if (id === "navToolSearchResults") return status;
            return null;
        },
        querySelector(selector) { return selector === ".nav-inner" ? nav : null; },
        querySelectorAll(selector) {
            return selector === ".nav-tool-item" ? buttons : [];
        }
    };

    // No Everyday Tools page is provided: navigation search must work globally.
    vm.runInNewContext(searchSource, { document, String, Array, MutationObserver: MockMutationObserver });

    const emit = (type, target = search, extra = {}) => {
        for (const handler of handlers[type] || []) {
            handler({ type, target, stopPropagation() {}, ...extra });
        }
    };
    const input = value => {
        search.value = value;
        emit("input");
    };

    input("QR");
    assert.equal(buttons.filter(button => !button.hidden).length, 2);
    assert.match(buttons.find(button => !button.hidden).textContent, /^QR Code Generator/);
    assert.equal(status.textContent, "2 of 30 tools");

    buttons[8].textContent = "QR Code Generator Create códigos QR";
    input("codigo");
    assert.equal(buttons.filter(button => !button.hidden).length, 1);
    assert.match(buttons.find(button => !button.hidden).textContent, /^QR Code Generator/);

    input("time");
    const timeMatches = buttons.filter(button => !button.hidden);
    assert.equal(timeMatches.length, 3);
    assert.match(timeMatches[0].textContent, /^Time Zone Converter/);
    assert.match(timeMatches[1].textContent, /^Timestamp Converter/);
    assert.match(timeMatches[2].textContent, /^Stopwatch & Countdown Timer/);
    assert.equal(status.textContent, "3 of 30 tools");

    input("timestamp");
    assert.equal(buttons.filter(button => !button.hidden).length, 1);
    assert.match(buttons.find(button => !button.hidden).textContent, /^Timestamp Converter/);
    assert.equal(status.textContent, "1 of 30 tools");

    input("uuid"); assert.equal(buttons.filter(button => !button.hidden).length, 1);
    assert.match(buttons.find(button => !button.hidden).textContent, /^UUID Generator/);
    input("sha-256"); assert.equal(buttons.filter(button => !button.hidden).length, 1);
    assert.match(buttons.find(button => !button.hidden).textContent, /^SHA-256 Checksum Tool/);
    input("css gradient"); assert.equal(buttons.filter(button => !button.hidden).length, 1);
    assert.match(buttons.find(button => !button.hidden).textContent, /^CSS Gradient Generator/);
    input("resize");
    assert.equal(buttons.filter(button => !button.hidden).length, 1);
    assert.match(buttons.find(button => !button.hidden).textContent, /^Image Toolbox/);
    input("discount");assert.equal(buttons.filter(button=>!button.hidden).length,1);
    assert.match(buttons.find(button=>!button.hidden).textContent,/^Percentage & Discount Calculator/);
    input("aspect ratio");assert.equal(buttons.filter(button=>!button.hidden).length,1);
    assert.match(buttons.find(button=>!button.hidden).textContent,/^Aspect Ratio Calculator/);
    input("markdown");assert.equal(buttons.filter(button=>!button.hidden).length,1);
    assert.match(buttons.find(button=>!button.hidden).textContent,/^Markdown Previewer/);
    input("not-a-tool");
    assert.equal(buttons.filter(button => !button.hidden).length, 0);
    assert.equal(status.textContent, "No tools found");

    search.value = "qr";
    emit("keydown", search, { key: "Escape" });
    assert.equal(search.value, "");
    assert.equal(buttons.filter(button => !button.hidden).length, 30);
    assert.equal(status.textContent, "30 tools");

    // Replacing the menu creates new controls; delegated events query the fresh list.
    buttons = labels.map(textContent => ({ textContent, hidden: false }));
    search = { id: "navToolsSearch", value: "", dataset: {} };
    input("timestamp");
    assert.equal(buttons.filter(button => !button.hidden).length, 1);
    assert.match(buttons.find(button => !button.hidden).textContent, /^Timestamp Converter/);
    assert.equal(status.textContent, "1 of 30 tools");

    // The observer reapplies an active query when the open menu is redrawn.
    search.value = "QR Code Generator";
    buttons = labels.map(textContent => ({ textContent, hidden: false }));
    mutationCallback([{ target: nav }]);
    assert.equal(buttons.filter(button => !button.hidden).length, 1);
    assert.match(buttons.find(button => !button.hidden).textContent, /^QR Code Generator/);
    assert.equal(status.textContent, "1 of 30 tools");
    const writesBeforeObserverStatusChange = statusWrites;
    mutationCallback([{ target: status }]);
    assert.equal(statusWrites, writesBeforeObserverStatusChange,
        "status text mutations must not retrigger the menu observer");
    assert.match(everydayCss, /\.nav-links\.open \.nav-tool-item\[hidden\]\s*\{\s*display:\s*none !important;/);
});

test("QR contact cards build escaped vCard data and validate optional details", () => {
    const tools = loadTools();
    const card = tools.buildVCardContact({
        name: "Ava, Smith",
        organization: "Worth; It",
        phone: "+381 (60) 123-4567",
        email: "ava@example.com",
        website: "https://example.com/contact"
    });
    assert.ok(card.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\n"));
    assert.ok(card.includes("FN:Ava\\, Smith"));
    assert.ok(card.includes("ORG:Worth\\; It"));
    assert.ok(card.includes("TEL;TYPE=VOICE:+381601234567"));
    assert.ok(card.includes("EMAIL:ava@example.com"));
    assert.ok(card.includes("URL:https://example.com/contact"));
    assert.ok(card.endsWith("END:VCARD"));
    assert.throws(() => tools.buildVCardContact({}), /full name/);
    assert.throws(() => tools.buildVCardContact({ name: "Ava", email: "not-an-email" }), /valid contact email/);
    assert.throws(() => tools.buildVCardContact({ name: "Ava", website: "javascript:alert(1)" }), /valid contact website/);
});

test("PDF custom page order preserves the requested sequence and rejects duplicates", () => {
    const tools = loadTools();
    assert.equal(Array.from(tools.parsePageOrder("3,1,2,4-6", 6)).join(","), "2,0,1,3,4,5");
    assert.equal(Array.from(tools.parsePageOrder("", 3)).join(","), "0,1,2");
    assert.throws(() => tools.parsePageOrder("3,1,3", 5), /appears more than once/);
    assert.throws(() => tools.parsePageOrder("1,7", 6), /between 1 and 6/);
    assert.throws(() => tools.parsePageOrder("2-x", 6), /explicit page order/);
});

test("image toolbox exposes rotate and flip controls and applies them to the canvas transform", () => {
    assert.match(html, /id="etImageRotation"/);
    assert.match(html, /id="etImageFlipHorizontal"/);
    assert.match(html, /id="etImageFlipVertical"/);
    assert.ok(uiSource.includes("context.rotate(rotation * Math.PI / 180)"));
    assert.ok(uiSource.includes('$("etImageFlipHorizontal")?.checked'));
    assert.ok(uiSource.includes('$("etImageFlipVertical")?.checked'));
    assert.ok(uiSource.includes("context.drawImage(imageBitmap, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight)"));
});

test("advanced utility options are present and PDF output branches are kept independent", () => {
    assert.match(html, /Little tools that you might find useful/);
    assert.match(html, /id="navToolsSearch"/);
    assert.match(html, /id="navToolSearchResults"/);
    assert.match(html, /value="contact">Contact card/);
    assert.ok(html.includes('value="reorder">Reorder / remove pages'));
    const extractBranch = uiSource.indexOf('if (mode === "extract")');
    const rotateBranch = uiSource.indexOf('else if (mode === "rotate")', extractBranch);
    const reorderBranch = uiSource.indexOf('else if (mode === "reorder")', rotateBranch);
    assert.ok(extractBranch >= 0 && rotateBranch > extractBranch && reorderBranch > rotateBranch,
        "PDF extract, rotate and reorder operations must have distinct branches");
    assert.ok(searchSource.includes("function updateToolMenuSearch(search)"));
    assert.ok(searchSource.includes("text.includes(query)"));
    assert.ok(html.includes('src="/tools-menu-search.js?v=global-live-tool-search-20261211c"'));
});


test("desktop calculator catalogues scroll independently while phone pages keep normal scrolling", () => {
    assert.ok(calculatorThemeCss.includes("#calculatorGrid.calculator-grid"));
    assert.ok(calculatorThemeCss.includes("max-height: min(72vh, 760px);"));
    assert.ok(calculatorThemeCss.includes("overflow-y: auto;"));
    assert.ok(calculatorThemeCss.includes("@media (max-width: 780px)"));
    assert.ok(calculatorThemeCss.includes("overflow: visible !important;"));

    assert.ok(ugcCss.includes("#ugcCalculatorGrid.ugc-calculator-grid"));
    assert.ok(ugcCss.includes("max-height: min(72vh, 760px);"));
    assert.ok(ugcCss.includes("overflow-y: auto;"));
    assert.ok(ugcCss.includes("@media (max-width: 780px)"));
    assert.ok(ugcCss.includes("overflow: visible !important;"));
    assert.ok(ugcCss.includes(".calculator-explore-stage > .calculator-explore-panel"));
    assert.ok(ugcCss.includes("height: auto !important;"));
    assert.ok(ugcCss.includes("overflow-y: visible !important;"));

    const basicGrid = html.indexOf('id="calculatorGrid"');
    const basicToolbar = html.indexOf('class="calculator-toolbar"');
    const communitySort = html.indexOf('class="ugc-sort-tabs"');
    const communityGrid = html.indexOf('id="ugcCalculatorGrid"');
    assert.ok(basicToolbar >= 0 && basicToolbar < basicGrid, "basic calculator filters remain outside the scrolling grid");
    assert.ok(communitySort >= 0 && communitySort < communityGrid, "UGC sorting remains outside the scrolling grid");
});

test("Custom Theme contrast tokens cover built-in cards, UGC and every Everyday Tools page", () => {
    assert.ok(calculatorThemeCss.includes("html[data-worth-it-custom-theme] #calculatorGrid > .calc-card"));
    assert.ok(calculatorThemeCss.includes("var(--worth-it-theme-card-text"));
    assert.ok(calculatorThemeCss.includes("html[data-worth-it-custom-theme] .et-tool-page .et-card"));
    assert.ok(ugcCss.includes("html[data-worth-it-custom-theme] .ugc-calculator-card"));
    assert.ok(ugcCss.includes("var(--worth-it-theme-card-heading"));
    assert.ok(ugcCss.includes("html[data-worth-it-custom-theme] .ugc-maker-card"));
    assert.ok(siteThemeCss.includes("body .et-tool-page .et-card"));
    assert.ok(siteThemeCss.includes("body .et-tool-page .et-button-primary"));
    assert.ok(siteThemeCss.includes("body .ugc-detail-header"));
    assert.ok(siteThemeCss.includes('data-worth-it-card-style="glass"'));
});

test("useful-tools search field has a clear, accessible touch target", () => {
    assert.ok(everydayCss.includes(".nav-tools-search-wrap::before"));
    assert.ok(everydayCss.includes("min-height: 46px;"));
    assert.ok(everydayCss.includes("font-size: 14px;"));
    assert.match(html, /aria-label="Search the useful tools"/);
});


test("built-in calculator descriptions remain readable on phones above the primary action", () => {
    assert.ok(communityCss.includes("#calculatorGrid > .calc-card p"));
    assert.ok(communityCss.includes("display: -webkit-box !important;"));
    assert.ok(communityCss.includes("-webkit-line-clamp: 3;"));
    assert.ok(communityCss.includes("min-height: 180px !important;"));
    assert.ok(communityCss.includes("min-height: 36px !important;"));
});


test("PDF Toolkit keeps the selected page count in scope for its completion status", () => {
    const start = uiSource.indexOf("function bindPdfTool");
    const end = uiSource.indexOf("function renderTextDiff", start);
    assert.ok(start >= 0 && end > start, "PDF Toolkit handler must be present");
    const handler = uiSource.slice(start, end);
    assert.match(handler, /let selectedPageCount = 0;/);
    assert.match(handler, /selectedPageCount = selected\.length;/);
    assert.match(handler, /selectedPageCount \+ " page\(s\) extracted successfully\."/);
    assert.match(handler, /selectedPageCount \+ " page\(s\) rotated successfully\."/);
    assert.match(handler, /selectedPageCount \+ " page\(s\) reordered successfully/);
    assert.equal((handler.match(/selected\.length/g) || []).length, 1,
        "the block-scoped selected array must not be referenced after its block");
});
