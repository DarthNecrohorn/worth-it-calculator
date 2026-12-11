import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const gameSource = readFileSync(new URL("../wonderworld-game.js", import.meta.url), "utf8");
const uiSource = readFileSync(new URL("../wonderworld-ui.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const routeSource = readFileSync(new URL("../routing.js", import.meta.url), "utf8");
const migration = readFileSync(new URL("../supabase/worth-it-wonderworld-progress.sql", import.meta.url), "utf8");

function loadGame() {
    const window = {};
    vm.runInNewContext(gameSource, { window, Object, Map, Set, String, Array, Date });
    return window.WonderWorldGame;
}

test("WonderWorld starts with four primal elements and has 50 curated discoveries", () => {
    const game = loadGame();
    assert.deepEqual(Array.from(game.STARTING_IDS), ["water", "fire", "earth", "air", "steam"]);
    assert.equal(game.totalDiscoveries, 54);
    assert.equal(game.ITEMS.length - game.STARTING_IDS.length, 50);
    assert.equal(game.ITEMS.filter(item => game.STARTING_IDS.includes(item.id)).length, 4);
});

test("every curated discovery is reachable from the four starting elements", () => {
    const game = loadGame();
    const known = new Set(game.STARTING_IDS);
    let changed = true;
    while (changed) {
        changed = false;
        for (const recipe of game.RECIPES) {
            if (known.has(recipe.first) && known.has(recipe.second) && !known.has(recipe.result)) {
                known.add(recipe.result);
                changed = true;
            }
        }
    }
    assert.equal(known.size, game.ITEMS.length, "all catalog items should be discoverable through valid combinations");
    assert.equal(new Set(game.RECIPES.map(recipe => recipe.key)).size, game.RECIPES.length, "recipe pairs must be unique");
});

test("known combinations are order-independent and unknown combinations stay harmless", () => {
    const game = loadGame();
    assert.equal(game.combine("water", "fire").result, "steam");
    assert.equal(game.combine("fire", "water").result, "steam");
    assert.equal(game.combine("water", "bird"), null);
    assert.equal(game.combine("not-an-item", "fire"), null);
});

test("progress normalization rejects unknown IDs and malformed saved experiments", () => {
    const game = loadGame();
    const progress = game.normalizeProgress({
        version: 9,
        discoveredItems: ["water", "water", "fire", "earth", "air", "steam", "admin-only", 42],
        discoveredRecipes: ["fire+water", "unknown"],
        savedExperiments: [{first:"water",second:"fire",result:"not-steam"}]
    });
    assert.deepEqual(Array.from(progress.discoveredItems), ["water", "fire", "earth", "air", "steam"]);
    assert.deepEqual(Array.from(progress.discoveredRecipes), ["fire+water"]);
    assert.equal(progress.savedExperiments.length, 0);
    assert.equal(progress.version, 1);
});

test("a valid discovery and saved experiment are recorded once", () => {
    const game = loadGame();
    const combo = game.combine("water", "fire");
    const discovered = game.discover(game.defaultProgress(), combo);
    assert.equal(discovered.isNew, true);
    assert.ok(discovered.progress.discoveredItems.includes("steam"));
    const repeated = game.discover(discovered.progress, combo);
    assert.equal(repeated.isNew, false);
    const saved = game.saveExperiment(discovered.progress, combo, "2026-12-11T12:00:00.000Z");
    assert.equal(saved.saved, true);
    assert.equal(saved.progress.savedExperiments.length, 1);
    const duplicate = game.saveExperiment(saved.progress, combo, "2026-12-11T12:01:00.000Z");
    assert.equal(duplicate.saved, false);
    assert.equal(duplicate.progress.savedExperiments.length, 1);
});

test("WonderWorld route and assets are wired before the route resolver runs", () => {
    assert.match(html, /id="wonderWorldSection"/);
    const ids = [...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]);
    assert.equal(ids.length, new Set(ids).size, "the page must not contain duplicate element IDs");
    assert.match(html, /openWonderWorldFromMenu\(\)/);
    assert.ok(html.indexOf('wonderworld-game.js') < html.indexOf('routing.js'), "game core must load before the UI and route resolver");
    assert.ok(html.indexOf('wonderworld-ui.js') < html.indexOf('routing.js'), "WonderWorld UI must define its route handler before routing.js");
    assert.match(routeSource, /"\/wonderworld"\s*:\s*"openWonderWorld"/);
    assert.match(routeSource, /name !== "openWonderWorld"[\s\S]{0,160}hideWonderWorldSection/);
});

test("WonderWorld persistence is limited to the authenticated owner", () => {
    assert.match(migration, /enable row level security/i);
    assert.match(migration, /for select\s+to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)/i);
    assert.match(migration, /for insert\s+to authenticated\s+with check \(\(select auth\.uid\(\)\) = user_id\)/i);
    assert.match(migration, /for update\s+to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)\s+with check \(\(select auth\.uid\(\)\) = user_id\)/i);
    assert.match(migration, /revoke all privileges/i);
    assert.doesNotMatch(migration, /grant\s+[^;]*\bto\s+(anon|public)\b/i);
});

test("WonderWorld UI never stores account progress in shared local storage", () => {
    assert.doesNotMatch(uiSource, /localStorage/);
    assert.match(uiSource, /worth_it_wonderworld_progress/);
    assert.match(uiSource, /sessionStorage/);
});
