import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const themeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");

function createNavigationHarness() {
    const attributes = {};
    const classNames = new Set();
    const navLinks = {
        dataset: {},
        attributes: {},
        classList: {
            contains(name) { return classNames.has(name); },
            add(name) { classNames.add(name); },
            remove(name) { classNames.delete(name); },
            toggle(name) {
                if (classNames.has(name)) {
                    classNames.delete(name);
                    return false;
                }
                classNames.add(name);
                return true;
            }
        },
        contains(target) { return target?.insidePanel === true; },
        setAttribute(name, value) { this.attributes[name] = value; }
    };
    const menuButton = {
        attributes,
        contains(target) { return target?.insideToggle === true; },
        setAttribute(name, value) { this.attributes[name] = value; }
    };
    let listener = null;
    let scrollLock = null;
    let homeTransitionCancelCount = 0;
    const document = {
        getElementById(id) { return id === "navLinks" ? navLinks : null; },
        querySelector(selector) { return selector === ".menu-btn" ? menuButton : null; },
        addEventListener(type, callback, capture) {
            if (type === "pointerdown") listener = { type, callback, capture };
        },
        documentElement: {
            style: {
                setProperty(name, value) {
                    if (name === "--nav-scroll-lock") scrollLock = value;
                }
            }
        }
    };
    const context = vm.createContext({
        document,
        window: {},
        setHomeRailTransition(active) {
            if (active === false) homeTransitionCancelCount += 1;
        },
        closeMoreMenu() {}
    });

    const start = app.indexOf("function closeNavMenuUnlessPreserved(navLinks)");
    const end = app.indexOf("function closeMoreMenu()", start);
    assert.ok(start >= 0 && end > start, "navigation menu helpers exist");
    vm.runInContext(app.slice(start, end), context);

    return {
        context,
        navLinks,
        menuButton,
        get listener() { return listener; },
        get scrollLock() { return scrollLock; },
        get homeTransitionCancelCount() { return homeTransitionCancelCount; }
    };
}

test("the navigation drawer closes on outside pointer input but ignores clicks inside the drawer and its toggle", () => {
    const harness = createNavigationHarness();
    const { context, navLinks, menuButton } = harness;

    assert.equal(harness.listener?.type, "pointerdown");
    assert.equal(harness.listener?.capture, true, "outside dismissal runs before underlying click handlers");

    context.toggleMenu();
    assert.equal(harness.homeTransitionCancelCount, 1, "opening the hamburger cancels any pending Home slide");
    assert.equal(navLinks.classList.contains("open"), true);
    assert.equal(navLinks.attributes["aria-hidden"], "false");
    assert.equal(menuButton.attributes["aria-expanded"], "true");
    assert.equal(menuButton.attributes["aria-label"], "Close Explore menu");
    assert.equal(harness.scrollLock, "1");

    harness.listener.callback({ target: { insidePanel: true } });
    assert.equal(navLinks.classList.contains("open"), true, "menu content remains interactive");

    harness.listener.callback({ target: { insideToggle: true } });
    assert.equal(navLinks.classList.contains("open"), true, "the toggle click is left for toggleMenu");

    harness.listener.callback({ target: { outside: true } });
    assert.equal(harness.homeTransitionCancelCount, 2, "outside dismissal also cancels Home animation");
    assert.equal(navLinks.classList.contains("open"), false);
    assert.equal(navLinks.attributes["aria-hidden"], "true");
    assert.equal(menuButton.attributes["aria-expanded"], "false");
    assert.equal(menuButton.attributes["aria-label"], "Open Explore menu");
    assert.equal("preserveOpen" in navLinks.dataset, false);
    assert.equal(harness.scrollLock, "0");
});

test("clicking the hamburger a second time closes the drawer even while preserve-open is set", () => {
    const harness = createNavigationHarness();
    harness.context.toggleMenu();
    assert.equal(harness.navLinks.classList.contains("open"), true);
    assert.equal(harness.navLinks.dataset.preserveOpen, "true");

    harness.context.toggleMenu();
    assert.equal(harness.homeTransitionCancelCount, 2, "closing the hamburger cancels Home animation");

    assert.equal(harness.navLinks.classList.contains("open"), false);
    assert.equal(harness.navLinks.attributes["aria-hidden"], "true");
    assert.equal(harness.menuButton.attributes["aria-expanded"], "false");
    assert.equal(harness.scrollLock, "0");
});

test("the menu button stays fixed during hover, focus and press regardless of the active Custom Theme", () => {
    const ruleStart = themeCss.lastIndexOf("/* Keep the hamburger trigger anchored in place");
    const rule = themeCss.slice(ruleStart);
    assert.ok(ruleStart > themeCss.indexOf('data-worth-it-hover-effect="lift"'), "the override loads after generic Custom Theme hover rules");
    assert.match(rule, /body \.nav-inner > \.menu-btn:hover/);
    assert.match(rule, /body \.nav-inner > \.menu-btn:focus-visible/);
    assert.match(rule, /body \.nav-inner > \.menu-btn:active/);
    assert.match(rule, /html\[data-worth-it-custom-theme\] body \.nav \.nav-inner > \.menu-btn:hover:not\(:disabled\)/);
    assert.match(rule, /html\[data-worth-it-custom-theme\] body \.nav \.nav-inner > \.menu-btn:active:not\(:disabled\)/);
    assert.match(rule, /transform:\s*none !important/);
});

test("the navigation toggle exposes its controlled panel to assistive technology and refreshes the interaction assets", () => {
    assert.match(html, /class="menu-btn"[\s\S]*?aria-expanded="false"[\s\S]*?aria-controls="navLinks"/);
    assert.match(html, /nav-menu-outside-dismiss-20261207a/);
    assert.match(html, /nav-menu-stable-trigger=20261207b/);
});


test("the obsolete Home rail toggle is removed and Home lives in both responsive navigation rails", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    assert.ok(!html.includes('id="navHomeButton"'));
    assert.ok(!html.includes('id="navHomeRailToggle"'));
    assert.ok(html.includes('id="primaryNavigationRail"'));
    assert.ok(html.includes('id="mobilePrimaryNav"'));
    assert.ok(html.includes('class="primary-navigation-item is-home"'));
    assert.ok(html.includes('class="mobile-primary-navigation-item is-home"'));
});

test("Explore replaces the hamburger glyph while keeping its drawer interaction", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const start = html.indexOf('class="menu-btn"');
    const end = html.indexOf("</button>", start);
    const button = html.slice(start, end);
    assert.ok(button.includes('onclick="toggleMenu()"'));
    assert.ok(button.includes('aria-label="Open Explore menu"'));
    assert.ok(button.includes("<span>Explore</span>"));
    assert.ok(button.includes("<svg"));
    assert.ok(html.includes('class="header-leaderboard-btn"'));
});

test("mobile Explore and bottom dock use accessible touch targets", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
    assert.ok(html.includes('id="mobilePrimaryNav"'));
    assert.ok(css.includes(".mobile-primary-navigation"));
    assert.ok(css.includes("safe-area-inset-bottom"));
    assert.ok(css.includes(".nav-inner") && readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8").includes(".nav-inner > .menu-btn"));
});
