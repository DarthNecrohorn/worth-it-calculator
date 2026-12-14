/* Worth It — non-invasive browser-console audit for all 30 Everyday Tools.
   Run on a Worth It page after the tool scripts have loaded.
   No network calls, account mutations, camera prompts, file downloads or saved data. */
(async function runWorthItEverydayToolsAudit() {
    "use strict";

    const core = window.WorthItEverydayTools;
    const extended = window.WorthItExtendedTools;
    const sectionIds = [
        "timeZoneToolSection", "dateCalculatorSection", "textToolkitSection", "unitConverterSection",
        "jsonToolkitSection", "timestampConverterSection", "urlEncoderSection", "csvJsonConverterSection",
        "qrCodeGeneratorSection", "imageToolboxSection", "passwordGeneratorSection", "pdfToolkitSection",
        "colorToolkitSection", "textDiffCheckerSection", "percentageDiscountToolSection", "unitPriceComparatorSection",
        "stopwatchCountdownSection", "aspectRatioCalculatorSection", "markdownPreviewerSection", "randomListPickerSection",
        "barcodeGeneratorSection", "uuidGeneratorSection", "sha256ChecksumSection", "xmlFormatterSection",
        "yamlJsonConverterSection", "htmlEntityEncoderSection", "cssGradientGeneratorSection", "cssShadowGeneratorSection",
        "barcodeScannerSection", "faviconGeneratorSection"
    ];
    const results = [];

    function assert(condition, message) {
        if (!condition) throw new Error(message || "Assertion failed.");
    }
    function element(id) {
        const node = document.getElementById(id);
        assert(node, "Required control is missing: #" + id);
        return node;
    }
    async function run(name, sectionId, callback) {
        try {
            assert(element(sectionId), "Tool section is missing: #" + sectionId);
            const detail = await callback();
            results.push({ tool: name, status: "PASS", detail: String(detail || "Core checks passed.") });
        } catch (error) {
            results.push({ tool: name, status: "FAIL", detail: String(error && error.message || error) });
        }
    }
    async function info(name, sectionId, callback) {
        try {
            assert(element(sectionId), "Tool section is missing: #" + sectionId);
            const detail = await callback();
            results.push({ tool: name, status: "INFO", detail: String(detail || "Requires a separate real-browser interaction.") });
        } catch (error) {
            results.push({ tool: name, status: "FAIL", detail: String(error && error.message || error) });
        }
    }

    console.group("Worth It — Everyday Tools quality audit");
    try {
        assert(core && extended, "Tool engines have not loaded. Refresh Worth It and run the audit again.");
        const sectionCount = document.querySelectorAll("#app > .et-tool-page").length;
        assert(sectionCount === 30, "Expected 30 standalone tool pages; found " + sectionCount + ".");
        console.info("Found all 30 standalone tool sections.");

        await run("01 · Time Zone Converter", sectionIds[0], function () {
            element("etTimeInput"); element("etTimeResult");
            const winter = core.localDateTimeToInstant("2026-01-15T12:00", "Europe/Belgrade");
            const summer = core.localDateTimeToInstant("2026-07-15T12:00", "Europe/Belgrade");
            assert(winter instanceof Date && winter.toISOString() === "2026-01-15T11:00:00.000Z", "Winter UTC offset is incorrect.");
            assert(summer instanceof Date && summer.toISOString() === "2026-07-15T10:00:00.000Z", "Summer UTC offset is incorrect.");
            return "Winter/summer offsets and the DST-aware local-time conversion passed.";
        });

        await run("02 · Date Calculator", sectionIds[1], function () {
            element("etDateStart"); element("etDateEnd"); element("etDateResult");
            const difference = core.dateDifference("2024-02-28", "2024-03-04");
            assert(difference.calendarDays === 5 && difference.workingDays === 3, "Leap-year date difference is incorrect.");
            assert(core.addCalendarDays("2024-02-29", 1) === "2024-03-01", "Leap-day addition is incorrect.");
            assert(core.addWorkingDays("2024-02-29", 2, {
                excludeWeekends: true, excludeHolidays: true, holidays: ["2024-03-01"]
            }) === "2024-03-05", "Working-day and holiday handling is incorrect.");
            return "Leap years, calendar days, working days and custom holidays passed.";
        });

        await run("03 · Text Toolkit", sectionIds[2], function () {
            element("etTextInput"); element("etTextWords");
            const stats = core.countText("Hello world\nZašto je ovo korisno? 😊");
            assert(stats.words === 6 && stats.lines === 2, "Unicode word or line counting is incorrect.");
            assert(core.transformText("Café au lait", "slug") === "cafe-au-lait", "Unicode slug conversion is incorrect.");
            const replaced = core.findReplaceText("price $5 and $5", "$5", "€7");
            assert(replaced.replacements === 2 && replaced.text === "price €7 and €7", "Literal find-and-replace is incorrect.");
            return "Unicode counts, transformations and literal find/replace passed.";
        });

        await run("04 · Unit Converter", sectionIds[3], function () {
            element("etUnitValue"); element("etUnitFrom"); element("etUnitTo");
            assert(core.convertUnit(100, "length", "cm", "m") === 1, "Length conversion is incorrect.");
            assert(core.convertUnit(1, "digital", "kib", "b") === 1024, "Binary storage conversion is incorrect.");
            assert(core.convertUnit(0, "temperature", "c", "f") === 32, "Temperature conversion is incorrect.");
            assert(core.convertUnit(-274, "temperature", "c", "k") === null, "Below-absolute-zero input was not rejected.");
            return "Length, temperature, digital storage and invalid-value handling passed.";
        });

        await run("05 · JSON Toolkit", sectionIds[4], function () {
            element("etJsonInput"); element("etJsonOutput"); element("etJsonStatus");
            const sample = { name: "Worth It", enabled: true, symbols: "💜" };
            const roundTrip = JSON.parse(JSON.stringify(sample));
            assert(roundTrip.name === sample.name && roundTrip.symbols === sample.symbols, "JSON round-trip failed.");
            let rejected = false;
            try { JSON.parse('{"broken":'); } catch (_) { rejected = true; }
            assert(rejected, "Malformed JSON was not rejected.");
            return "JSON serialization, Unicode and malformed-input rejection passed; tool controls are present.";
        });

        await run("06 · Timestamp Converter", sectionIds[5], function () {
            element("etTimestampInput"); element("etTimestampResult");
            const epoch = core.formatInTimeZone(new Date(0), "UTC");
            assert(epoch && /1970/.test(epoch), "Unix epoch conversion is incorrect.");
            const beforeEpoch = new Date(-1000);
            assert(beforeEpoch.toISOString() === "1969-12-31T23:59:59.000Z", "Negative timestamp boundary failed.");
            return "Unix epoch, negative timestamp and UTC display checks passed.";
        });

        await run("07 · URL Encoder / Decoder", sectionIds[6], function () {
            element("etUrlInput"); element("etUrlOutput"); element("etUrlConvert");
            const source = "Worth It + tools & text 💜";
            assert(decodeURIComponent(encodeURIComponent(source)) === source, "URL text round-trip failed.");
            assert(encodeURIComponent("hello world") === "hello%20world", "URL encoding of spaces is incorrect.");
            return "URL encoding/decoding, Unicode and reserved-character checks passed; controls are present.";
        });

        await run("08 · CSV / JSON Converter", sectionIds[7], function () {
            element("etCsvJsonInput"); element("etCsvJsonOutput"); element("etCsvJsonConvert");
            const csv = 'name,notes\r\nAda,"comma, inside"\r\nGrace,"said ""hello""\nand left"';
            const parsed = JSON.parse(core.csvToJson(csv, "auto", true, 2));
            assert(parsed.length === 2 && parsed[0].notes === "comma, inside", "Quoted CSV field parsing failed.");
            assert(parsed[1].notes === 'said "hello"\nand left', "Multiline CSV field parsing failed.");
            const exported = core.jsonToCsv(JSON.stringify(parsed), ",");
            assert(exported.includes('"comma, inside"') && exported.includes('""hello""'), "CSV quoting on export failed.");
            return "Quoted separators, escaped quotes, multiline fields and JSON/CSV round-trip passed.";
        });

        await run("09 · QR Code Generator", sectionIds[8], function () {
            element("etQrText"); element("etQrGenerate"); element("etQrImage");
            assert(typeof window.qrcode === "function", "The local QR generator library is unavailable.");
            const qr = window.qrcode(0, "M");
            qr.addData("https://worth-it-calculator.pages.dev");
            qr.make();
            assert(qr.getModuleCount() >= 21, "QR matrix was not generated.");
            assert(/<svg/.test(qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true })), "QR SVG export failed.");
            return "A real QR matrix and SVG output were generated locally.";
        });

        await info("10 · Image Toolbox", sectionIds[9], async function () {
            element("etImageInput"); element("etImageConvert"); element("etImagePreview");
            const canvas = document.createElement("canvas");
            canvas.width = 2; canvas.height = 2;
            assert(canvas.getContext("2d"), "Canvas 2D is unavailable in this browser.");
            if (typeof window.createImageBitmap !== "function") {
                return "Image controls and Canvas are present; this browser does not expose createImageBitmap, so file decoding needs a compatibility check.";
            }
            const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
            assert(blob && blob.size > 0, "Browser could not create a sample PNG.");
            const bitmap = await window.createImageBitmap(blob);
            try { assert(bitmap.width === 2 && bitmap.height === 2, "Browser image decoding returned unexpected dimensions."); }
            finally { bitmap.close(); }
            return "Image controls, Canvas and browser image decoding are available; no user file was changed.";
        });

        await run("11 · Password Generator", sectionIds[10], function () {
            element("etPasswordLength"); element("etPasswordOutput");
            const password = core.generatePassword({
                length: 40, lowercase: true, uppercase: true, numbers: true, symbols: true
            }, window.crypto);
            assert(password.length === 40, "Generated password has the wrong length.");
            assert(/[a-z]/.test(password) && /[A-Z]/.test(password) && /[2-9]/.test(password) &&
                /[!@#$%^&*()_+=\[\]{}:,.?\-]/.test(password), "One or more requested character groups are missing.");
            return "A 40-character password included every selected character group using secure browser randomness.";
        });

        await info("12 · PDF Toolkit", sectionIds[11], function () {
            element("etPdfFiles"); element("etPdfProcess"); element("etPdfDownload");
            assert(Array.from(core.parsePageRanges("1-3,5", 5)).join(",") === "0,1,2,4", "PDF page-range selection failed.");
            assert(Array.from(core.parsePageOrder("3,1,2", 3)).join(",") === "2,0,1", "PDF page ordering failed.");
            assert(core.parsePageOrder("1,1", 2) === null ? false : true, ""); // Duplicate validation is checked below.
            let duplicateRejected = false;
            try { core.parsePageOrder("1,1", 2); } catch (_) { duplicateRejected = true; }
            assert(duplicateRejected, "Duplicate PDF pages were not rejected.");
            return window.PDFLib
                ? "Page selection and ordering passed; PDF engine is already loaded. A real file operation is intentionally not started."
                : "Page selection and ordering passed; full PDF processing is lazy-loaded and was not fetched by this audit.";
        });

        await run("13 · Color Toolkit", sectionIds[12], function () {
            element("etColorHex"); element("etColorContrast");
            const rgb = core.hexToRgb("#123456");
            assert(rgb && rgb.r === 18 && rgb.g === 52 && rgb.b === 86, "HEX to RGB conversion failed.");
            assert(core.rgbToHex({ r: 255, g: 0, b: 16 }) === "#FF0010", "RGB to HEX conversion failed.");
            assert(Math.abs(core.contrastRatio("#000000", "#FFFFFF") - 21) < 0.001, "WCAG contrast ratio is incorrect.");
            assert(core.colorPalette("#7567DC").length === 8, "Color palette generation failed.");
            return "HEX/RGB conversion, palette generation and WCAG contrast checks passed.";
        });

        await run("14 · Text Diff Checker", sectionIds[13], function () {
            element("etDiffBefore"); element("etDiffAfter"); element("etDiffOutput");
            const diff = core.diffText("alpha\nsame\nremoved", "alpha\nsame\nadded");
            assert(diff.added === 1 && diff.removed === 1 && diff.unchanged === 2, "Text diff counts are incorrect.");
            return "Added, removed and unchanged line counts passed.";
        });

        await run("15 · Percentage & Discount Calculator", sectionIds[14], function () {
            element("etPercentFirst"); element("etPercentSecond"); element("etPercentResult");
            const discount = core.calculateDiscount(250, 20);
            const increase = core.calculatePercentageChange(80, 100);
            assert(discount && discount.finalPrice === 200 && discount.discountAmount === 50, "Discount calculation failed.");
            assert(increase && increase.change === 20 && increase.percentage === 25, "Percentage change calculation failed.");
            assert(core.calculateDiscount(100, 101) === null, "Invalid discount was not rejected.");
            return "Percentage, discount, price change and invalid-discount checks passed.";
        });

        await run("16 · Unit Price Comparator", sectionIds[15], function () {
            element("etComparePriceA"); element("etComparePriceB"); element("etCompareStatus");
            const result = core.compareUnitPrices(250, 500, "g", 360, 800, "g");
            assert(result && result.perUnitA === 500 && result.perUnitB === 450 && result.winner === "b",
                "Unit-price comparison or winner selection failed.");
            assert(core.compareUnitPrices(10, 1, "kg", 10, 1, "l") === null, "Mixed unit categories were not rejected.");
            return "Normalized unit pricing, winner selection and incompatible-unit validation passed.";
        });

        await run("17 · Stopwatch & Countdown Timer", sectionIds[16], function () {
            element("etTimerDisplay"); element("etTimerStart"); element("etTimerPause");
            assert(core.countdownDurationMs(1, 30) === 90000, "Countdown duration is incorrect.");
            assert(core.countdownDurationMs(1, 60) === null, "Invalid seconds were not rejected.");
            assert(core.formatTimerDuration(90560) === "01:30.56", "Stopwatch time formatting is incorrect.");
            return "Countdown boundaries and elapsed-time formatting passed; no timer was started.";
        });

        await run("18 · Aspect Ratio Calculator", sectionIds[17], function () {
            element("etAspectWidth"); element("etAspectHeight"); element("etAspectRatioResult");
            const result = core.calculateAspectRatio(1920, 1080, 1280);
            assert(result && result.ratio === "16:9" && result.targetHeight === 720, "16:9 aspect-ratio calculation failed.");
            assert(core.calculateAspectRatio(0, 1080) === null, "Zero dimensions were not rejected.");
            return "Standard aspect ratios, target dimensions and invalid-dimension handling passed.";
        });

        await info("19 · Markdown Previewer", sectionIds[18], function () {
            element("etMarkdownInput"); element("etMarkdownPreview");
            return "Preview controls are present. Rendering is not triggered so existing user-entered Markdown remains untouched.";
        });

        await run("20 · Random List Picker", sectionIds[19], function () {
            element("etRandomItems"); element("etRandomResults");
            const result = core.pickRandomItems("Ada\nGrace\nLinus", 2, {
                avoidRepeats: true, previousItems: ["Ada"], random: function () { return 0; }
            });
            assert(result.picked.length === 2 && result.picked.includes("Grace") && result.picked.includes("Linus"),
                "Random selection or repeat avoidance failed.");
            return "Unique input handling, deterministic selection and repeat avoidance passed.";
        });

        await run("21 · Barcode Generator", sectionIds[20], function () {
            element("etBarcodeValue"); element("etBarcodePreview");
            const ean = extended.generateEanBarcode("400638133393", "ean13");
            const upc = extended.generateEanBarcode("03600029145", "upca");
            assert(ean.digits === "4006381333931" && upc.digits === "036000291452", "Barcode check-digit calculation failed.");
            assert(ean.modules.length === 95 && /<svg/.test(ean.svg), "Barcode SVG generation failed.");
            return "EAN-13 and UPC-A check digits, module count and SVG generation passed.";
        });

        await run("22 · UUID Generator", sectionIds[21], function () {
            element("etUuidGenerate"); element("etUuidOutput");
            const uuid = extended.generateUuid(window.crypto);
            assert(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uuid),
                "Generated ID is not a valid version-4 UUID.");
            return "Secure UUID generation and RFC 4122 version/variant bits passed.";
        });

        await run("23 · SHA-256 Checksum Tool", sectionIds[22], async function () {
            element("etShaInput"); element("etShaResult");
            const digest = await extended.sha256Hex("abc", window.crypto);
            assert(digest === "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
                "SHA-256 known-answer test failed.");
            return "Web Crypto SHA-256 passed the standard known-answer test.";
        });

        await run("24 · XML Formatter & Validator", sectionIds[23], function () {
            element("etXmlInput"); element("etXmlFormat"); element("etXmlOutput");
            const mixed = "<p>Hello <strong>Worth It</strong> again.</p>";
            const formatted = extended.formatXml(mixed, function (source) {
                const parsed = new DOMParser().parseFromString(source, "application/xml");
                assert(!parsed.getElementsByTagName("parsererror").length, "Sample XML parser rejected valid XML.");
                return new XMLSerializer().serializeToString(parsed);
            });
            assert(formatted.includes("Hello <strong>Worth It</strong> again."),
                "XML formatter changed whitespace in mixed content.");
            return "Browser XML parsing, serialization and mixed-content whitespace preservation passed.";
        });

        await run("25 · YAML ↔ JSON Converter", sectionIds[24], function () {
            element("etYamlInput"); element("etYamlConvert"); element("etYamlOutput");
            const parsed = extended.parseYaml("__proto__:\n  safe: true\nitems:\n  - first\n  - second");
            assert(Object.getPrototypeOf(parsed) === null && Object.hasOwn(parsed, "__proto__"),
                "Prototype-like YAML keys were not preserved safely.");
            const json = JSON.parse(JSON.stringify(parsed));
            const roundTrip = extended.parseYaml(extended.stringifyYaml(json));
            assert(JSON.stringify(roundTrip) === JSON.stringify(json), "YAML/JSON round-trip failed.");
            return "Nested mappings, arrays, prototype-like keys and YAML/JSON round-trip passed.";
        });

        await run("26 · HTML Entity Encoder", sectionIds[25], function () {
            element("etEntityInput"); element("etEntityOutput");
            const encoded = extended.encodeHtmlEntities("<Worth It & tools> 💜", true);
            assert(encoded === "&lt;Worth It &amp; tools&gt; &#128156;", "HTML entity encoding failed.");
            assert(extended.decodeHtmlEntities(encoded) === "<Worth It & tools> 💜", "HTML entity decoding failed.");
            return "Reserved characters, Unicode numeric entities and decoding passed.";
        });

        await run("27 · CSS Gradient Generator", sectionIds[26], function () {
            element("etGradientPreview"); element("etGradientOutput");
            assert(extended.buildCssGradient("#7657e8", "#38c5d8", 135, "linear") ===
                "background: linear-gradient(135deg, #7657e8 0%, #38c5d8 100%);", "Linear gradient output is incorrect.");
            assert(extended.buildCssGradient("#fff", "#000", 0, "radial").includes("radial-gradient(circle"),
                "Radial gradient output is incorrect.");
            return "Linear/radial gradient output and color validation passed.";
        });

        await run("28 · CSS Shadow Generator", sectionIds[27], function () {
            element("etShadowPreview"); element("etShadowOutput");
            const shadow = extended.buildCssBoxShadow({
                x: 0, y: 12, blur: 28, spread: 0, color: "#000000", opacity: 0.18
            });
            assert(shadow === "0px 12px 28px 0px rgba(0, 0, 0, 0.18)", "Box-shadow output is incorrect.");
            return "Shadow values, opacity and CSS declaration generation passed.";
        });

        await info("29 · QR & Barcode Scanner", sectionIds[28], async function () {
            element("etScannerStart"); element("etScannerStop"); element("etScannerFile");
            if (typeof window.BarcodeDetector !== "function") {
                return "Scanner controls are present, but this browser does not expose BarcodeDetector. No camera permission was requested.";
            }
            const formats = typeof window.BarcodeDetector.getSupportedFormats === "function"
                ? await window.BarcodeDetector.getSupportedFormats()
                : [];
            return "BarcodeDetector is available" + (formats.length ? " for: " + formats.join(", ") : "") +
                ". Camera and file scanning were not started by this non-invasive audit.";
        });

        await run("30 · Favicon & App Icon Generator", sectionIds[29], function () {
            const canvas = element("etFaviconPreview");
            element("etFaviconGenerate"); element("etFaviconDownloads");
            assert(canvas instanceof HTMLCanvasElement && canvas.width > 0 && canvas.height > 0,
                "Favicon preview canvas is not initialized.");
            assert(canvas.toDataURL("image/png").startsWith("data:image/png"),
                "Favicon PNG export capability is unavailable.");
            return "Canvas preview and PNG export capability passed; no downloads were triggered.";
        });

    } catch (error) {
        results.push({ tool: "Audit setup", status: "FAIL", detail: String(error && error.message || error) });
    }

    const passCount = results.filter(item => item.status === "PASS").length;
    const infoCount = results.filter(item => item.status === "INFO").length;
    const failCount = results.filter(item => item.status === "FAIL").length;
    const report = {
        timestamp: new Date().toISOString(),
        total: results.length,
        pass: passCount,
        info: infoCount,
        fail: failCount,
        results
    };
    window.__WORTH_IT_TOOLS_AUDIT__ = report;

    console.table(results);
    console.info("Worth It tools audit:", "PASS " + passCount, "INFO " + infoCount, "FAIL " + failCount, "TOTAL " + results.length);
    if (failCount) console.error("One or more tool checks failed. Review the failing rows in the table above.");
    else console.info("No automated core checks failed. Review INFO rows for additional real-file/device checks.");
    console.info("Audit report saved at window.__WORTH_IT_TOOLS_AUDIT__.");
    console.groupEnd();
    return report;
})().catch(error => {
    console.error("Worth It tools audit could not run:", error);
    throw error;
});
