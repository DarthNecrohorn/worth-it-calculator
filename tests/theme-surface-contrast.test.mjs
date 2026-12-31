import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const js = read("community-features.js");
const systemCss = read("site-theme-system.css");

function extractFunction(name) {
    const match = js.match(new RegExp("^function " + name + "\\([^\\n]*\\)\\s*\\{[\\s\\S]*?^\\}", "m"));
    assert.ok(match, "the real " + name + " helper exists");
    return match[0];
}

test("per-surface fallback preserves readable Kyoto Moss text and corrects dark navigation text", () => {
    const source = [
        extractFunction("hexRgb"),
        extractFunction("relativeLuminance"),
        extractFunction("contrastRatio"),
        extractFunction("parseThemeCssColor"),
        extractFunction("themeColourToHex"),
        extractFunction("compositeThemeColour"),
        extractFunction("themeContrastModeForCssColour"),
        "({ parseThemeCssColor, themeContrastModeForCssColour })"
    ].join("\n");
    const helpers = vm.runInNewContext(source, { Math, Number, String, parseInt });
    const palette = {
        background: helpers.parseThemeCssColor("#F4F6F1"),
        header: helpers.parseThemeCssColor("#1B241A"),
        surfaceAlt: helpers.parseThemeCssColor("#E8ECE2")
    };

    assert.equal(helpers.themeContrastModeForCssColour("#232B21", [palette.background]), "");
    assert.equal(helpers.themeContrastModeForCssColour("#232B21", [palette.header]), "light");
    assert.equal(helpers.themeContrastModeForCssColour("#5C6858", [palette.surfaceAlt]), "");
    assert.equal(helpers.themeContrastModeForCssColour("#232B21", [palette.surfaceAlt]), "");
    assert.equal(helpers.themeContrastModeForCssColour("rgba(35,43,33,0.9)", [palette.header]), "light");
    assert.equal(helpers.themeContrastModeForCssColour("#FFFFFF", [helpers.parseThemeCssColor("#FFFFFF")]), "dark");
    const modern = helpers.parseThemeCssColor("color(srgb 0.1 0.2 0.3 / 0.25)");
    assert.equal(Math.round(modern.r), 26);
    assert.equal(Math.round(modern.g), 51);
    assert.equal(Math.round(modern.b), 77);
    assert.equal(modern.a, 0.25);
    const linear = helpers.parseThemeCssColor("color(srgb-linear 0.0031308 0.21404114 1)");
    assert.ok(Math.abs(linear.r - (12.92 * 0.0031308 * 255)) < 0.01);
    assert.ok(Math.abs(linear.g - 127.5) < 0.1);
    assert.equal(Math.round(linear.b), 255);
});

test("visible input action buttons are included in the real per-element contrast scan", () => {
    const source = extractFunction("themeElementHasReadableText") +
        "\n({ themeElementHasReadableText })";
    const { themeElementHasReadableText } = vm.runInNewContext(source, { String, Array });

    const input = type => ({
        tagName: "INPUT",
        type,
        childNodes: [],
        isContentEditable: false,
        matches: () => false,
        getAttribute: () => null
    });

    for (const type of ["button", "submit", "reset"]) {
        assert.equal(
            themeElementHasReadableText(input(type)),
            true,
            "input[type=" + type + "] renders a visible value and must be contrast-checked"
        );
    }

    for (const type of ["hidden", "checkbox", "radio", "range", "color", "file", "image"]) {
        assert.equal(
            themeElementHasReadableText(input(type)),
            false,
            "input[type=" + type + "] is not a text-label control"
        );
    }

    assert.equal(themeElementHasReadableText(input("text")), true);
    assert.equal(themeElementHasReadableText(input("search")), true);
});

test("the live guard checks rendered text, pseudo-elements, native controls and SVG icons only in Custom Themes", () => {
    assert.match(js, /function scanThemeContrastSubtree\(root\)/);
    assert.match(js, /function themeBackgroundSamplesForElement\(element,cache\)/);
    assert.match(js, /function enableThemeContrastGuard\(scanImmediately=false\)/);
    assert.ok(js.includes("}else if(!initialThemeHydrationPending){"));
    assert.ok(js.includes('enableThemeContrastGuard(true);'));
    assert.match(js, /new MutationObserver\(/);
    assert.match(js, /attributeFilter:\["class","style","hidden","aria-hidden","aria-pressed","aria-selected","aria-expanded","disabled","open","placeholder","data-state","data-active"\]/);
    assert.ok(js.includes('pseudoCandidates.push("::before","::after")'));
    assert.ok(js.includes('pseudoCandidates.push("::placeholder")'));
    assert.ok(js.includes("svg path,svg circle,svg rect,svg line,svg polyline,svg polygon,svg ellipse"));
    assert.match(js, /enableThemeContrastGuard\(themeAppearanceChanged\|\|initialThemeHydrationPending\)/);
    assert.match(js, /else disableThemeContrastGuard\(\)/);
    assert.match(systemCss, /data-wt-auto-contrast="light"/);
    assert.match(systemCss, /data-wt-auto-contrast-placeholder="light"/);
    assert.match(systemCss, /data-wt-auto-contrast-fill="light"/);
    assert.match(systemCss, /data-wt-auto-contrast-stroke="dark"/);
});

test("first-paint contrast is recalculated after the hidden hydration cover is removed", () => {
    const release = extractFunction("releaseInitialThemeCover");
    const reveal = release.indexOf('classList.remove("worth-it-initial-paint")');
    const scan = release.indexOf("enableThemeContrastGuard(true)");
    assert.ok(reveal >= 0 && scan > reveal, "the visible DOM is scanned immediately after the cover is removed");
});

test("the guard avoids guessing over image-backed surfaces and is removed when Custom Theme is disabled", () => {
    assert.match(js, /function themeBackgroundImageSamples\(element,image,samples,cache\)/);
    assert.ok(js.includes("if(/\\burl\\s*\\(/i.test(source))return null;"));
    assert.match(js, /function disableThemeContrastGuard\(\)/);
    assert.match(js, /clearThemeContrastMarkers\(\)/);
    assert.match(js, /themeContrastObserver\.disconnect\(\)/);
    assert.match(js, /if\(customThemeActive\)enableThemeContrastGuard/);
});

test("contrast scans preserve the original foreground and never toggle correction markers to read styles", () => {
    assert.match(js, /let themeContrastOriginals = new WeakMap\(\);/);
    assert.match(js, /function themeContrastOriginalValue\(element,key,currentValue\)/);
    assert.match(js, /themeContrastOriginalValue\(element,"text",visibilityStyle\.color\)/);
    assert.match(js, /themeContrastOriginalValue\(element,key,initialPseudoStyle\.color\)/);
    assert.doesNotMatch(js, /if\(hadMarker\)element\.removeAttribute\("data-wt-auto-contrast"\)/);
    assert.doesNotMatch(js, /if\(hadMarker\)element\.removeAttribute\(attribute\)/);
    assert.match(js, /themeContrastOriginals=new WeakMap\(\)/);
    assert.match(js, /const themeAppearanceChanged=!sameThemeAppearance\(activeTheme,selectedTheme\);\s*if\(themeAppearanceChanged\)\{[\s\S]*?clearThemeContrastMarkers\(\);\s*themeContrastOriginals=new WeakMap\(\);/);
});

test("switching Custom Themes freezes CSS transitions and performs one immediate contrast scan", () => {
    const apply = extractFunction("applyTheme");
    const freeze = apply.indexOf('root.setAttribute("data-wt-theme-contrast-refreshing","")');
    const clear = apply.indexOf("clearThemeContrastMarkers()");
    const themeUpdate = apply.indexOf('root.dataset.theme=themeMode');
    const scan = apply.indexOf("enableThemeContrastGuard(themeAppearanceChanged||initialThemeHydrationPending)");
    const release = apply.indexOf('root.removeAttribute("data-wt-theme-contrast-refreshing")');

    assert.ok(freeze >= 0 && clear > freeze, "freeze transitions before removing old corrections");
    assert.ok(themeUpdate > clear, "apply the new theme after the old correction markers are cleared");
    assert.ok(scan > themeUpdate, "measure and correct the final new theme synchronously");
    assert.ok(release > scan, "restore normal transitions only after contrast correction");

    assert.match(systemCss, /html\[data-wt-theme-contrast-refreshing\] body\s*,[\s\S]*?html\[data-wt-theme-contrast-refreshing\] body \*::after\s*\{\s*transition:\s*none !important;/);
});

test("the contrast scanner snapshots text, pseudo-elements and SVG colours before applying any correction", () => {
    const scan = extractFunction("scanThemeContrastSubtree");
    const snapshotStart = scan.indexOf("const pendingCorrections=[]");
    const textSnapshot = scan.indexOf('pendingCorrections.push({element,attribute:"data-wt-auto-contrast"');
    const svgSnapshot = scan.indexOf("window.getComputedStyle(shape)");
    const applyRemovals = scan.indexOf("for(const removal of pendingRemovals)");
    const applyCorrections = scan.indexOf("updateThemeContrastMarker(correction.element");

    assert.ok(snapshotStart >= 0 && textSnapshot > snapshotStart, "text colours are queued, not applied during traversal");
    assert.ok(svgSnapshot > textSnapshot && svgSnapshot < applyRemovals, "SVG fill and stroke are measured before any marker is written");
    assert.ok(applyRemovals > svgSnapshot && applyCorrections > applyRemovals, "DOM corrections happen only after the complete snapshot");
    assert.ok(scan.indexOf("clearThemeContrastMarker(removal.element") > applyRemovals, "stale markers are also removed after measurement");
});

test("text-clipped gradient foregrounds are not recoloured against their own background image", () => {
    const source = extractFunction("themeElementHasReadableText") +
        "\\n({ themeElementHasReadableText })";
    const { themeElementHasReadableText } = vm.runInNewContext(source, { String, Array });
    const gradientText = {
        tagName: "SPAN",
        childNodes: [{ nodeType: 3, nodeValue: "Everything you need." }],
        isContentEditable: false,
        matches: () => false,
        getAttribute: () => null
    };
    const gradientStyle = {
        backgroundClip: "text",
        webkitBackgroundClip: "text",
        backgroundImage: "linear-gradient(90deg, #fff, #c4b5fd, #67e8f9)"
    };

    assert.equal(
        themeElementHasReadableText(gradientText, gradientStyle),
        false,
        "background-clip:text uses the gradient as the glyph fill, not as a surface behind the glyphs"
    );
    assert.equal(
        themeElementHasReadableText(gradientText, {
            backgroundClip: "border-box",
            webkitBackgroundClip: "text",
            backgroundImage: gradientStyle.backgroundImage
        }),
        false,
        "the prefixed WebKit text-clip property must also be respected"
    );
    assert.equal(
        themeElementHasReadableText(gradientText, {
            backgroundClip: "border-box",
            webkitBackgroundClip: "border-box",
            backgroundImage: gradientStyle.backgroundImage
        }),
        true,
        "a normal element with a gradient surface still receives contrast checking"
    );
    assert.equal(
        themeElementHasReadableText(gradientText, {
            backgroundClip: "text",
            webkitBackgroundClip: "text",
            backgroundImage: "none"
        }),
        true,
        "ordinary text without a painted background image still receives contrast checking"
    );
    assert.match(js, /if\\(themeElementHasReadableText\\(element,visibilityStyle\\)\\)/);
});

test("gradient background parsing recognises nested color-mix and CSS variable stops", () => {
    const source = extractFunction("themeCssColourTokens") + "\n({ themeCssColourTokens })";
    const { themeCssColourTokens } = vm.runInNewContext(source, { String, Array, Set });
    const tokens = themeCssColourTokens(
        "radial-gradient(ellipse at 5% 0%,color-mix(in srgb,var(--primary) 18%,transparent),transparent 38%),linear-gradient(145deg,var(--bg),var(--bg2))"
    );

    assert.ok(tokens.includes("color-mix(in srgb,var(--primary) 18%,transparent)"));
    assert.ok(tokens.includes("var(--bg)"));
    assert.ok(tokens.includes("var(--bg2)"));
    assert.ok(tokens.includes("transparent"));
    assert.match(js, /if\(!layers\.length\)return null/);
    assert.match(js, /themeBackgroundImageSamples\(element,style\.backgroundImage,samples,cache\)/);
});

test("readable descendants keep their original foreground when an ancestor receives an automatic correction", () => {
    const source = extractFunction("parseThemeCssColor") +
        "\n" + extractFunction("themeContrastColoursMatch") +
        "\n" + extractFunction("themeContrastInheritedCorrection") +
        "\n({ themeContrastInheritedCorrection })";
    const { themeContrastInheritedCorrection } = vm.runInNewContext(source, {
        String, Math, Number, parseInt
    });
    const parent = { parentElement: null };
    const child = { parentElement: parent };
    const correction = { foreground: "rgb(255, 255, 255)", mode: "dark" };
    const corrected = new Map([[parent, correction]]);

    assert.equal(
        themeContrastInheritedCorrection(child, "#ffffff", corrected),
        correction,
        "an inherited white foreground must be preserved when its ancestor changes to black"
    );
    assert.equal(
        themeContrastInheritedCorrection(child, "rgb(20, 30, 40)", corrected),
        null,
        "a descendant with its own different foreground must not inherit the preservation override"
    );
    assert.equal(
        themeContrastInheritedCorrection(parent, "#fff", corrected, true),
        correction,
        "pseudo-elements on the corrected element itself must also be protected"
    );
});

test("the stylesheet can preserve inherited text, pseudo-element and SVG foregrounds", () => {
    assert.match(systemCss, /data-wt-auto-contrast="preserve"[^}]*color:\s*var\(--wt-auto-contrast-original-text\)/);
    assert.match(systemCss, /data-wt-auto-contrast-before="preserve"[^}]*color:\s*var\(--wt-auto-contrast-original-before\)/);
    assert.match(systemCss, /data-wt-auto-contrast-after="preserve"[^}]*color:\s*var\(--wt-auto-contrast-original-after\)/);
    assert.match(systemCss, /data-wt-auto-contrast-placeholder="preserve"[^}]*color:\s*var\(--wt-auto-contrast-original-placeholder\)/);
    assert.match(systemCss, /data-wt-auto-contrast-fill="preserve"[^}]*fill:\s*var\(--wt-auto-contrast-original-fill\)/);
    assert.match(systemCss, /data-wt-auto-contrast-stroke="preserve"[^}]*stroke:\s*var\(--wt-auto-contrast-original-stroke\)/);
    assert.match(js, /function clearThemeContrastMarker\(element,attribute\)/);
    assert.match(js, /style\?\.removeProperty\(variable\)/);
});
