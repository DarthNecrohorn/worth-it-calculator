import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const themeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const profileUi = readFileSync(new URL("../profile-ui.js", import.meta.url), "utf8");
const admin = readFileSync(new URL("../admin-panel.js", import.meta.url), "utf8");
const community = readFileSync(new URL("../community-features.js", import.meta.url), "utf8");

test("user search sits directly before Notifications in the upper-right utility row", () => {
    const navStart = html.indexOf('<nav class="nav">');
    const navEnd = html.indexOf("</nav>", navStart);
    const nav = html.slice(navStart, navEnd);
    const navActionsStart = nav.indexOf('<div class="nav-actions">');
    const searchStart = nav.indexOf('id="worthItUserSearchBtn"');
    const notificationStart = nav.indexOf('id="worthItNotificationBell"');
    const authStart = nav.indexOf('<div class="auth-wrap" id="authWrap">');

    assert.ok(navActionsStart >= 0, "header utility controls exist");
    assert.ok(searchStart > navActionsStart, "Search is inside the upper-right utility group");
    assert.ok(notificationStart > searchStart, "Search appears to the left of Notifications");
    assert.ok(authStart > notificationStart, "account controls remain after Notifications");
    assert.equal(nav.split('id="worthItUserSearchBtn"').length - 1, 1, "only one Search button exists");
});
test("logged-out Sign in gets its own width and no longer overlaps Search", () => {
    assert.match(app, /btn\.style\.display\s*=\s*"inline-flex"/);
    assert.match(app, /btn\.style\.display\s*=\s*"none"/);
    assert.match(css, /\.auth-wrap:has\(> #authBtn:not\(\[style\*="display: none"\]\)\)\s*\{[^}]*width:max-content !important;[^}]*\}/);
    assert.match(css, /\.auth-wrap:has\(> #authBtn:not\(\[style\*="display: none"\]\)\) > #authBtn\s*\{[^}]*position:relative !important;[^}]*right:auto !important;[^}]*\}/);
    assert.match(css, /\.auth-wrap:has\(> #authBtn:not\(\[style\*="display: none"\]\)\) > #authBtn:hover,[\s\S]*?transform:translateY\(-2px\) !important;/);
});

test("the signed-in profile/avatar layout remains on its existing CSS path", () => {
    assert.match(css, /\.auth-wrap\{position:relative;display:flex;align-items:center;gap:8px;flex:0 0 44px;width:44px;height:44px\}/);
    assert.match(css, /\.auth-wrap:has\(> #authBtn:not\(\[style\*="display: none"\]\)\)/);
    assert.match(html, /style\.css\?v=[^"']+/);
});


test("header utility controls keep Search to the immediate left of Notifications", () => {
    const navStart = html.indexOf('<nav class="nav">');
    const navEnd = html.indexOf("</nav>", navStart);
    const nav = html.slice(navStart, navEnd);
    const topStart = nav.indexOf('<div class="nav-top-row">');
    const secondStart = nav.indexOf('<div class="nav-secondary-row">');
    assert.ok(topStart >= 0 && secondStart > topStart, "both header rows exist in order");

    const topRow = nav.slice(topStart, secondStart);
    const searchPosition = topRow.indexOf('id="worthItUserSearchBtn"');
    const notificationPosition = topRow.indexOf('id="worthItNotificationBell"');
    assert.ok(searchPosition >= 0 && notificationPosition > searchPosition, "Search is directly before the Notifications control");

    for (const id of [
        "worthItChatNavBtn",
        "profileNavBtn"
    ]) {
        assert.ok(topRow.includes('id="' + id + '"'), id + " stays in the top row");
    }
    const aiChatPosition = topRow.indexOf('id="aiChatNavBtn"');
    assert.ok(aiChatPosition > notificationPosition, "AI Chat is restored after Notifications in the top row");
    assert.match(css, /\.nav-top-row \.nav-actions > \.worth-it-user-search-btn\s*\{\s*order:\s*-1 !important;/);
    assert.match(css, /\.nav-top-row \.nav-actions > \.worth-it-notification-wrap\s*\{\s*order:\s*0 !important;/);
    assert.match(css, /\.nav-top-row \.nav-actions > \.auth-wrap\s*\{\s*order:\s*3 !important;/);

    const secondaryRow = nav.slice(secondStart);
    for (const id of ["adminPanelButton", "signOutNavBtn"]) {
        assert.ok(secondaryRow.includes('id="' + id + '"'), id + " stays in the lower row");
    }
    assert.ok(!secondaryRow.includes('class="feedback-nav-btn"'), "Bugs & Suggestions is no longer in the header");
    assert.ok(html.includes('class="hero-feedback-btn"'), "Bugs & Suggestions appears above the Home hero badge");
    assert.ok(!secondaryRow.includes('class="settings-btn"'), "Settings has moved into the responsive primary navigation");
    assert.ok(html.includes('class="primary-navigation-item primary-settings-nav-item"'));
    assert.ok(html.includes('class="mobile-primary-navigation-item primary-settings-nav-item"'));
    assert.match(css, /\.nav-right-stack\s*\{[^}]*flex-direction:\s*column/);
    assert.match(css, /\.nav-secondary-row\s*\{[^}]*justify-content:\s*flex-end/);
});
test("profile dropdown opens below the secondary header row and stays in the viewport", () => {
    assert.match(app, /function positionAccountPanelForMobile\(\)[\s\S]*?const secondaryRow = document\.querySelector\("\.nav-secondary-row"\)/);
    assert.match(app, /panel\.style\.setProperty\("--account-panel-top", top \+ "px"\)/);
    assert.match(app, /--account-panel-available-height/);
    assert.match(app, /visualViewport\.addEventListener\("resize", positionAccountPanelForMobile\)/);
    assert.match(css, /\.nav-top-row \.nav-actions \.auth-wrap \.account-panel\s*\{[\s\S]*?left: auto !important;[\s\S]*?right: 0 !important;[\s\S]*?top: var\(--account-panel-top,[\s\S]*?width: min\(290px, calc\(\(100vw - 20px\) \/ var\(--ui-scale, 1\)\)\) !important;[\s\S]*?max-height: var\(--account-panel-available-height,[\s\S]*?overflow: auto !important;/);
    assert.match(html, /style\.css\?v=[^"']+/);
});


test("the owner-only mobile Admin Panel shortcut sits in the lower row between WIP and Sign out", () => {
    const navStart = html.indexOf('<nav class="nav">');
    const navEnd = html.indexOf("</nav>", navStart);
    const nav = html.slice(navStart, navEnd);
    const secondaryRowStart = nav.indexOf('<div class="nav-secondary-row">');
    const mobileAdminStart = nav.indexOf('id="adminPanelMobileButton"');
    const signOutStart = nav.indexOf('id="signOutNavBtn"');
    const wipStart = nav.indexOf('id="worthItWipWalletButton"');

    assert.ok(wipStart >= 0 && secondaryRowStart > wipStart, "WIP remains in the lower economy row");
    assert.ok(mobileAdminStart > secondaryRowStart && mobileAdminStart < signOutStart,
        "mobile Admin Panel is immediately before Sign out in the lower row");
    assert.ok(nav.includes('id="adminPanelButton"'), "the desktop Admin Panel control is preserved");
    assert.match(admin, /const mobileButton = \$\('adminPanelMobileButton'\)[\s\S]*?classList\.toggle\('is-admin-visible', admin\)/);
    assert.match(admin, /mobileButton\.setAttribute\('aria-hidden', admin \? 'false' : 'true'\)/);
    assert.match(css, /#adminPanelMobileButton\.is-admin-visible\s*\{[\s\S]*?display:inline-flex !important;/);
    assert.match(css, /\.nav-secondary-row\s*\{[\s\S]*?flex-wrap:\s*nowrap !important/);
});

test("phone Sign out shows its label while retaining the existing arrow glyph", () => {
    assert.match(html, /<button class="signout-nav-btn" id="signOutNavBtn"[^>]*>\s*↪\s*<span>Sign out<\/span>/);
    assert.match(css, /@media \(max-width:700px\)[\s\S]*?\.nav-secondary-row > \.signout-nav-btn\s*\{[\s\S]*?width:auto !important;[\s\S]*?flex:0 0 auto !important;/);
    assert.match(css, /\.nav-secondary-row > \.signout-nav-btn span\s*\{[\s\S]*?display:inline !important;[\s\S]*?font-size:12px !important;/);
});


test("desktop keeps only the original Admin Panel beside Sign out", () => {
    assert.match(html, /id="adminPanelButton"/);
    assert.match(html, /id="adminPanelMobileButton"/);
    assert.match(css, /@media \(min-width:701px\)[\s\S]*?#adminPanelMobileButton\s*\{[\s\S]*?display:none !important;/);
    assert.match(css, /@media \(max-width:700px\)[\s\S]*?#adminPanelMobileButton\.is-admin-visible\s*\{[\s\S]*?display:inline-flex !important;/);
});

test("phone Sign out label is forced visible and header controls do not lift on touch", () => {
    assert.match(css, /#signOutNavBtn\s*\{\s*min-width:88px !important;/);
    assert.match(css, /#signOutNavBtn > span\s*\{[\s\S]*?display:inline !important;[\s\S]*?visibility:visible !important;/);
    assert.match(css, /#signOutNavBtn:active[\s\S]*?\.nav-secondary-row > \.settings-btn:active[\s\S]*?transform:none !important;/);
});

test("phone Settings and Notifications popovers use lower, viewport-safe positions", () => {
    assert.match(css, /\.settings-panel\s*\{[\s\S]*?max-height:min\(360px, calc\(100dvh - 48px\)\) !important;[\s\S]*?overflow-y:auto !important;/);
    assert.match(css, /\.worth-it-notification-panel\s*\{[\s\S]*?top:calc\(100% \+ 22px\) !important;/);
});


test("phone touch states neutralize transform and individual translate properties", () => {
    const phoneTouchBlock = css.slice(css.lastIndexOf("PHONE TOUCH STATE + FINAL VERTICAL OFFSETS"));
    assert.ok(phoneTouchBlock.includes("@media (max-width:700px)"));
    assert.ok(phoneTouchBlock.includes("translate:none !important;"));
    assert.ok(phoneTouchBlock.includes("rotate:none !important;"));
    assert.ok(phoneTouchBlock.includes("scale:none !important;"));
    assert.ok(phoneTouchBlock.includes("position:relative !important;"));
    assert.ok(phoneTouchBlock.includes("top:10px !important;"));
    assert.ok(phoneTouchBlock.includes("top:calc(100% + 42px) !important;"));
});


test("phone Settings popover shows only phone zoom guidance", () => {
    const phoneSettingsBlock = themeCss.slice(themeCss.lastIndexOf("PHONE SETTINGS POPOVER + TOUCH POSITION LOCK"));
    assert.match(phoneSettingsBlock, /body \.settings-panel \.settings-zoom-help\s*\{\s*display:block !important;/);
    assert.match(phoneSettingsBlock, /\.settings-zoom-help > p:nth-of-type\(1\)[\s\S]*?\.settings-zoom-help > p:nth-of-type\(2\)[\s\S]*?display:none !important;/);
});

test("phone Settings control stays locked at its idle position and Sign out moves up 5px", () => {
    const phoneSettingsBlock = themeCss.slice(themeCss.lastIndexOf("PHONE SETTINGS POPOVER + TOUCH POSITION LOCK"));
    assert.match(phoneSettingsBlock, /@media \(max-width:560px\)[\s\S]*?\.settings-btn:hover[\s\S]*?transform:translateY\(6px\) !important;[\s\S]*?translate:none !important;[\s\S]*?rotate:none !important;[\s\S]*?scale:none !important;/);
    assert.match(phoneSettingsBlock, /#signOutNavBtn\s*\{\s*top:5px !important;/);
});


test("mobile Admin Panel is shown only for the signed-in owner session", () => {
    assert.ok(admin.includes("function isAdminSession(session)"));
    assert.ok(admin.includes("return Boolean(session?.user?.id && email === ADMIN_EMAIL);"));
    assert.ok(admin.includes("function updateAdminPanelButton(authEventSession, hasAuthEventSession)"));
    assert.ok(admin.includes("onAuthStateChange(function(_event, session){ updateAdminPanelButton(session, true); });"));
    assert.ok(admin.includes("if(updateVersion !== adminButtonUpdateVersion) return;"));
    assert.ok(admin.includes("mobileButton.disabled = !admin;"));
    assert.match(html, /id="adminPanelMobileButton"[^>]*aria-hidden="true" tabindex="-1" disabled/);
    assert.ok(css.includes('#adminPanelMobileButton[aria-hidden="true"]'));
    assert.ok(css.includes('#adminPanelMobileButton[tabindex="-1"]'));
});


test("responsive primary navigation replaces the legacy floating Home control", () => {
    assert.ok(!html.includes('id="navHomeButton"'));
    assert.ok(!html.includes('id="navHomeRailToggle"'));
    assert.ok(html.includes('id="primaryNavigationRail"'));
    assert.ok(html.includes('id="mobilePrimaryNav"'));
    assert.ok(html.includes('class="menu-btn"'));
    assert.ok(html.includes('onclick="toggleMenu()"'));
    assert.ok(html.includes('id="navLinks"'));
    assert.ok(html.includes('onclick="openWeather()"'));
    assert.ok(html.includes('id="navOverflowItems"'));
    assert.ok(css.includes(".primary-navigation-rail"));
    assert.ok(css.includes(".mobile-primary-navigation"));
});

test("desktop rail and mobile dock use the new navigation destination set", () => {
    for (const id of ["primaryNavigationRail", "mobilePrimaryNav"]) assert.ok(html.includes('id="' + id + '"'));
    for (const destination of ["Home", "Calculators", "Create", "Chat", "Profile", "Settings"]) {
        assert.ok(html.includes('aria-label="' + destination + '"'), destination + " is present in primary navigation");
    }
    assert.ok(html.includes('header-leaderboard-btn'));
    assert.doesNotMatch(html, /id="navHomeButton"|id="navHomeRailToggle"/);
    assert.match(themeCss, /grid-template-columns: repeat\(6,minmax\(0,1fr\)\)/);
});

test("Home navigation uses the standard Home action without a second floating control", () => {
    assert.ok(html.includes('class="primary-navigation-item is-home"'));
    assert.ok(html.includes('class="mobile-primary-navigation-item is-home"'));
    assert.ok(html.includes('onclick="showHome()"'));
    assert.ok(app.includes("function showHome()"));
    assert.doesNotMatch(html, /showHomeKeepNavigationOpen/);
});

test("Home button keeps an opaque tile and displays a glowing edge on hover, focus and press", () => {
    assert.ok(themeCss.includes("#navHomeButton::before"));
    assert.ok(themeCss.includes("background: var(--surface-soft, var(--card-solid, var(--bg))) !important"));
    assert.ok(themeCss.includes("#navHomeButton:is(:hover, :focus, :focus-visible, :active)::before"));
    assert.ok(themeCss.includes("0 0 17px color-mix(in srgb, var(--worth-it-hover-glow"));
    assert.ok(themeCss.includes("html[data-theme=\"light\"] #navHomeButton::before"));
});


test("Home tile snaps instantly between compact and expanded states while the glow remains animated", () => {
    assert.ok(themeCss.includes("Closing or opening the navigation drawer should snap"));
    assert.ok(themeCss.includes("#navHomeButton:active"));
    assert.ok(themeCss.includes("transition: none !important;"));
    assert.ok(themeCss.includes("animation: none !important;"));
    assert.ok(themeCss.includes("#navHomeButton:is(:hover, :focus, :focus-visible, :active)::before"));
    assert.ok(themeCss.includes("background-color .18s ease"));
    assert.ok(html.includes("persistent-home-nav=20261212h"));
});


test("Dark and Light themes share the same strong glow on site buttons", () => {
    assert.match(themeCss, /html:not\(\[data-worth-it-custom-theme\]\) body :is\([\s\S]*?button[\s\S]*?\):is\(:hover, :focus-visible, :active\)/);
    assert.ok(themeCss.includes("0 0 0 1px color-mix(in srgb, var(--worth-it-hover-glow, var(--primary, #7c5cff)) 52%, transparent)"));
    assert.ok(themeCss.includes("0 0 17px color-mix(in srgb, var(--worth-it-hover-glow, var(--primary, #7c5cff)) 44%, transparent)"));
    assert.ok(themeCss.includes(":not(#navHomeButton)"));
});

test("Custom Theme Glow preset uses the same strong glow and the live palette hover colour", () => {
    assert.ok(themeCss.includes('data-worth-it-hover-effect="glow"'));
    assert.match(themeCss, /data-worth-it-hover-effect="glow"[\s\S]*?var\(--worth-it-hover-glow, var\(--primary\)\) 52%, transparent\)/);
    assert.match(themeCss, /data-worth-it-hover-effect="glow"[\s\S]*?var\(--worth-it-hover-glow, var\(--primary\)\) 44%, transparent\)/);
    assert.match(community, /setProperty\("--worth-it-hover-glow",theme\.hover\)/);
});

test("Home button follows Custom Theme button style, border, corner, animation, hover and focus settings", () => {
    assert.match(themeCss, /data-worth-it-button-style="gradient"\] #navHomeButton::before[\s\S]*?var\(--worth-it-theme-gradient\)/);
    assert.match(themeCss, /data-worth-it-button-style="solid"\] #navHomeButton::before[\s\S]*?var\(--worth-it-button-primary-background\)/);
    assert.match(themeCss, /data-worth-it-button-style="outline"\] #navHomeButton::before[\s\S]*?background: transparent/);
    assert.match(themeCss, /#navHomeButton::before[\s\S]*?border-radius: var\(--worth-it-theme-control-radius/);
    assert.match(themeCss, /data-worth-it-border-thickness="thick"\] #navHomeButton::before[\s\S]*?border-width: 2px/);
    assert.match(themeCss, /data-worth-it-button-animation="none"\] #navHomeButton::before[\s\S]*?transition: none/);
    assert.match(themeCss, /data-worth-it-button-animation="smooth"\] #navHomeButton::before[\s\S]*?\.32s ease/);
    assert.match(themeCss, /data-worth-it-hover-effect="none"\] #navHomeButton:is\(:hover, :active\)::before[\s\S]*?box-shadow: 0 2px 8px/);
    assert.match(themeCss, /data-worth-it-hover-effect="lift"\] #navHomeButton:is\(:hover, :active\)[\s\S]*?translateY\(-2px\)/);
    assert.match(themeCss, /data-worth-it-focus-appearance="prominent"\] #navHomeButton:focus-visible::before[\s\S]*?0 0 24px/);
    assert.match(community, /dataset\.worthItHoverEffect=theme\.hoverEffect/);
    assert.match(community, /dataset\.worthItButtonAnimation=theme\.buttonAnimation/);
});


test("Light theme Bugs and Suggestions utility button uses a clean white surface instead of grey", () => {
    assert.match(themeCss, /html\[data-theme="light"\]:not\(\[data-worth-it-custom-theme\]\) \.nav \.feedback-nav-btn\s*\{[\s\S]*?background: #fff !important;[\s\S]*?background-color: #fff !important/);
    assert.match(themeCss, /html\[data-theme="light"\]:not\(\[data-worth-it-custom-theme\]\) \.nav \.feedback-nav-btn:is\([\s\S]*?:hover, :focus, :focus-visible, :active[\s\S]*?var\(--worth-it-hover-glow/);
    assert.ok(html.includes("persistent-home-nav=20261212h"));
});


test("guest hamburger navigation keeps Little tools public and gates protected sections", () => {
    const navStart = html.indexOf('<nav class="nav">');
    const navEnd = html.indexOf("</nav>", navStart);
    const nav = html.slice(navStart, navEnd);

    const restrictedItems = nav.match(/data-nav-account-required hidden aria-hidden="true" inert/g) || [];
    assert.equal(restrictedItems.length, 8, "seven protected section links plus the header Leaderboard are gated until auth state resolves");

    for (const action of [
        "openWeather()",
        "openDiscounts()",
        "openMarketsFromMenu()",
        "openMoneyFromMenu()",
        "openCryptoFromMenu()",
        "openWaterLevelsFromMenu()",
        "openShipTrackingFromMenu()",
        "window.openWorthItUGCLeaderboards?.()"
    ]) {
        assert.ok(nav.includes('data-nav-account-required hidden aria-hidden="true" inert') &&
            nav.includes(action), action + " remains a protected menu destination");
    }

    assert.ok(nav.includes("Little tools that you might find useful"));
    assert.ok(nav.includes('id="navToolsSearch"'));
    assert.equal((nav.match(/class="nav-overflow-item nav-tool-item"/g) || []).length, 30,
        "all thirty public Little tools remain in the guest menu");
    const toolStart = nav.indexOf('id="navToolsSearch"');
    const firstClose = nav.indexOf("</div>", toolStart);
    const toolEnd = nav.indexOf("</div>", firstClose + 6);
    const publicToolsMarkup = nav.slice(toolStart, toolEnd);
    assert.doesNotMatch(publicToolsMarkup, /data-nav-account-required/,
        "the useful-tool search and all tool buttons are public");

    const start = app.indexOf("function syncHamburgerNavAccess(user)");
    const end = app.indexOf("function syncSignedInHeaderAccess(user)", start);
    const access = app.slice(start, end);
    assert.match(access, /item\.hidden = false/);
    assert.match(access, /item\.setAttribute\("aria-hidden", "false"\)/);
    assert.match(access, /item\.removeAttribute\("inert"\)/);
    assert.match(access, /item\.setAttribute\("data-nav-auth-gate", ""\)/);
    assert.match(app, /function handleRestrictedNavigationClick\(event\)[\s\S]*?stopImmediatePropagation\(\)[\s\S]*?openAuthModal\("signin"\)/,
        "the sign-in dialog opens before a protected destination's inline action can run");
    assert.match(themeCss, /#navLinks \[data-nav-account-required\]\[hidden\]\s*\{[\s\S]*?display: none !important/);
    assert.ok(html.includes("guest-nav-access=20261212a"), "the updated auth script keeps its existing cache history");
});


test("long useful-tool menu labels and descriptions truncate with ellipses without changing tool-page copy", () => {
    assert.match(css, /\.nav-overflow-item\.nav-tool-item\s*\{[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;/);
    assert.match(css, /\.nav-overflow-item\.nav-tool-item\s*>\s*span:last-child\s*\{[^}]*flex:\s*1 1 0%;[^}]*min-width:\s*0;[^}]*overflow:\s*hidden;/);
    assert.match(css, /\.nav-overflow-item\.nav-tool-item strong,\s*\.nav-overflow-item\.nav-tool-item small\s*\{[^}]*overflow:\s*hidden;[^}]*white-space:\s*nowrap;[^}]*text-overflow:\s*ellipsis;/);

    for (const [headingId, title, sectionId] of [
        ["etPercentTitle", "Percentage &amp; Discount Calculator", "percentageDiscountToolSection"],
        ["etCompareTitle", "Unit Price Comparator", "unitPriceComparatorSection"],
        ["etTimerTitle", "Stopwatch &amp; Countdown Timer", "stopwatchCountdownSection"],
        ["etAspectTitle", "Aspect Ratio Calculator", "aspectRatioCalculatorSection"],
        ["etMarkdownTitle", "Markdown Previewer", "markdownPreviewerSection"],
        ["etRandomTitle", "Random List Picker", "randomListPickerSection"],
        ["etBarcodeTitle", "Barcode Generator", "barcodeGeneratorSection"],
        ["etUuidTitle", "UUID Generator", "uuidGeneratorSection"],
        ["etShaTitle", "SHA-256 Checksum Tool", "sha256ChecksumSection"],
        ["etXmlTitle", "XML Formatter &amp; Validator", "xmlFormatterSection"],
        ["etYamlTitle", "YAML ↔ JSON Converter", "yamlJsonConverterSection"],
        ["etEntityTitle", "HTML Entity Encoder", "htmlEntityEncoderSection"],
        ["etGradientTitle", "CSS Gradient Generator", "cssGradientGeneratorSection"],
        ["etShadowTitle", "CSS Shadow Generator", "cssShadowGeneratorSection"],
        ["etScannerTitle", "QR &amp; Barcode Scanner", "barcodeScannerSection"],
        ["etFaviconTitle", "Favicon &amp; App Icon Generator", "faviconGeneratorSection"]
    ]) {
        const sectionStart = html.indexOf('id="' + sectionId + '"');
        const sectionEnd = html.indexOf("</section>", sectionStart);
        const section = html.slice(sectionStart, sectionEnd);
        assert.ok(section.includes('id="' + headingId + '">' + title + "</h2>"), title + " keeps its full page heading");
        assert.match(section, /<p>[^<]{12,}<\/p>/, title + " keeps its full page description");
    }
});


test("guest mode hides people Search and CalcaInfo AI, restoring them only for signed-in users", () => {
    const navStart = html.indexOf('<nav class="nav">');
    const navEnd = html.indexOf("</nav>", navStart);
    const nav = html.slice(navStart, navEnd);
    for (const id of ["worthItUserSearchBtn", "aiChatNavBtn"]) {
        const match = nav.match(new RegExp('<button[^>]*id="' + id + '"[^>]*>'));
        assert.ok(match && /hidden/.test(match[0]) && /aria-hidden="true"/.test(match[0]) && /inert/.test(match[0]),
            id + " starts inaccessible for guests");
    }
    assert.match(app, /function syncSignedInHeaderAccess\(user\)[\s\S]*?control\.hidden = !signedIn;[\s\S]*?control\.setAttribute\("aria-hidden", String\(!signedIn\)\)/);
    assert.match(app, /syncHamburgerNavAccess\(currentAuthUser\);\s*syncSignedInHeaderAccess\(currentAuthUser\);/);
});

test("Search icon and hit target are enlarged without allowing header controls to overlap", () => {
    assert.match(css, /\.nav-top-row \.nav-actions > #worthItUserSearchBtn\s*\{[\s\S]*?width: 44px !important;[\s\S]*?border: 2px solid var\(--border\) !important/);
    assert.match(css, /#worthItUserSearchBtn svg\s*\{[\s\S]*?width: 25px !important;[\s\S]*?height: 25px !important/);
    assert.match(css, /\.nav-secondary-row\s*\{[\s\S]*?gap: 8px !important;[\s\S]*?flex-wrap: nowrap !important/);
});


test("responsive header is a single grid with Explore, centered brand, currencies and right-side actions", () => {
    const navStart = html.indexOf('<div class="container nav-inner">');
    const navEnd = html.indexOf('</nav>', navStart);
    const header = html.slice(navStart, navEnd);
    const actionsStart = header.indexOf('<div class="nav-actions">');
    const actionsEnd = header.indexOf('</div>', actionsStart);
    assert.ok(actionsStart >= 0 && actionsEnd > actionsStart);
    assert.ok(header.slice(actionsStart, actionsEnd).includes('class="header-leaderboard-btn"'));
    assert.match(themeCss, /grid-template-columns:\s*48px minmax\(180px, 1fr\) minmax\(330px, max-content\)/);
    assert.match(themeCss, /\.nav-inner > \.nav-right-stack\s*\{[\s\S]*?grid-column:\s*3/);
    assert.match(themeCss, /\.nav-inner > \.calc-economy-nav\s*\{[\s\S]*?grid-row:\s*2/);
    assert.match(themeCss, /\.nav-inner > \.calc-economy-nav\[hidden\][\s\S]*?display:\s*none !important/);
    assert.match(html, /title="Explore"/);
});

test("mobile bottom navigation provides Profile and Settings together in a six-column dock", () => {
    const start = html.indexOf('<nav class="mobile-primary-navigation"');
    const end = html.indexOf('</nav>', start);
    const dock = html.slice(start, end);
    assert.ok(dock.includes('aria-label="Profile"'));
    assert.ok(dock.includes('aria-label="Settings"'));
    assert.match(themeCss, /grid-template-columns: repeat\(6,minmax\(0,1fr\)\)/);
    assert.match(themeCss, /\.mobile-primary-navigation-item\.primary-settings-nav-item\[hidden\]/);
});

test("desktop Explore drawer expands Home with the same continuous left sidebar", () => {
    assert.match(themeCss, /body:has\(#navLinks\.open\) \.primary-navigation-rail\s*\{[\s\S]*?width:\s*min\(360px/);
    assert.match(themeCss, /body:has\(#navLinks\.open\) \.primary-navigation-item\s*\{[\s\S]*?flex-direction:\s*row/);
    assert.match(themeCss, /#navLinks\.nav-links\.open\s*\{[\s\S]*?top:\s*calc\(var\(--worth-it-nav-header-height\) \+ var\(--worth-it-primary-nav-stack-height\)\)/);
});

test("desktop and phone Profile buttons open the signed-in user's own profile", () => {
    const desktopStart = html.indexOf('id="primaryProfileAvatar"');
    const mobileStart = html.indexOf('id="mobilePrimaryProfileAvatar"');
    assert.ok(desktopStart >= 0 && mobileStart >= 0);
    const desktopButtonStart = html.lastIndexOf("<button", desktopStart);
    const mobileButtonStart = html.lastIndexOf("<button", mobileStart);
    assert.ok(html.slice(desktopButtonStart, html.indexOf("</button>", desktopButtonStart)).includes("openWorthItOwnProfile"));
    assert.ok(html.slice(mobileButtonStart, html.indexOf("</button>", mobileButtonStart)).includes("openWorthItOwnProfile"));
});

test("responsive Profile avatar uses persisted photo or GIF and the existing online presence state", () => {
    assert.match(profileUi, /function renderPrimaryProfileAvatar\(hostId,profile\)/);
    assert.match(profileUi, /img\.className="primary-profile-avatar-image"/);
    assert.match(profileUi, /appendWorthItPresenceIndicator|updateWorthItPresenceNode/);
    assert.match(profileUi, /renderPrimaryProfileAvatar\("primaryProfileAvatar",profile\)/);
    assert.match(profileUi, /renderPrimaryProfileAvatar\("mobilePrimaryProfileAvatar",profile\)/);
    assert.match(profileUi, /getOwnProfileRow\(nextUser,true\)/);
});
