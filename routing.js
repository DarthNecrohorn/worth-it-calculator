/*
 * Shareable top-level routes for Worth It Calculator.
 * Calculator IDs are intentionally stable: /calculator/0 is the standard
 * Basic/Advanced/Scientific calculator; /calculator/1..50 follow the
 * existing calculator catalog order.
 */
(function () {
    "use strict";

    const CALCULATOR_TYPES = [
        "cars", "savings", "investment", "loan", "purchase", "salary",
        "pc", "phone", "rent", "energy", "solar", "heating",
        "ownership", "usednew", "carrepair", "taxi", "publictransport",
        "creditcard", "debtpayoff", "emergency", "buysubscribe",
        "repairreplace", "fuelcost", "depreciation", "carloan",
        "evcharging", "parkingcost", "inflation", "budget", "networth",
        "discount", "opportunity", "laptopdesktop", "phonerepair",
        "cloudstorage", "internetplan", "appliance", "watercost",
        "heatingcompare", "rentafford", "evhybrid", "carinsurance",
        "compound", "savingsgoal", "priceincrease", "monitorupgrade",
        "storageupgrade", "electricitybill", "renovation", "mortgageafford"
    ];

    const CALCULATOR_SLUGS = [
        "ev-vs-gas", "savings", "investment", "loan", "purchase-worth-it", "salary",
        "pc-upgrade", "phone-upgrade", "rent-vs-buy", "energy-cost", "solar", "heating",
        "car-ownership-cost", "used-vs-new-car", "car-repair-vs-replace", "car-vs-taxi",
        "car-vs-public-transport", "credit-card-cost", "debt-payoff", "emergency-fund",
        "buy-vs-subscribe", "repair-vs-replace", "fuel-cost", "car-depreciation", "car-loan",
        "ev-charging-cost", "parking-cost", "inflation", "monthly-budget", "net-worth",
        "discount", "opportunity-cost", "laptop-vs-desktop", "phone-repair-vs-replace",
        "cloud-vs-local-storage", "internet-plan-cost", "appliance-replacement", "water-cost",
        "heating-system-comparison", "rent-affordability", "ev-vs-hybrid", "car-insurance-cost",
        "compound-interest", "savings-goal", "price-increase", "monitor-upgrade", "storage-upgrade",
        "electricity-bill", "home-renovation-roi", "mortgage-affordability"
    ];

    const SECTION_PATHS = {
        "/weather": "openWeather",
        "/shop": "openDiscounts",
        "/web-shop": "openWebShop",
        "/markets": "openMarkets",
        "/currencies": "openMoney",
        "/cryptocurrencies": "openCrypto",
        "/water-levels": "openWaterLevels",
        "/ship-tracking": "openShipTracking",
        "/tools/time-zone-converter": "openTimeZoneTool",
        "/tools/date-calculator": "openDateCalculator",
        "/tools/text-toolkit": "openTextToolkit",
        "/tools/unit-converter": "openUnitConverter",
        "/tools/json-toolkit": "openJsonToolkit",
        "/tools/timestamp-converter": "openTimestampConverter",
        "/tools/url-encoder-decoder": "openUrlEncoder",
        "/tools/csv-json-converter": "openCsvJsonConverter",
        "/tools/qr-code-generator": "openQrCodeGenerator",
        "/tools/image-toolbox": "openImageToolbox",
        "/tools/password-generator": "openPasswordGenerator",
        "/tools/pdf-toolkit": "openPdfToolkit",
        "/tools/color-toolkit": "openColorToolkit",
        "/tools/text-diff-checker": "openTextDiffChecker",
        "/tools/percentage-discount-calculator": "openPercentageDiscountCalculator",
        "/tools/unit-price-comparator": "openUnitPriceComparator",
        "/tools/stopwatch-countdown-timer": "openStopwatchCountdown",
        "/tools/aspect-ratio-calculator": "openAspectRatioCalculator",
        "/tools/markdown-previewer": "openMarkdownPreviewer",
        "/tools/random-list-picker": "openRandomListPicker",
        "/tools/barcode-generator": "openBarcodeGenerator",
        "/tools/uuid-generator": "openUuidGenerator",
        "/tools/sha-256-checksum-tool": "openSha256Tool",
        "/tools/xml-formatter-validator": "openXmlFormatter",
        "/tools/yaml-json-converter": "openYamlJsonConverter",
        "/tools/html-entity-encoder": "openHtmlEntityEncoder",
        "/tools/css-gradient-generator": "openCssGradientGenerator",
        "/tools/css-shadow-generator": "openCssShadowGenerator",
        "/tools/qr-barcode-scanner": "openBarcodeScanner",
        "/tools/favicon-app-icon-generator": "openFaviconGenerator",
        "/settings": "openFullSettings",
        "/settings/account": "openSettingsAccount",
        "/settings/security": "openSettingsSecurity",
        "/settings/privacy": "openSettingsPrivacy",
        "/settings/notifications": "openSettingsNotifications",
        "/settings/data": "openSettingsData",
        "/settings/appearance": "openSettingsAppearance"
    };

    const LEGAL_PATHS = new Set([
        "/terms-of-use",
        "/community-rules",
        "/privacy-policy",
        "/cookie-storage-policy",
        "/affiliate-disclosure",
        "/disclaimer"
    ]);

    const originalFunctions = Object.create(null);
    let applyingRoute = false;

    function normalizePath(pathname) {
        let path = String(pathname || "/");
        if (path !== "/") path = path.replace(/\/+$/, "");
        if (path === "/index.html") return "/";
        return path || "/";
    }

    function currentBrowserLocation() {
        return window.location.pathname + window.location.search + window.location.hash;
    }

    function setPath(path, replace) {
        const target = normalizePath(path);
        if (!target) return;
        if (
            normalizePath(window.location.pathname) === target &&
            !window.location.search &&
            !window.location.hash
        ) return;

        const priorState = window.history.state && typeof window.history.state === "object"
            ? window.history.state
            : {};
        const previousRoute = replace
            ? (typeof priorState.worthItRoutePrevious === "string" ? priorState.worthItRoutePrevious : null)
            : currentBrowserLocation();
        const nextState = {
            worthItRoute: true,
            worthItRoutePath: target,
            worthItRoutePrevious: previousRoute
        };
        const method = replace ? "replaceState" : "pushState";
        window.history[method](nextState, "", target);
    }

    function pathForCalculator(type) {
        if (type === "basic" || type === "advanced" || type === "scientific") {
            return "/calculators/basic-calculator";
        }
        const index = CALCULATOR_TYPES.indexOf(String(type || ""));
        return index >= 0 ? "/calculators/" + CALCULATOR_SLUGS[index] : null;
    }

    function patchRouteFunction(name, getPath) {
        const original = window[name];
        if (typeof original !== "function") return;

        originalFunctions[name] = original;
        window[name] = function () {
            if (typeof window.hideEverydayToolsSection === "function") window.hideEverydayToolsSection();
            if (name !== "openWorthItUGCCalculator") {
                const ugcDetail = document.getElementById("ugcDetailSection");
                if (ugcDetail) ugcDetail.hidden = true;
            }
            if (name !== "openFullSettings") {
                if (typeof window.setWorthItCustomThemeSettingsOpen === "function") window.setWorthItCustomThemeSettingsOpen(false);
                const settingsPage = document.getElementById("settingsPage");
                if (settingsPage) settingsPage.style.display = "none";
            }
            if (name !== "openWorthItProfile" && typeof window.hideWorthItProfileSection === "function") {
                window.hideWorthItProfileSection();
            }
            if (!applyingRoute) {
                const path = typeof getPath === "function"
                    ? getPath.apply(this, arguments)
                    : getPath;
                if (path) setPath(path, false);
            }
            return original.apply(this, arguments);
        };
    }

    patchRouteFunction("showHome", "/");
    patchRouteFunction("openWorthItProfile", function (worthItId) {
        const id = Number(worthItId);
        return Number.isSafeInteger(id) && id > 0 ? "/profile/" + id : null;
    });
    patchRouteFunction("openWorthItUGCCalculator", function (calculatorId) {
        const id = String(calculatorId || "").toLowerCase();
        return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)
            ? "/calculator/ugc/" + id
            : null;
    });

    // Return to the exact route that opened this profile. Directly opened
    // profiles have no recorded in-app predecessor and safely fall back to Home.
    window.backFromWorthItProfile = function () {
        const state = window.history.state && typeof window.history.state === "object"
            ? window.history.state
            : {};
        const currentPath = normalizePath(window.location.pathname);
        const previousRoute = typeof state.worthItRoutePrevious === "string"
            ? state.worthItRoutePrevious
            : "";

        if (
            previousRoute.startsWith("/") &&
            normalizePath(previousRoute.split(/[?#]/, 1)[0]) !== currentPath
        ) {
            if (window.history.length > 1) {
                window.history.back();
                return;
            }
            // Defensive fallback for unusual history-restoration cases where the
            // recorded in-app predecessor exists but no prior entry is available.
            window.history.replaceState({
                worthItRoute: true,
                worthItRoutePath: normalizePath(previousRoute.split(/[?#]/, 1)[0]),
                worthItRoutePrevious: null
            }, "", previousRoute);
            applyRoute(window.location.pathname, { initial: false });
            return;
        }

        // A directly opened profile has no in-app predecessor. Replace this entry with
        // Home before rendering it, so the URL cannot remain /profile/:id over Home content.
        window.history.replaceState({
            worthItRoute: true,
            worthItRoutePath: "/",
            worthItRoutePrevious: null
        }, "", "/");
        const showHome = typeof window.showHome === "function" ? window.showHome : originalFunctions.showHome;
        if (typeof showHome === "function") showHome.call(window);
    };
    patchRouteFunction("openWorthItProfileConnections", function (worthItId, category) {
        const id = Number(worthItId);
        const type = String(category || "").toLowerCase();
        return Number.isSafeInteger(id) && id > 0 && ["friends", "followers", "following"].includes(type)
            ? "/profile/" + id + "/" + type
            : null;
    });
    patchRouteFunction("openCalculator", function (type) {
        return pathForCalculator(type);
    });

    Object.keys(SECTION_PATHS).forEach(function (path) {
        patchRouteFunction(SECTION_PATHS[path], path);
    });

    // Profile cards often render ordinary <a href="/profile/:id"> links. Letting
    // those navigate natively reloads the page and drops our route-history state.
    // Keep normal browser affordances (new tab, middle-click, modified click) intact,
    // but route a plain same-origin click through the SPA.
    document.addEventListener("click", function (event) {
        if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        ) return;

        const clicked = event.target;
        const anchor = clicked && typeof clicked.closest === "function"
            ? clicked.closest("a[href]")
            : null;
        if (!anchor || anchor.hasAttribute("download")) return;
        if (anchor.target && anchor.target.toLowerCase() !== "_self") return;

        let url;
        try {
            url = new URL(anchor.href, window.location.href);
        } catch (_) {
            return;
        }
        if (url.origin !== window.location.origin) return;

        const path = normalizePath(url.pathname);
        const connectionMatch = path.match(/^\/profile\/(\d+)\/(friends|followers|following)$/);
        const profileMatch = path.match(/^\/profile\/(\d+)$/);
        const ugcCalculatorMatch = path.match(/^\/calculator\/ugc\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i);
        if (!connectionMatch && !profileMatch && !ugcCalculatorMatch) return;

        event.preventDefault();
        if (ugcCalculatorMatch) {
            if (typeof window.openWorthItUGCCalculator === "function") {
                window.openWorthItUGCCalculator(ugcCalculatorMatch[1].toLowerCase());
            }
            return;
        }

        const id = Number((connectionMatch || profileMatch)[1]);
        if (!Number.isSafeInteger(id) || id < 1) return;
        if (connectionMatch && typeof window.openWorthItProfileConnections === "function") {
            window.openWorthItProfileConnections(id, connectionMatch[2]);
        } else if (typeof window.openWorthItProfile === "function") {
            window.openWorthItProfile(id);
        }
    });

    function showHomeAndScroll(targetId, behavior) {
        const showHome = originalFunctions.showHome || window.showHome;
        if (typeof showHome === "function") showHome.call(window);
        window.setTimeout(function () {
            const target = document.getElementById(targetId);
            if (target) {
                target.scrollIntoView({
                    behavior: behavior || "smooth",
                    block: "start"
                });
            }
        }, 60);
    }

    window.openCalculatorGallery = function () {
        if (!applyingRoute) setPath("/calculators", false);
        showHomeAndScroll("calculators", applyingRoute ? "auto" : "smooth");
    };

    // Replace the old FAQ anchor action so it also has a stable, shareable URL.
    window.scrollToFAQ = function () {
        if (!applyingRoute) setPath("/faq", false);
        showHomeAndScroll("faq", applyingRoute ? "auto" : "smooth");
    };

    function resolveRoute(path) {
        if (path === "/") return { kind: "home" };
        if (path === "/calculators") return { kind: "anchor", target: "calculators" };
        if (path === "/faq") return { kind: "anchor", target: "faq" };

        const profileConnectionsMatch = path.match(/^\/profile\/(\d+)\/(friends|followers|following)$/);
        if (profileConnectionsMatch) {
            const id = Number(profileConnectionsMatch[1]);
            if (Number.isSafeInteger(id) && id > 0) return { kind: "profile-connections", id: id, category: profileConnectionsMatch[2] };
            return null;
        }

        const profileMatch = path.match(/^\/profile\/(\d+)$/);
        if (profileMatch) {
            const id = Number(profileMatch[1]);
            if (Number.isSafeInteger(id) && id > 0) return { kind: "profile", id: id };
            return null;
        }

        const ugcCalculatorMatch = path.match(/^\/calculator\/ugc\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i);
        if (ugcCalculatorMatch) return { kind: "ugc-calculator", id: ugcCalculatorMatch[1].toLowerCase() };

        const calculatorSlugMatch = path.match(/^\/calculators\/([a-z0-9-]+)$/);
        if (calculatorSlugMatch) {
            const slug = calculatorSlugMatch[1];
            if (slug === "basic-calculator") return { kind: "calculator", type: "basic" };
            const slugIndex = CALCULATOR_SLUGS.indexOf(slug);
            if (slugIndex >= 0) return { kind: "calculator", type: CALCULATOR_TYPES[slugIndex] };
            return null;
        }

        const calculatorMatch = path.match(/^\/calculator\/(\d+)$/);
        if (calculatorMatch) {
            const id = Number(calculatorMatch[1]);
            if (id === 0) return { kind: "calculator", type: "basic" };
            if (id >= 1 && id <= CALCULATOR_TYPES.length) {
                return { kind: "calculator", type: CALCULATOR_TYPES[id - 1] };
            }
            return { kind: "invalid-calculator" };
        }

        if (path === "/wonderworld" || path === "/tools") return { kind: "legacy-redirect", target: "/tools/time-zone-converter" };

        if (Object.prototype.hasOwnProperty.call(SECTION_PATHS, path)) {
            return { kind: "section", functionName: SECTION_PATHS[path] };
        }
        return null;
    }

    function applyRoute(path, options) {
        const normalized = normalizePath(path);
        if (LEGAL_PATHS.has(normalized)) return;

        const route = resolveRoute(normalized);
        if (!route) return;
        if (route.kind === "legacy-redirect") {
            const prior = window.history.state && typeof window.history.state === "object"
                ? window.history.state
                : {};
            window.history.replaceState({
                ...prior,
                worthItRoute: true,
                worthItRoutePath: route.target
            }, "", route.target);
            applyRoute(route.target, { initial: false });
            return;
        }

        if (route.kind !== "ugc-calculator") {
            const ugcDetail = document.getElementById("ugcDetailSection");
            if (ugcDetail) ugcDetail.hidden = true;
        }
        if (typeof window.setWorthItCustomThemeSettingsOpen === "function") window.setWorthItCustomThemeSettingsOpen(false);
        const settingsPage = document.getElementById("settingsPage");
        if (settingsPage) settingsPage.style.display = "none";

        const rawPath = window.location.pathname;
        if (rawPath !== normalized && (options && options.initial)) {
            window.history.replaceState(
                window.history.state || { worthItRoute: true },
                "",
                normalized + window.location.search + window.location.hash
            );
        }

        applyingRoute = true;
        try {
            if (route.kind !== "profile" && route.kind !== "profile-connections" && typeof window.hideWorthItProfileSection === "function") {
                window.hideWorthItProfileSection();
            }
            if (route.kind === "home") {
                if (!(options && options.initial)) {
                    const showHome = originalFunctions.showHome || window.showHome;
                    if (typeof showHome === "function") showHome.call(window);
                }
                return;
            }

            if (route.kind === "anchor") {
                showHomeAndScroll(route.target, options && options.initial ? "auto" : "smooth");
                return;
            }

            if (route.kind === "ugc-calculator") {
                const openUGCCalculator = function () {
                    if (typeof window.openWorthItUGCCalculator === "function") {
                        window.openWorthItUGCCalculator(route.id, { fromUrl: true });
                    }
                };
                if (window.worthItUGCReady && typeof window.worthItUGCReady.then === "function") {
                    Promise.resolve(window.worthItUGCReady).then(openUGCCalculator, openUGCCalculator);
                } else {
                    openUGCCalculator();
                }
                return;
            }

            if (route.kind === "calculator") {
                const openCalculator = originalFunctions.openCalculator || window.openCalculator;
                if (typeof openCalculator === "function") openCalculator.call(window, route.type);
                return;
            }

            if (route.kind === "section") {
                const fn = originalFunctions[route.functionName] || window[route.functionName];
                if (typeof fn === "function") fn.call(window);
                return;
            }
            if (route.kind === "profile") {
                const fn = originalFunctions.openWorthItProfile || window.openWorthItProfile;
                if (typeof fn === "function") fn.call(window, route.id, { fromUrl: true });
                return;
            }

            if (route.kind === "profile-connections") {
                const fn = originalFunctions.openWorthItProfileConnections || window.openWorthItProfileConnections;
                if (typeof fn === "function") fn.call(window, route.id, route.category, { fromUrl: true });
            }
        } finally {
            applyingRoute = false;
        }
    }

    // Return to the exact in-app route that opened the current page. Direct
    // links without a recorded predecessor use the caller's safe fallback route.
    window.backFromWorthItRoute = function (fallbackPath) {
        const state = window.history.state && typeof window.history.state === "object"
            ? window.history.state
            : {};
        const previousRoute = typeof state.worthItRoutePrevious === "string"
            ? state.worthItRoutePrevious
            : "";
        let previousPath = "";
        try {
            if (previousRoute.startsWith("/")) {
                previousPath = normalizePath(new URL(previousRoute, window.location.origin).pathname);
            }
        } catch (_) {}

        const currentPath = normalizePath(window.location.pathname);
        if (previousPath && previousPath !== currentPath && window.history.length > 1) {
            window.history.back();
            return true;
        }

        const fallback = String(fallbackPath || "/");
        let fallbackUrl;
        try {
            fallbackUrl = new URL(fallback, window.location.origin);
        } catch (_) {
            fallbackUrl = new URL("/", window.location.origin);
        }
        const target = normalizePath(fallbackUrl.pathname);
        const targetUrl = target + fallbackUrl.search + fallbackUrl.hash;
        window.history.replaceState({
            worthItRoute: true,
            worthItRoutePath: target,
            worthItRoutePrevious: null
        }, "", targetUrl);
        applyRoute(target, { initial: false });
        return false;
    };

    window.backFromWebShop = function () {
        return window.backFromWorthItRoute("/");
    };


    window.addEventListener("popstate", function () {
        applyRoute(window.location.pathname, { initial: false });
    });

    // Respect the existing legal-document router. Otherwise dispatch a direct URL.
    const initialPath = normalizePath(window.location.pathname);
    const initialRoute = resolveRoute(initialPath);
    const isInitialProfileRoute = initialRoute &&
        (initialRoute.kind === "profile" || initialRoute.kind === "profile-connections");

    const root = document.documentElement;
    const waitForProfileAuth = isInitialProfileRoute &&
        root.classList.contains("worth-it-profile-route-pending");

    if (waitForProfileAuth) {
        // Keep the solid theme cover until auth is resolved and the requested profile route is shown.
        Promise.resolve(window.worthItAuthReady)
            .catch(function () {})
            .then(function () {
                try {
                    applyRoute(window.location.pathname, { initial: true });
                } finally {
                    root.classList.remove("worth-it-profile-route-pending");
                    root.classList.remove("worth-it-initial-paint");
                }
            });
    } else {
        try {
            if (!LEGAL_PATHS.has(initialPath) && initialPath !== "/") {
                applyRoute(initialPath, { initial: true });
                root.classList.remove("worth-it-profile-route-pending");
            } else if (window.location.pathname === "/index.html") {
                window.history.replaceState(window.history.state || null, "", "/");
            }
        } finally {
            // The selected initial route is now installed; reveal the page without a wrong-section flash.
            root.classList.remove("worth-it-initial-paint");
        }
    }

    // Expose the stable calculator index map for diagnostics and future additions.
    window.WORTH_IT_CALCULATOR_ROUTES = Object.freeze(
        CALCULATOR_TYPES.reduce(function (result, type, index) {
            result[type] = "/calculator/" + (index + 1);
            return result;
        }, { basic: "/calculator/0", advanced: "/calculator/0", scientific: "/calculator/0" })
    );
})();