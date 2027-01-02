import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";

const coreSource = readFileSync(new URL("../everyday-tools-extended.js", import.meta.url), "utf8");
const uiSource = readFileSync(new URL("../everyday-tools-extended-ui.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const routing = readFileSync(new URL("../routing.js", import.meta.url), "utf8");
const seoSource = readFileSync(new URL("../seo-routes.mjs", import.meta.url), "utf8");
const css = readFileSync(new URL("../everyday-tools.css", import.meta.url), "utf8");
const consoleAuditSource = readFileSync(new URL("../everyday-tools-console-audit.js", import.meta.url), "utf8");

function loadTools() {
    const window = {};
    vm.runInNewContext(coreSource, { window, TextEncoder, Uint8Array, ArrayBuffer });
    return window.WorthItExtendedTools;
}

test("EAN-13 and UPC-A barcode generation calculates and validates check digits", () => {
    const tools = loadTools();
    const ean = tools.generateEanBarcode("400638133393", "ean13");
    const upc = tools.generateEanBarcode("03600029145", "upca");
    assert.equal(ean.digits, "4006381333931");
    assert.equal(upc.digits, "036000291452");
    assert.equal(ean.modules.length, 95);
    assert.match(ean.svg, /<svg/);
    assert.match(ean.svg, /4006381333931/);
    assert.throws(() => tools.generateEanBarcode("4006381333932", "ean13"), /check digit/);
    assert.throws(() => tools.generateEanBarcode("abc", "upca"), /digits/);
});

test("UUID generation uses secure browser randomness and sets RFC 4122 version and variant bits", () => {
    const tools = loadTools();
    const uuid = tools.generateUuid({ getRandomValues(bytes) { bytes.fill(0); return bytes; } });
    assert.equal(uuid, "00000000-0000-4000-8000-000000000000");
    assert.match(tools.generateUuid({ randomUUID: () => "AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE" }),
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.throws(() => tools.generateUuid(null), /secure browser/);
});

test("SHA-256 hashes text and typed-array bytes through Web Crypto", async () => {
    const tools = loadTools();
    assert.equal(await tools.sha256Hex("abc", webcrypto),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    assert.equal(await tools.sha256Hex(new TextEncoder().encode("abc"), webcrypto),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    await assert.rejects(() => tools.sha256Hex("abc", null), /Web Crypto/);
});

test("XML formatter indents nested elements and preserves inline text", () => {
    const tools = loadTools();
    const formatted = tools.formatXml("<root><item>Worth It</item><empty/></root>", value => value);
    assert.equal(formatted, "<root>\n  <item>Worth It</item>\n  <empty/>\n</root>");
    assert.throws(() => tools.formatXml("", value => value), /Paste XML/);
    assert.throws(() => tools.formatXml("<root/>", null), /parser/);
});

test("YAML parser handles nested mappings, lists, strings and common scalar types", () => {
    const tools = loadTools();
    const parsed = tools.parseYaml("name: Worth It\nactive: true\ncount: 30\nitems:\n  - Calculator\n  - Converter\nowner:\n  city: Krusevac");
    assert.equal(JSON.stringify(parsed), JSON.stringify({
        name: "Worth It", active: true, count: 30, items: ["Calculator", "Converter"], owner: { city: "Krusevac" }
    }));
    const listObjects = tools.parseYaml("tools:\n  - name: QR\n    active: true\n  - name: UUID\n    active: false");
    assert.equal(JSON.stringify(listObjects), JSON.stringify({
        tools: [{ name: "QR", active: true }, { name: "UUID", active: false }]
    }));
    assert.throws(() => tools.parseYaml("name: one\nname: two"), /Duplicate YAML key/);
    assert.throws(() => tools.parseYaml("name:\n\tvalue: bad"), /tabs/);
    assert.throws(() => tools.parseYaml("data: &shared value"), /anchors/);
});

test("JSON to YAML output round-trips common objects and arrays", () => {
    const tools = loadTools();
    const source = { name: "Worth It", enabled: true, tools: ["QR", "UUID"], entries: [{ id: 1 }, { id: 2 }] };
    const yaml = tools.stringifyYaml(source);
    assert.match(yaml, /tools:\n  - QR\n  - UUID/);
    assert.equal(JSON.stringify(tools.parseYaml(yaml)), JSON.stringify(source));
});

test("HTML entity encoder treats input as text and decoder handles named and numeric references", () => {
    const tools = loadTools();
    const encoded = tools.encodeHtmlEntities("<Worth It & tools> '©'", true);
    assert.equal(encoded, "&lt;Worth It &amp; tools&gt; &#39;&#169;&#39;");
    assert.equal(tools.decodeHtmlEntities("&lt;Worth It &amp; tools&gt; &#169; &#x1F49C;"),
        "<Worth It & tools> © 💜");
    assert.equal(tools.decodeHtmlEntities("&unknown;"), "&unknown;");
});

test("CSS gradient and box-shadow helpers validate input and generate stable declarations", () => {
    const tools = loadTools();
    assert.equal(tools.buildCssGradient("#7657e8", "#38c5d8", 135, "linear"),
        "background: linear-gradient(135deg, #7657e8 0%, #38c5d8 100%);");
    assert.equal(tools.buildCssGradient("#fff", "#000", 0, "radial"),
        "background: radial-gradient(circle, #ffffff 0%, #000000 100%);");
    assert.equal(tools.buildCssBoxShadow({ x: 0, y: 12, blur: 28, spread: 0, color: "#000000", opacity: 0.18 }),
        "0px 12px 28px 0px rgba(0, 0, 0, 0.18)");
    assert.throws(() => tools.buildCssGradient("red", "#000000", 361, "linear"), /HEX color/);
    assert.throws(() => tools.buildCssBoxShadow({ x: 0, y: 0, blur: -1, spread: 0, color: "#000", opacity: 1 }), /range/);
});

test("XML formatting preserves mixed-content whitespace and safely handles quoted markup delimiters", () => {
    const tools = loadTools();
    const mixed = "<p>Hello <strong>Worth It</strong> again &amp; welcome.</p>";
    assert.equal(tools.formatXml(mixed, value => value), mixed,
        "mixed content must remain inline so text spacing is not changed");

    const attributes = '<root data-note="a > b"><child value="1"/></root>';
    assert.equal(tools.formatXml(attributes, value => value),
        '<root data-note="a > b">\n  <child value="1"/>\n</root>');

    const significantWhitespace = "<root> <child/> </root>";
    assert.equal(tools.formatXml(significantWhitespace, value => value), significantWhitespace,
        "whitespace-only text nodes must not be discarded or moved");

    const doctype = '<!DOCTYPE root [<!ENTITY note "a > b">]><root><child/></root>';
    assert.equal(tools.formatXml(doctype, value => value),
        '<!DOCTYPE root [<!ENTITY note "a > b">]>\n<root>\n  <child/>\n</root>');
});

test("YAML mappings safely preserve prototype-like keys and round-trip them", () => {
    const tools = loadTools();
    const parsed = tools.parseYaml("__proto__:\n  polluted: true\nconstructor: ordinary\nprototype: also-ordinary");
    assert.equal(Object.getPrototypeOf(parsed), null,
        "YAML mappings must not inherit a mutable user-controlled prototype");
    assert.equal(Object.hasOwn(parsed, "__proto__"), true);
    assert.equal(parsed.__proto__.polluted, true);
    assert.equal(parsed.constructor, "ordinary");
    assert.equal(parsed.prototype, "also-ordinary");

    const nested = tools.parseYaml("items:\n  - __proto__: safe\n    constructor: kept");
    assert.equal(Object.getPrototypeOf(nested.items[0]), null);
    assert.equal(nested.items[0].__proto__, "safe");
    assert.equal(nested.items[0].constructor, "kept");
    assert.deepEqual(JSON.parse(JSON.stringify(tools.parseYaml(tools.stringifyYaml(parsed)))),
        JSON.parse(JSON.stringify(parsed)));
});

test("YAML parser and writer stop safely at excessive input and nesting limits", () => {
    const tools = loadTools();
    const deepYaml = Array.from({ length: 52 }, (_, index) => "  ".repeat(index) + "level" + index + ":").join("\n") + "\nleaf: value";
    assert.throws(() => tools.parseYaml(deepYaml), /50-level safety limit/);
    assert.throws(() => tools.parseYaml("x".repeat(500001)), /500 KB safety limit/);

    let deepValue = "leaf";
    for (let index = 0; index < 52; index += 1) deepValue = { child: deepValue };
    assert.throws(() => tools.stringifyYaml(deepValue), /50-level safety limit/);
});

test("barcode image scanning validates file type, file size and decoded pixel dimensions", () => {
    assert.match(uiSource, /Choose a PNG, JPG, WebP or GIF image to scan/);
    assert.match(uiSource, /20 \* 1024 \* 1024/);
    assert.match(uiSource, /bitmap\.width \* bitmap\.height > 40000000/);
    assert.match(uiSource, /bitmap\.close\(\)/);
    assert.match(html, /id="etScannerFile" type="file" accept="image\/png,image\/jpeg,image\/webp,image\/gif"/);
});

test("browser console audit covers all thirty tools without side effects", () => {
    assert.ok(consoleAuditSource.includes("sectionCount === 30"));
    assert.ok(consoleAuditSource.includes("window.__WORTH_IT_TOOLS_AUDIT__"));
    assert.equal((consoleAuditSource.match(/await (?:run|info)\("/g) || []).length, 30,
        "the browser audit must run one check for each of the thirty tools");
    for (const id of [
        "timeZoneToolSection", "dateCalculatorSection", "textToolkitSection", "unitConverterSection",
        "jsonToolkitSection", "timestampConverterSection", "urlEncoderSection", "csvJsonConverterSection",
        "qrCodeGeneratorSection", "imageToolboxSection", "passwordGeneratorSection", "pdfToolkitSection",
        "colorToolkitSection", "textDiffCheckerSection", "percentageDiscountToolSection", "unitPriceComparatorSection",
        "stopwatchCountdownSection", "aspectRatioCalculatorSection", "markdownPreviewerSection", "randomListPickerSection",
        "barcodeGeneratorSection", "uuidGeneratorSection", "sha256ChecksumSection", "xmlFormatterSection",
        "yamlJsonConverterSection", "htmlEntityEncoderSection", "cssGradientGeneratorSection", "cssShadowGeneratorSection",
        "barcodeScannerSection", "faviconGeneratorSection"
    ]) assert.ok(consoleAuditSource.includes('"' + id + '"'), "audit is missing " + id);

    assert.doesNotMatch(consoleAuditSource, /\bgetUserMedia\s*\(/,
        "the audit must not request camera permission");
    assert.doesNotMatch(consoleAuditSource, /\bfetch\s*\(|XMLHttpRequest|localStorage|sessionStorage/,
        "the audit must not send or persist user data");
    assert.doesNotMatch(consoleAuditSource, /\.download\s*=/,
        "the audit must not trigger file downloads");
    assert.doesNotMatch(html, /everyday-tools-console-audit\.js/,
        "the audit script must not run automatically on normal page loads");
});

test("all ten additional utilities have standalone sections, routes, full copy and local-only UI", () => {
    const expected = [
        ["barcodeGeneratorSection", "/tools/barcode-generator", "openBarcodeGenerator", "etBarcodeTitle"],
        ["uuidGeneratorSection", "/tools/uuid-generator", "openUuidGenerator", "etUuidTitle"],
        ["sha256ChecksumSection", "/tools/sha-256-checksum-tool", "openSha256Tool", "etShaTitle"],
        ["xmlFormatterSection", "/tools/xml-formatter-validator", "openXmlFormatter", "etXmlTitle"],
        ["yamlJsonConverterSection", "/tools/yaml-json-converter", "openYamlJsonConverter", "etYamlTitle"],
        ["htmlEntityEncoderSection", "/tools/html-entity-encoder", "openHtmlEntityEncoder", "etEntityTitle"],
        ["cssGradientGeneratorSection", "/tools/css-gradient-generator", "openCssGradientGenerator", "etGradientTitle"],
        ["cssShadowGeneratorSection", "/tools/css-shadow-generator", "openCssShadowGenerator", "etShadowTitle"],
        ["barcodeScannerSection", "/tools/qr-barcode-scanner", "openBarcodeScanner", "etScannerTitle"],
        ["faviconGeneratorSection", "/tools/favicon-app-icon-generator", "openFaviconGenerator", "etFaviconTitle"]
    ];
    assert.equal((html.match(/class="section et-tool-page"/g) || []).length, 30);
    for (const [section, path, opener, heading] of expected) {
        assert.ok(html.includes('id="' + section + '"'), section);
        assert.ok(html.includes('id="' + heading + '"'), heading);
        assert.ok(routing.includes('"' + path + '": "' + opener + '"'), path);
        assert.ok(html.includes(opener + "FromMenu()"), opener);
        assert.ok(seoSource.includes('"' + path + '"'), "SEO manifest includes " + path);
    }
    assert.ok(html.includes('class="nav-overflow-item nav-tool-item" data-explore-tool onclick="openBarcodeGeneratorFromMenu()"'));
    assert.ok(html.includes('everyday-tools-extended.js?v=extended-tools-20261214b'));
    assert.ok(html.includes('everyday-tools-extended-ui.js?v=extended-tools-ui-20261214b'));
    assert.ok(uiSource.includes("window.BarcodeDetector"));
    assert.ok(uiSource.includes("navigator.mediaDevices.getUserMedia"));
    assert.ok(uiSource.includes("20 * 1024 * 1024"));
    assert.doesNotMatch(uiSource, /\.innerHTML\s*=/);
    assert.ok(css.includes(".et-gradient-preview"));
    assert.ok(css.includes(".et-scanner-video"));
    assert.ok(css.includes(".et-favicon-preview"));
});
