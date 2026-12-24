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
    assert.equal(menuButton.attributes["aria-label"], "Close navigation menu");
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
    assert.equal(menuButton.attributes["aria-label"], "Open navigation menu");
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


test("the mobile Home rail toggle remembers its own state independently of the hamburger", () => {
    const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const css = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");

    const attributes = {};
    const icon = { textContent: "‹" };
    const toggle = {
        setAttribute(name, value) { attributes[name] = value; },
        querySelector(selector) { return selector === "[data-home-rail-toggle-icon]" ? icon : null; }
    };
    const root = { dataset: { homeRailCollapsed: "false" } };
    const timers = new Map();
    let nextTimerId = 1;
    const window = {
        setTimeout(callback, delay) {
            const id = nextTimerId++;
            timers.set(id, { callback, delay });
            return id;
        },
        clearTimeout(id) { timers.delete(id); }
    };
    const context = vm.createContext({
        document: {
            documentElement: root,
            getElementById(id) { return id === "navHomeRailToggle" ? toggle : null; }
        },
        window
    });
    const start = app.indexOf("function setHomeRailTransition(active)");
    const end = app.indexOf("window.toggleHomeRail = toggleHomeRail;", start);
    assert.ok(start >= 0 && end > start, "Home rail toggle controller exists");
    vm.runInContext(app.slice(start, end + "window.toggleHomeRail = toggleHomeRail;".length), context);

    context.toggleHomeRail();
    assert.equal(root.dataset.homeRailCollapsed, "true");
    assert.equal(attributes["aria-expanded"], "false");
    assert.equal(attributes["aria-label"], "Show Home button");
    assert.equal(icon.textContent, "›");
    assert.equal(root.dataset.homeRailTransition, "true");
    assert.equal(timers.size, 1, "a direct Home tap briefly enables animation");

    context.toggleHomeRail();
    assert.equal(root.dataset.homeRailCollapsed, "false");
    assert.equal(attributes["aria-expanded"], "true");
    assert.equal(attributes["aria-label"], "Hide Home button");
    assert.equal(icon.textContent, "‹");
    assert.equal(root.dataset.homeRailTransition, "true");
    assert.equal(timers.size, 1, "a repeated tap replaces rather than stacks its animation timer");

    context.setHomeRailTransition(false);
    assert.equal("homeRailTransition" in root.dataset, false);
    assert.equal(timers.size, 0, "hamburger state changes can cancel the Home transition");

    const homeIndex = html.indexOf('id="navHomeButton"');
    const toggleIndex = html.indexOf('id="navHomeRailToggle"');
    assert.ok(homeIndex >= 0 && toggleIndex > homeIndex, "the control is placed immediately after Home");
    assert.match(html, /id="navHomeRailToggle"[\s\S]*?aria-controls="navHomeButton"/);

    const rules = css.slice(css.lastIndexOf("/* Mobile Home rail toggle."));
    assert.match(rules, /@media\s*\(max-width:\s*700px\)/);
    assert.match(rules, /html\[data-home-rail-collapsed="true"\]:not\(:has\(#navLinks\.open\)\) #navHomeButton\s*\{[^}]*translate3d\(-100%,\s*0,\s*0\)/);

    assert.match(rules, /body:has\(#navLinks\.open\) #navHomeButton\s*\{[^}]*translate3d\(0,\s*0,\s*0\)/);
    assert.match(rules, /body:has\(#navLinks\.open\) #navHomeRailToggle,[\s\S]*?display:\s*none !important/);
    assert.match(rules, /body\.worth-it-chat-open #navHomeRailToggle/);
    const menuStart = app.indexOf("function toggleMenu()");
    const menuEnd = app.indexOf("window.toggleMenu = toggleMenu;", menuStart);
    assert.ok(menuStart >= 0 && menuEnd > menuStart);
    assert.doesNotMatch(app.slice(menuStart, menuEnd), /homeRailCollapsed/, "opening or closing hamburger does not overwrite Home preference");
    assert.match(rules, /width:\s*44px !important[\s\S]*?height:\s*34px !important/);
    assert.match(rules, /top:\s*calc\(var\(--worth-it-home-rail-top\) \+ var\(--worth-it-home-row-height\) \+ 2px\) !important/);
    assert.match(rules, /left:\s*14px !important/);
    assert.match(rules, /top:\s*calc\(var\(--worth-it-home-rail-top\) \+ var\(--worth-it-home-row-height\) \+ 2px\) !important/);
    assert.match(rules, /html:not\(\[data-home-rail-transition="true"\]\) #navHomeButton\s*\{[^}]*transition:\s*none !important/);
    assert.match(rules, /html\[data-home-rail-transition="true"\] #navHomeButton\s*\{[^}]*transition:\s*transform \.22s ease !important/);
    assert.match(rules, /#navHomeRailToggle\s*\{[\s\S]*?width:\s*44px !important[\s\S]*?height:\s*34px !important/);
    assert.doesNotMatch(rules, /data-home-rail-collapsed="true"\]\:not\(:has\(#navLinks\.open\)\) #navHomeRailToggle/);
    assert.match(app.slice(menuStart, menuEnd), /setHomeRailTransition\(false\)/);
    const dismissStart = app.indexOf("function dismissNavMenuFromOutside(navLinks)");
    const dismissEnd = app.indexOf("function handleNavMenuOutsidePointerDown", dismissStart);
    assert.ok(dismissStart >= 0 && dismissEnd > dismissStart);
    assert.match(app.slice(dismissStart, dismissEnd), /setHomeRailTransition\(false\)/);
});


test("mobile Home toggle is narrow, close to Home, translucent and theme-aware", () => {
    const css = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const block = css.slice(css.lastIndexOf("/* Mobile Home rail toggle."));

    assert.match(block, /width:\s*44px !important[\s\S]*?height:\s*34px !important/);
    assert.match(block, /top:\s*calc\(var\(--worth-it-home-rail-top\) \+ var\(--worth-it-home-row-height\) \+ 2px\) !important/);
    assert.match(block, /left:\s*14px !important/);
    assert.match(block, /background(?:-color)?:\s*color-mix\(in srgb, var\(--surface-soft[\s\S]*?22%, transparent\) !important/);
    assert.match(block, /backdrop-filter:\s*blur\(3px\)/);
    assert.match(html, /site-theme-system\.css\?v=[^"]*home-rail-toggle=20261224b/);

    assert.match(block, /html\[data-worth-it-custom-theme\] #navHomeRailToggle/);
    for (const style of ["solid", "outline", "gradient"]) {
        assert.match(block, new RegExp('data-worth-it-button-style="' + style + '"'));
    }
    for (const mode of ["none", "glow", "lift"]) {
        assert.match(block, new RegExp('data-worth-it-hover-effect="' + mode + '"'));
    }
    for (const focus of ["subtle", "standard", "prominent"]) {
        assert.match(block, new RegExp('data-worth-it-focus-appearance="' + focus + '"'));
    }
    for (const animation of ["none", "subtle", "smooth"]) {
        assert.match(block, new RegExp('data-worth-it-button-animation="' + animation + '"'));
    }
    assert.match(block, /data-worth-it-border-thickness="thick"/);
    assert.match(block, /var\(--worth-it-theme-control-radius/);
    assert.match(block, /var\(--worth-it-hover-glow/);
    assert.match(block, /var\(--primary/);
});

test("mobile hamburger and Home toggle do not animate the glow frame during touch press", () => {
    const css = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");
    const block = css.slice(css.lastIndexOf("/* Mobile Home rail toggle."));

    assert.match(block, /body \.nav \.nav-inner > \.menu-btn:active,[\s\S]*?#navHomeRailToggle:active[\s\S]*?box-shadow:\s*none !important/);
    assert.match(block, /body \.nav \.nav-inner > \.menu-btn:focus-visible,[\s\S]*?#navHomeRailToggle:focus-visible[\s\S]*?outline:\s*2px solid var\(--worth-it-hover-glow/);
    assert.match(block, /transition-property: background-color, border-color, color, transform !important/);
    assert.match(block, /animation: none !important/);
    assert.doesNotMatch(block, /transition:[^;]*box-shadow/);
});

test("the mobile hamburger drawer slides in and out as one panel without changing desktop navigation", () => {
    const css = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const marker = "/* Animate the complete mobile/tablet hamburger drawer as one surface.";
    const start = css.lastIndexOf(marker);
    assert.ok(start >= 0, "the dedicated drawer animation override exists");
    const block = css.slice(start);

    assert.match(block, /@media \(max-width: 1000px\)/);
    assert.match(block, /html body #navLinks\.nav-links\s*\{[\s\S]*?transform 280ms cubic-bezier\(\.22, \.78, \.24, 1\)/);
    assert.match(block, /html body #navLinks\.nav-links\.open\s*\{[\s\S]*?transform 280ms cubic-bezier\(\.22, \.78, \.24, 1\)/);
    assert.match(block, /visibility 0s linear 280ms/);
    assert.match(block, /visibility 0s linear 0s/);
    assert.match(block, /prefers-reduced-motion: reduce[\s\S]*?transition: none !important/);
    assert.match(html, /hamburger-drawer-animation=20261224a/);
});
