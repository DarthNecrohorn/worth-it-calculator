import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const themeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");

function createNavigationHarness() {
    const classes = new Set();
    const listeners = new Map();
    let mobile = false;
    const navLinks = {
        inert: true, attributes: {},
        classList: {
            contains: name => classes.has(name),
            toggle(name, enabled) {
                if (enabled) classes.add(name);
                else classes.delete(name);
            }
        },
        contains: target => target === navLinks || target?.insidePanel === true,
        focus() { document.activeElement = navLinks; },
        setAttribute(name, value) { this.attributes[name] = value; }
    };
    const menuButton = {
        attributes: {},
        focus() { document.activeElement = menuButton; },
        setAttribute(name, value) { this.attributes[name] = value; }
    };
    const document = {
        activeElement: menuButton,
        getElementById: id => id === "navLinks" ? navLinks : null,
        querySelector: selector => selector === ".menu-btn" ? menuButton : null,
        addEventListener(type, callback, capture) { listeners.set(type, { callback, capture }); }
    };
    const context = vm.createContext({
        document,
        window: { matchMedia: () => ({ matches: mobile }) },
        closeMoreMenu() {}
    });
    const start = app.indexOf("function closeNavMenuUnlessPreserved(navLinks)");
    const end = app.indexOf("function closeMoreMenu()", start);
    assert.ok(start >= 0 && end > start, "navigation menu helpers exist");
    vm.runInContext(app.slice(start, end), context);
    return {
        document, navLinks, menuButton, listeners,
        toggle: context.window.toggleMenu,
        setMobile(value) { mobile = value; }
    };
}

test("the drawer closes on outside pointer input and keeps the shared sidebar and trigger interactive", () => {
    const { toggle, document, navLinks, menuButton, listeners } = createNavigationHarness();
    const listener = listeners.get("pointerdown");
    assert.equal(listener.capture, true);
    toggle();
    assert.equal(navLinks.classList.contains("open"), true);
    assert.equal(navLinks.inert, false);
    assert.equal(navLinks.attributes["aria-hidden"], "false");
    assert.equal(menuButton.attributes["aria-expanded"], "true");
    assert.equal(menuButton.attributes["aria-label"], "Close Explore menu");
    assert.equal(document.activeElement, navLinks);
    listener.callback({ target: { closest: () => navLinks } });
    assert.equal(navLinks.classList.contains("open"), true);
    listener.callback({ target: { closest: () => menuButton } });
    assert.equal(navLinks.classList.contains("open"), true);
    listener.callback({ target: { closest: () => null } });
    assert.equal(navLinks.classList.contains("open"), false);
    assert.equal(navLinks.inert, true);
    assert.equal(navLinks.attributes["aria-hidden"], "true");
    assert.equal(menuButton.attributes["aria-expanded"], "false");
    assert.equal(menuButton.attributes["aria-label"], "Open Explore menu");
});

test("activating Explore a second time closes the drawer and returns focus", () => {
    const { toggle, document, navLinks, menuButton } = createNavigationHarness();
    toggle();
    assert.equal(navLinks.classList.contains("open"), true);
    toggle();
    assert.equal(navLinks.classList.contains("open"), false);
    assert.equal(navLinks.attributes["aria-hidden"], "true");
    assert.equal(menuButton.attributes["aria-expanded"], "false");
    assert.equal(document.activeElement, menuButton);
});

test("Escape closes Explore and returns focus to the trigger", () => {
    const { toggle, document, navLinks, menuButton, listeners } = createNavigationHarness();
    toggle();
    const keyboard = listeners.get("keydown");
    keyboard.callback({ key: "Tab" });
    assert.equal(navLinks.classList.contains("open"), true);
    keyboard.callback({ key: "Escape" });
    assert.equal(navLinks.classList.contains("open"), false);
    assert.equal(document.activeElement, menuButton);
});

test("selecting a destination keeps desktop Explore open and dismisses the phone card", () => {
    const { toggle, navLinks, menuButton, listeners, setMobile } = createNavigationHarness();
    toggle();
    const selection = { target: { closest: () => ({}) } };
    listeners.get("click").callback(selection);
    assert.equal(navLinks.classList.contains("open"), true);
    setMobile(true);
    listeners.get("click").callback(selection);
    assert.equal(navLinks.classList.contains("open"), false);
    assert.equal(menuButton.attributes["aria-expanded"], "false");
});

test("Explore trigger stays in its grid cell during hover, focus and press", () => {
    const rule = themeCss.slice(themeCss.lastIndexOf("CALCAINFO NAVIGATION — SINGLE RESPONSIVE LAYOUT SYSTEM"));
    assert.match(rule, /\.nav-inner > \.menu-btn:hover/);
    assert.match(rule, /\.nav-inner > \.menu-btn:focus-visible/);
    assert.match(rule, /\.nav-inner > \.menu-btn:active/);
    assert.match(rule, /grid-column:\s*1/);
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

test("mobile Explore and bottom dock use bounded safe-area layout and scroll-direction visibility", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
    const theme = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");
    assert.ok(html.includes('id="mobilePrimaryNav"'));
    assert.match(theme, /\.mobile-primary-navigation\s*\{[\s\S]*?position:\s*fixed[\s\S]*?safe-area-inset-bottom/);
    assert.match(theme, /\.mobile-primary-navigation\.is-hidden:not\(:focus-within\)\s*\{[\s\S]*?translate3d\(0,110%,0\)/);
    assert.match(theme, /#navLinks\.nav-links\.open\s*\{[\s\S]*?position:\s*fixed[\s\S]*?bottom:\s*calc\(var\(--calcainfo-mobile-dock-height\)/);
    assert.match(app, /initMobilePrimaryNavigationScroll/);
    assert.match(app, /delta\s*>\s*7/);
    assert.match(app, /delta\s*<\s*-6/);
});
