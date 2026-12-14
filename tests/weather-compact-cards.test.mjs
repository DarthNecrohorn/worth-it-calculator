import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../weather-compact.css", import.meta.url), "utf8");
const weather = readFileSync(new URL("../weather-ui.js", import.meta.url), "utf8");

test("compact Weather styles load after the shared and overlay styles", () => {
    const shared = html.indexOf('href="style.css?v=');
    const sectionThemes = html.indexOf('href="section-themes.css?v=section-themes-20261030a"');
    const overlay = html.indexOf('href="feedback-admin-overlays.css?v=feedback-admin-overlays-20261030b"');
    const compact = html.indexOf('href="weather-compact.css?v=weather-mobile-pages-theme-glow-20261214a"');

    assert.ok(shared >= 0 && sectionThemes > shared);
    assert.ok(overlay > sectionThemes && compact > overlay);
});

test("current Weather card uses less padding and tighter condition spacing", () => {
    assert.match(css, /#weatherSection \.weather-card\s*\{[^}]*padding:18px !important;/);
    assert.match(css, /#weatherSection \.weather-main\s*\{[^}]*padding:4px 0 16px !important;/);
    assert.match(css, /#weatherSection \.weather-icon\s*\{[^}]*font-size:50px !important;/);
    assert.match(css, /#weatherSection \.weather-details > div\s*\{[^}]*padding:10px 8px !important;/);
});

test("forecast cards are shorter on desktop and display three columns on phones", () => {
    assert.match(css, /#weatherSection #weatherForecast \.weather-forecast-card\s*\{[^}]*padding:11px 9px !important;/);
    assert.match(css, /#weatherSection #weatherForecast \.weather-forecast-icon\s*\{[^}]*font-size:27px !important;/);
    assert.match(css, /@media \(max-width:760px\)[\s\S]*?#weatherSection #weatherForecast\s*\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\) !important;/);
    assert.match(css, /@media \(max-width:420px\)[\s\S]*?#weatherSection #weatherForecast\s*\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\) !important;/);
    assert.match(css, /#weatherSection #weatherForecast \.weather-forecast-temp strong\s*\{[^}]*font-size:14px;/);
});

test("selected-day details also use a compact responsive grid", () => {
    assert.match(css, /#weatherSection #weatherDayDetails\s*\{[^}]*padding:16px !important;/);
    assert.match(css, /#weatherSection #weatherDayDetails \.weather-detail-item\s*\{[^}]*padding:10px !important;/);
    assert.match(css, /#weatherSection #weatherDayDetails \.weather-details-grid\s*\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
    assert.match(css, /#weatherSection #weatherDayDetails \.weather-details-grid\s*\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\) !important;/);
});

test("all existing forecast values and day selection stay present", () => {
    assert.match(weather, /weatherForecastData\.forEach\(\(forecastDay, index\) =>/);
    assert.match(weather, /forecastDay\.tempmax/);
    assert.match(weather, /forecastDay\.tempmin/);
    assert.match(weather, /forecastDay\.precipprob/);
    assert.match(weather, /selectForecastDay\(weatherForecastData, index\)/);
    assert.match(weather, /weather-forecast-card/);
});


test("Weather falls back to Cloudflare's approximate visitor location when browser geolocation is denied", () => {
    const api = readFileSync(new URL("../functions/api/weather.js", import.meta.url), "utf8");
    assert.match(weather, /trying approximate network location/);
    assert.match(weather, /if\(!navigator\.geolocation\)\{[\s\S]*?getApproximateNetworkWeatherLocation\(\)\.then\(resolve\)\.catch\(reject\)/);
    assert.match(weather, /\/api\/weather\?action=location/);
    assert.match(weather, /saveBrowserLocationCache\(fallback\)/);
    assert.match(api, /url\.searchParams\.get\("action"\) === "location"/);
    assert.match(api, /context\.request\.cf/);
    assert.match(api, /Approximate network location is unavailable/);
});


test("phone forecast is paginated into six cards and then the remaining forecast cards", () => {
    assert.match(weather, /weatherForecastPage === 0 \? 0 : 6/);
    assert.match(weather, /Math\.min\(6, weatherForecastData\.length\)/);
    assert.match(weather, /: weatherForecastData\.length/);
    assert.match(weather, /weatherForecastData\.length > 6 \? 2 : 1/);
    assert.match(weather, /card\.hidden = index < firstIndex \|\| index >= lastIndex/);
    assert.match(weather, /window\.matchMedia\("\(max-width: 600px\)"\)/);
    assert.match(weather, /weather-forecast-pagination/);
    assert.match(weather, /Previous forecast page/);
    assert.match(weather, /Next forecast page/);
    assert.match(weather, /insertAfter\.insertAdjacentElement\(/);
    assert.match(css, /#weatherSection #weatherForecast \.weather-forecast-card\[hidden\][\s\S]*display:none !important/);
    assert.match(css, /@media \(max-width:600px\)[\s\S]*weather-forecast-pagination:not\(\[hidden\]\)[\s\S]*display:flex/);
});

test("Weather card and detail-grid glow follow Custom Theme palette and settings", () => {
    assert.match(css, /var\(--worth-it-hover-glow,var\(--primary,#7c5cff\)\)/);
    assert.match(css, /data-worth-it-shadow-intensity="none"/);
    assert.match(css, /data-worth-it-shadow-intensity="soft"/);
    assert.match(css, /data-worth-it-shadow-intensity="strong"/);
    assert.match(css, /data-worth-it-hover-effect="glow"/);
    assert.match(css, /data-worth-it-hover-effect="lift"/);
    assert.match(css, /data-worth-it-hover-effect="none"/);
    assert.match(css, /data-worth-it-border-thickness="thin"/);
    assert.match(css, /data-worth-it-border-thickness="thick"/);
    assert.match(css, /data-worth-it-button-animation="smooth"/);
    assert.match(css, /data-worth-it-focus-appearance="prominent"/);
    assert.match(css, /#weatherDayDetails/);
    assert.match(css, /\.weather-detail-item/);
});
