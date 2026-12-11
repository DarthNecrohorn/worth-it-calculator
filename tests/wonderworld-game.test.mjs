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
    vm.runInNewContext(gameSource, { window });
    return window.WonderWorldGame;
}

test("WonderWorld creates a bounded 2D world with terrain and living inhabitants", () => {
    const game = loadGame();
    const world = game.createWorld(12345);
    assert.equal(world.version, 2);
    assert.equal(world.width, game.WIDTH);
    assert.equal(world.height, game.HEIGHT);
    assert.equal(world.tiles.length, world.width * world.height);
    assert.ok(world.tiles.includes(game.TILE.WATER), "the starter world includes a river");
    assert.ok(world.tiles.includes(game.TILE.STONE), "the starter world includes a rocky ridge");
    assert.ok(world.entities.some(entity => entity.type === "tree"));
    assert.ok(world.entities.some(entity => entity.type === "rabbit"));
    assert.ok(world.entities.some(entity => entity.type === "human"));
    assert.ok(world.entities.every(entity => Math.abs(entity.x % 1 - 0.5) < 0.001 && Math.abs(entity.y % 1 - 0.5) < 0.001));
    assert.ok(world.entities.length <= game.MAX_ENTITIES);
});

test("terrain placement is bounded and aquatic creatures need water", () => {
    const game = loadGame();
    const world = game.createWorld();
    assert.equal(game.paintTile(world, 1, 1, "water"), true);
    assert.equal(game.tileAt(world, 1, 1), game.TILE.WATER);
    assert.equal(game.paintTile(world, -1, 1, "water"), false);
    assert.equal(game.paintTile(world, 1, 1, "lava"), false);
    assert.equal(game.placeEntity(world, "fish", 1.5, 1.5)?.type, "fish");
    assert.equal(game.placeEntity(world, "rabbit", 1.5, 1.5), null);
    assert.equal(game.placeEntity(world, "person-who-does-not-exist", 2.5, 2.5), null);
});

test("plants grow over time and rain accelerates growth", () => {
    const game = loadGame();
    const world = game.createWorld(98);
    const tree = world.entities.find(entity => entity.type === "tree");
    const before = tree.growth;
    world.weather = "rain";
    game.tickWorld(world, 4);
    assert.ok(tree.growth > before);
    assert.equal(world.tick, 4);
});

test("creatures move within the map and cannot walk through water or stone", () => {
    const game = loadGame();
    const world = game.normalizeWorld({
        version: 2,
        width: 20,
        height: 14,
        tiles: Array(20 * 14).fill(game.TILE.GRASS),
        entities: [{ id: 1, type: "rabbit", x: 10, y: 8, dir: 0, hunger: 5, thirst: 5 }],
        nextId: 2,
        randomSeed: 17
    });
    const rabbit = world.entities.find(entity => entity.type === "rabbit");
    const start = { x: rabbit.x, y: rabbit.y };
    game.tickWorld(world, 35);
    assert.notDeepEqual({ x: rabbit.x, y: rabbit.y }, start, "a rabbit should explore its environment");
    assert.equal(game.paintTile(world, 11, 8, "water"), true);
    assert.equal(game.canOccupy(world, "rabbit", 11.5, 8.5), false);
    assert.equal(game.canOccupy(world, "fish", 11.5, 8.5), true);
    assert.equal(game.moveEntityTo(world, rabbit, 11.5, 8.5), false);
});

test("starter creatures are centred on cells and trees block ground movement", () => {
    const game = loadGame();
    const world = game.createWorld(42);
    assert.ok(world.entities.every(entity =>
        Math.abs(entity.x % 1 - 0.5) < 0.001 && Math.abs(entity.y % 1 - 0.5) < 0.001
    ), "all starter entities should be positioned at cell centres");
    const tree = world.entities.find(entity => entity.type === "tree");
    const rabbit = game.placeEntity(world, "rabbit", 1.5, 1.5);
    assert.ok(tree && rabbit);
    assert.equal(game.canOccupy(world, "rabbit", tree.x, tree.y), false);
    assert.equal(game.moveEntityTo(world, rabbit, tree.x, tree.y), false);
    assert.equal(game.canOccupy(world, "bird", tree.x, tree.y), true, "birds can pass over trees");
});

test("thirsty land creatures seek nearby water and drink", () => {
    const game = loadGame();
    const tiles = Array(20 * 14).fill(game.TILE.GRASS);
    tiles[6 * 20 + 6] = game.TILE.WATER;
    const world = game.normalizeWorld({
        width: 20,
        height: 14,
        tiles,
        entities: [{ id: 1, type: "rabbit", x: 5.5, y: 6.5, hunger: 20, thirst: 49 }],
        nextId: 2,
        randomSeed: 9
    });
    const rabbit = world.entities.find(entity => entity.id === 1);
    game.tickWorld(world, 1);
    assert.equal(rabbit.mood, "drinking");
    assert.ok(rabbit.thirst < 5, "drinking should reduce thirst");
});

test("fire is a bounded world event and rain can extinguish it", () => {
    const game = loadGame();
    const world = game.createWorld(6);
    const fire = game.fireAt(world, 2, 2);
    assert.equal(fire.type, "fire");
    assert.equal(game.fireAt(world, 2, 2), null);
    world.weather = "rain";
    game.tickWorld(world, 8);
    assert.ok(!world.entities.some(entity => entity.id === fire.id));
});

test("world snapshots are serializable and malformed client input is normalized", () => {
    const game = loadGame();
    const world = game.createWorld(777);
    const snapshot = game.snapshot(world);
    assert.equal(snapshot.version, 2);
    assert.equal(snapshot.tiles.length, world.width * world.height);
    assert.ok(snapshot.entities.length <= game.MAX_ENTITIES);
    const restored = game.normalizeWorld(JSON.parse(JSON.stringify(snapshot)));
    assert.equal(restored.width, world.width);
    assert.equal(restored.height, world.height);
    assert.equal(restored.entities.length, snapshot.entities.length);
    const hostile = game.normalizeWorld({
        width: 20,
        height: 14,
        tiles: Array(280).fill(0),
        entities: [
            { id: 1, type: "admin", x: 4, y: 4 },
            { id: 2, type: "rabbit", x: 2000, y: -2 },
            { id: 3, type: "rabbit", x: 5, y: 5 },
            { id: 3, type: "wolf", x: 7, y: 7 }
        ]
    });
    assert.equal(hostile.entities.length, 1);
    assert.equal(hostile.entities[0].type, "rabbit");
});

test("the new interface exposes both the world editor and first-person creature mode", () => {
    assert.match(html, /id="wonderWorldSection"/);
    assert.match(html, /id="wwWorldCanvas"/);
    assert.match(html, /id="wwFirstPersonCanvas"/);
    assert.match(html, /id="wwCreatureSelect"/);
    assert.match(html, /data-ww-tool="human"/);
    assert.match(html, /data-ww-tool="rabbit"/);
    assert.match(html, /data-ww-tool="water"/);
    assert.match(html, /Enter first person/);
    assert.match(html, /Create a living world/);
    assert.doesNotMatch(html, /Combine what you find|Your ingredients|My Experiments/);
    const ids = [...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]);
    assert.equal(ids.length, new Set(ids).size, "the page must not contain duplicate element IDs");
    assert.ok(html.indexOf("wonderworld-game.js") < html.indexOf("wonderworld-ui.js"));
    assert.ok(html.indexOf("wonderworld-ui.js") < html.indexOf("routing.js"));
    assert.match(routeSource, /"\/wonderworld"\s*:\s*"openWonderWorld"/);
    assert.match(routeSource, /name !== "openWonderWorld"[\s\S]{0,160}hideWonderWorldSection/);
});

test("the WonderWorld UI no longer contains item-combination gameplay", () => {
    assert.doesNotMatch(uiSource, /combineSelected|wwCombineButton|wwInventoryGrid/);
    assert.match(uiSource, /first-person/);
    assert.match(uiSource, /requestPointerLock/);
    assert.match(uiSource, /WASD|arrowup/);
    assert.match(uiSource, /worldState/);
});

test("world saves keep the existing authenticated-owner RLS model and legacy progress fields", () => {
    assert.match(migration, /enable row level security/i);
    assert.match(migration, /for select\s+to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)/i);
    assert.match(migration, /for insert\s+to authenticated\s+with check \(\(select auth\.uid\(\)\) = user_id\)/i);
    assert.match(migration, /for update\s+to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)\s+with check \(\(select auth\.uid\(\)\) = user_id\)/i);
    assert.match(uiSource, /worth_it_wonderworld_progress/);
    assert.match(uiSource, /progress\.worldState/);
    assert.match(uiSource, /discoveredItems/);
    assert.match(uiSource, /discoveredRecipes/);
    assert.match(uiSource, /savedExperiments/);
    assert.doesNotMatch(uiSource, /localStorage/);
    assert.match(uiSource, /sessionStorage/);
});