/* WonderWorld living-world simulation core.
   Deterministic, bounded and independent from the rendering layer. */
(function (root) {
    "use strict";

    const WIDTH = 40;
    const HEIGHT = 26;
    const MAX_ENTITIES = 96;
    const TILE = Object.freeze({ GRASS: 0, SOIL: 1, SAND: 2, WATER: 3, STONE: 4 });
    const TILE_NAMES = Object.freeze(["grass", "soil", "sand", "water", "stone"]);
    const ENTITY_TYPES = Object.freeze({
        tree: { label: "Tree", icon: "🌳", group: "plant" },
        bush: { label: "Berry bush", icon: "🫐", group: "plant" },
        flower: { label: "Wildflower", icon: "🌼", group: "plant" },
        rabbit: { label: "Rabbit", icon: "🐇", group: "animal", diet: "plant" },
        deer: { label: "Deer", icon: "🦌", group: "animal", diet: "plant" },
        wolf: { label: "Wolf", icon: "🐺", group: "animal", diet: "meat" },
        bird: { label: "Bird", icon: "🐦", group: "animal", flying: true },
        fish: { label: "Fish", icon: "🐟", group: "animal", aquatic: true },
        human: { label: "Person", icon: "🧑", group: "person" },
        hut: { label: "Hut", icon: "🛖", group: "structure" },
        fire: { label: "Fire", icon: "🔥", group: "event" }
    });
    const LAND_CREATURES = new Set(["rabbit", "deer", "wolf", "human"]);
    const HERBIVORES = new Set(["rabbit", "deer", "bird"]);
    const PREY = new Set(["rabbit", "deer"]);
    const PLANTS = new Set(["tree", "bush", "flower"]);

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function finite(value, fallback) {
        const number = Number(value);
        return Number.isFinite(number) ? number : fallback;
    }

    function indexOf(world, x, y) {
        return y * world.width + x;
    }

    function inBounds(world, x, y) {
        return Number.isInteger(x) && Number.isInteger(y) &&
            x >= 0 && y >= 0 && x < world.width && y < world.height;
    }

    function tileAt(world, x, y) {
        const tx = Math.floor(x);
        const ty = Math.floor(y);
        if (!inBounds(world, tx, ty)) return TILE.STONE;
        return world.tiles[indexOf(world, tx, ty)];
    }

    function random(world) {
        let value = (world.randomSeed >>> 0) || 1;
        value ^= value << 13;
        value ^= value >>> 17;
        value ^= value << 5;
        world.randomSeed = value >>> 0;
        return world.randomSeed / 4294967296;
    }

    function addEntity(world, type, x, y, options) {
        if (!ENTITY_TYPES[type] || world.entities.length >= MAX_ENTITIES) return null;
        const px = finite(x, -1);
        const py = finite(y, -1);
        if (px < 0 || py < 0 || px >= world.width || py >= world.height) return null;
        if (!canOccupy(world, type, px, py)) return null;
        const opts = options && typeof options === "object" ? options : {};
        const entity = {
            id: world.nextId++,
            type,
            x: px,
            y: py,
            dir: finite(opts.dir, random(world) * Math.PI * 2),
            age: clamp(finite(opts.age, 0), 0, 100000),
            hunger: clamp(finite(opts.hunger, type === "human" ? 18 : 10), 0, 100),
            thirst: clamp(finite(opts.thirst, 8), 0, 100),
            growth: clamp(finite(opts.growth, type === "tree" ? 48 : 18), 0, 100),
            food: clamp(finite(opts.food, type === "bush" ? 55 : 0), 0, 100),
            burn: clamp(finite(opts.burn, type === "fire" ? 10 : 0), 0, 20),
            mood: "wandering"
        };
        world.entities.push(entity);
        return entity;
    }

    function createWorld(seed) {
        const world = {
            version: 2,
            width: WIDTH,
            height: HEIGHT,
            tiles: Array(WIDTH * HEIGHT).fill(TILE.GRASS),
            entities: [],
            nextId: 1,
            tick: 0,
            weather: "clear",
            randomSeed: (finite(seed, 0x51f15e) >>> 0) || 1
        };

        // A winding river and sandy banks give the starter world a recognisable shape.
        for (let y = 0; y < HEIGHT; y += 1) {
            const riverX = Math.round(27 + Math.sin(y * 0.29) * 2.7);
            for (let offset = -1; offset <= 1; offset += 1) {
                const x = riverX + offset;
                if (!inBounds(world, x, y)) continue;
                world.tiles[indexOf(world, x, y)] = offset === 0 ? TILE.WATER : TILE.SAND;
            }
        }

        // A small stony ridge and a soft earth trail make the map feel hand-shaped.
        for (let y = 3; y < 8; y += 1) {
            for (let x = 5; x < 12; x += 1) {
                if ((x + y) % 3 !== 0) world.tiles[indexOf(world, x, y)] = TILE.STONE;
            }
        }
        for (let x = 11; x < 24; x += 1) {
            const y = 17 + Math.round(Math.sin(x * 0.35) * 1.5);
            world.tiles[indexOf(world, x, y)] = TILE.SOIL;
        }

        [
            ["tree", 4, 15], ["tree", 6, 13], ["tree", 8, 16], ["tree", 10, 12],
            ["tree", 14, 5], ["tree", 17, 7], ["tree", 20, 4], ["tree", 22, 9],
            ["tree", 32, 5], ["tree", 35, 8], ["tree", 34, 17],
            ["bush", 5, 18], ["bush", 8, 19], ["bush", 12, 15], ["bush", 17, 11],
            ["bush", 21, 19], ["bush", 31, 12], ["bush", 35, 21],
            ["flower", 3, 8], ["flower", 9, 21], ["flower", 15, 13], ["flower", 23, 15],
            ["flower", 33, 3], ["flower", 36, 19],
            ["rabbit", 11, 18], ["rabbit", 16, 16], ["deer", 19, 12],
            ["wolf", 7, 5], ["bird", 18, 4], ["bird", 30, 8],
            ["fish", 27, 10], ["fish", 27, 15],
            ["human", 18, 20], ["human", 20, 20]
        ].forEach(([type, x, y]) => addEntity(world, type, x + 0.5, y + 0.5));

        return world;
    }

    function normalizeWorld(input) {
        if (!input || typeof input !== "object" || Array.isArray(input)) return createWorld();
        const width = clamp(Math.round(finite(input.width, WIDTH)), 20, 64);
        const height = clamp(Math.round(finite(input.height, HEIGHT)), 14, 40);
        const expected = width * height;
        const tiles = Array.isArray(input.tiles) && input.tiles.length === expected
            ? input.tiles.map(value => clamp(Math.round(finite(value, TILE.GRASS)), TILE.GRASS, TILE.STONE))
            : Array(expected).fill(TILE.GRASS);
        const world = {
            version: 2,
            width,
            height,
            tiles,
            entities: [],
            nextId: clamp(Math.round(finite(input.nextId, 1)), 1, 1000000000),
            tick: clamp(Math.round(finite(input.tick, 0)), 0, 1000000000),
            weather: ["clear", "rain", "wind"].includes(input.weather) ? input.weather : "clear",
            randomSeed: (finite(input.randomSeed, 0x51f15e) >>> 0) || 1
        };
        const seen = new Set();
        const source = Array.isArray(input.entities) ? input.entities.slice(0, MAX_ENTITIES) : [];
        source.forEach(candidate => {
            if (!candidate || typeof candidate !== "object" || !ENTITY_TYPES[candidate.type]) return;
            const id = clamp(Math.round(finite(candidate.id, 0)), 1, 1000000000);
            if (!id || seen.has(id)) return;
            const x = finite(candidate.x, -1);
            const y = finite(candidate.y, -1);
            if (x < 0 || y < 0 || x >= width || y >= height) return;
            const type = candidate.type;
            const tile = tileAt(world, x, y);
            if (!canOccupy(world, type, x, y)) return;
            seen.add(id);
            world.entities.push({
                id,
                type,
                x,
                y,
                dir: finite(candidate.dir, 0),
                age: clamp(finite(candidate.age, 0), 0, 100000),
                hunger: clamp(finite(candidate.hunger, 10), 0, 100),
                thirst: clamp(finite(candidate.thirst, 8), 0, 100),
                growth: clamp(finite(candidate.growth, 20), 0, 100),
                food: clamp(finite(candidate.food, type === "bush" ? 45 : 0), 0, 100),
                burn: clamp(finite(candidate.burn, type === "fire" ? 10 : 0), 0, 20),
                mood: typeof candidate.mood === "string" ? candidate.mood.slice(0, 24) : "wandering"
            });
        });
        if (!world.entities.some(entity => entity.type === "rabbit" || entity.type === "deer")) {
            addEntity(world, "rabbit", Math.min(12.5, width - 1.5), Math.min(17.5, height - 1.5));
        }
        world.nextId = Math.max(world.nextId, ...world.entities.map(entity => entity.id + 1), 1);
        return world;
    }

    function canOccupy(world, type, x, y, ignoreEntityId) {
        if (x < 0.25 || y < 0.25 || x >= world.width - 0.25 || y >= world.height - 0.25) return false;
        const tile = tileAt(world, x, y);
        if (ENTITY_TYPES[type] && ENTITY_TYPES[type].aquatic) return tile === TILE.WATER;
        if (ENTITY_TYPES[type] && ENTITY_TYPES[type].flying) return tile !== TILE.STONE;
        if (tile === TILE.WATER || tile === TILE.STONE) return false;
        const cellX = Math.floor(x);
        const cellY = Math.floor(y);
        const blockedByTreeOrHut = world.entities.some(entity =>
            entity.id !== ignoreEntityId &&
            (entity.type === "tree" || entity.type === "hut") &&
            Math.floor(entity.x) === cellX &&
            Math.floor(entity.y) === cellY
        );
        return !blockedByTreeOrHut;
    }

    function moveEntityTo(world, entity, x, y) {
        if (!entity || !world.entities.includes(entity)) return false;
        if (canOccupy(world, entity.type, x, y, entity.id)) {
            entity.x = x;
            entity.y = y;
            return true;
        }
        return false;
    }

    function paintTile(world, x, y, tileName) {
        if (!inBounds(world, x, y) || !TILE_NAMES.includes(tileName)) return false;
        const value = TILE_NAMES.indexOf(tileName);
        world.tiles[indexOf(world, x, y)] = value;
        if (value === TILE.WATER || value === TILE.STONE) {
            world.entities = world.entities.filter(entity => {
                if (Math.floor(entity.x) !== x || Math.floor(entity.y) !== y) return true;
                if (value === TILE.WATER) {
                    return entity.type === "fish" || entity.type === "bird";
                }
                return entity.type === "bird";
            });
        }
        return true;
    }

    function placeEntity(world, type, x, y) {
        return addEntity(world, type, x, y);
    }

    function removeEntityAt(world, x, y) {
        let nearest = null;
        let best = 0.7;
        world.entities.forEach(entity => {
            const distance = Math.hypot(entity.x - (x + 0.5), entity.y - (y + 0.5));
            if (distance < best) {
                nearest = entity;
                best = distance;
            }
        });
        if (!nearest) return null;
        world.entities = world.entities.filter(entity => entity.id !== nearest.id);
        return nearest;
    }

    function nearestEntity(world, x, y, predicate, maxDistance) {
        let nearest = null;
        let best = Number.isFinite(maxDistance) ? maxDistance : Infinity;
        world.entities.forEach(entity => {
            if (!predicate(entity)) return;
            const distance = Math.hypot(entity.x - x, entity.y - y);
            if (distance < best) {
                nearest = entity;
                best = distance;
            }
        });
        return nearest ? { entity: nearest, distance: best } : null;
    }

    function nearestWater(world, x, y, maxDistance) {
        const limit = Number.isFinite(maxDistance) ? maxDistance : 5;
        const radius = Math.ceil(limit);
        let nearest = null;
        let best = limit;
        const centerX = Math.floor(x);
        const centerY = Math.floor(y);
        for (let ty = Math.max(0, centerY - radius); ty <= Math.min(world.height - 1, centerY + radius); ty += 1) {
            for (let tx = Math.max(0, centerX - radius); tx <= Math.min(world.width - 1, centerX + radius); tx += 1) {
                if (tileAt(world, tx, ty) !== TILE.WATER) continue;
                const targetX = tx + 0.5;
                const targetY = ty + 0.5;
                const distance = Math.hypot(targetX - x, targetY - y);
                if (distance < best) {
                    best = distance;
                    nearest = { x: targetX, y: targetY, distance };
                }
            }
        }
        return nearest;
    }

    function blocked(world, type, x, y) {
        return !canOccupy(world, type, x, y);
    }

    function moveToward(world, entity, targetX, targetY, amount) {
        const angle = Math.atan2(targetY - entity.y, targetX - entity.x);
        const nextX = entity.x + Math.cos(angle) * amount;
        const nextY = entity.y + Math.sin(angle) * amount;
        if (!blocked(world, entity.type, nextX, entity.y)) entity.x = nextX;
        else entity.dir += (random(world) - 0.5) * 1.8;
        if (!blocked(world, entity.type, entity.x, nextY)) entity.y = nextY;
        else entity.dir += (random(world) - 0.5) * 1.8;
        entity.dir = angle;
    }

    function wander(world, entity, amount) {
        entity.dir += (random(world) - 0.5) * 0.62;
        const nextX = entity.x + Math.cos(entity.dir) * amount;
        const nextY = entity.y + Math.sin(entity.dir) * amount;
        if (!blocked(world, entity.type, nextX, nextY)) {
            entity.x = nextX;
            entity.y = nextY;
        } else {
            entity.dir += Math.PI * (0.4 + random(world) * 0.3);
        }
        entity.mood = "wandering";
    }

    function tickWorld(world, steps) {
        const count = clamp(Math.round(finite(steps, 1)), 1, 8);
        for (let step = 0; step < count; step += 1) tickOnce(world);
        return world;
    }

    function tickOnce(world) {
        world.tick += 1;
        const rain = world.weather === "rain";
        const wind = world.weather === "wind";

        world.entities.forEach(entity => {
            if (PLANTS.has(entity.type)) {
                entity.age += 1;
                entity.growth = clamp(entity.growth + (rain ? 0.75 : 0.17) * (entity.type === "tree" ? 0.65 : 1), 0, 100);
                if (entity.type === "bush") entity.food = clamp(entity.food + (rain ? 1.25 : 0.35), 0, 100);
            }
        });

        // Fires remain local, consume plants and can spread in dry weather.
        const fires = world.entities.filter(entity => entity.type === "fire");
        fires.forEach(fire => {
            fire.burn -= rain ? 1.8 : 0.75;
            const nearbyPlant = nearestEntity(world, fire.x, fire.y, entity =>
                PLANTS.has(entity.type) && Math.hypot(entity.x - fire.x, entity.y - fire.y) < 1.45, 1.45);
            if (nearbyPlant && !rain && random(world) < (wind ? 0.55 : 0.28)) {
                const plant = nearbyPlant.entity;
                world.entities = world.entities.filter(entity => entity.id !== plant.id);
                if (world.entities.length < MAX_ENTITIES) addEntity(world, "fire", plant.x, plant.y, { burn: 5 + random(world) * 5 });
            }
            if (fire.burn <= 0) {
                world.tiles[indexOf(world, Math.floor(fire.x), Math.floor(fire.y))] = TILE.SOIL;
                world.entities = world.entities.filter(entity => entity.id !== fire.id);
            }
        });

        const alive = world.entities.slice();
        alive.forEach(entity => {
            if (!world.entities.includes(entity) || PLANTS.has(entity.type) || entity.type === "hut" || entity.type === "fire") return;
            entity.age += 1;
            entity.hunger = clamp(entity.hunger + (entity.type === "bird" ? 0.22 : 0.32), 0, 100);
            if (entity.type !== "fish") entity.thirst = clamp(entity.thirst + 0.19, 0, 100);

            if (entity.type !== "fish" && entity.thirst > 48) {
                const water = nearestWater(world, entity.x, entity.y, 5);
                if (water && water.distance < 1.2) {
                    entity.thirst = Math.max(0, entity.thirst - 48);
                    entity.mood = "drinking";
                    return;
                }
                if (water) {
                    entity.mood = "seeking-water";
                    moveToward(world, entity, water.x, water.y, 0.075);
                    return;
                }
            }

            if (HERBIVORES.has(entity.type)) {
                const food = nearestEntity(world, entity.x, entity.y, plant =>
                    plant.type === "bush" && plant.food > 8, 6);
                if (food && food.distance < 0.95) {
                    food.entity.food = Math.max(0, food.entity.food - 12);
                    entity.hunger = Math.max(0, entity.hunger - 22);
                    entity.mood = "feeding";
                } else if (food) {
                    entity.mood = "foraging";
                    moveToward(world, entity, food.entity.x, food.entity.y, 0.075);
                    return;
                }
            }

            if (entity.type === "wolf") {
                const prey = nearestEntity(world, entity.x, entity.y, target =>
                    PREY.has(target.type), 7);
                if (prey && prey.distance < 0.82) {
                    world.entities = world.entities.filter(target => target.id !== prey.entity.id);
                    entity.hunger = Math.max(0, entity.hunger - 42);
                    entity.mood = "hunting";
                    return;
                }
                if (prey) {
                    entity.mood = "hunting";
                    moveToward(world, entity, prey.entity.x, prey.entity.y, 0.105);
                    return;
                }
            }

            if (entity.type === "human") {
                const neighbours = world.entities.filter(other =>
                    other.type === "human" && other.id !== entity.id &&
                    Math.hypot(other.x - entity.x, other.y - entity.y) < 6);
                const huts = world.entities.filter(other => other.type === "hut").length;
                if (neighbours.length > 0 && huts < 5 && world.tick % 18 === 0 && random(world) < 0.42) {
                    const hutX = clamp(Math.round(entity.x + (random(world) - 0.5) * 3), 1, world.width - 2);
                    const hutY = clamp(Math.round(entity.y + (random(world) - 0.5) * 3), 1, world.height - 2);
                    if (canOccupy(world, "human", hutX, hutY) &&
                        !world.entities.some(other => other.type === "hut" && Math.hypot(other.x - hutX, other.y - hutY) < 2)) {
                        addEntity(world, "hut", hutX, hutY);
                    }
                }
                const water = nearestEntity(world, entity.x, entity.y, item =>
                    item.type === "bush" && item.food > 10, 4);
                if (water && water.distance < 0.9) {
                    water.entity.food = Math.max(0, water.entity.food - 5);
                    entity.hunger = Math.max(0, entity.hunger - 8);
                    entity.mood = "gathering";
                    return;
                }
            }

            if (entity.type === "fish") {
                const angle = entity.dir + (random(world) - 0.5) * 0.55;
                const nx = entity.x + Math.cos(angle) * 0.055;
                const ny = entity.y + Math.sin(angle) * 0.055;
                if (tileAt(world, nx, ny) === TILE.WATER) {
                    entity.x = nx;
                    entity.y = ny;
                    entity.dir = angle;
                } else entity.dir += Math.PI * 0.55;
                return;
            }

            const speed = entity.type === "bird" ? 0.07 : entity.type === "wolf" ? 0.07 : entity.type === "human" ? 0.045 : 0.055;
            wander(world, entity, speed * (wind && entity.type === "bird" ? 1.4 : 1));
        });

        if (world.tick % 28 === 0 && world.entities.length < MAX_ENTITIES - 1) {
            const species = ["rabbit", "deer", "bird"];
            for (const type of species) {
                const pair = nearestEntity(world, 0, 0, entity => entity.type === type && entity.hunger < 48, Infinity);
                if (!pair) continue;
                const second = nearestEntity(world, pair.entity.x, pair.entity.y, entity =>
                    entity.type === type && entity.id !== pair.entity.id && entity.hunger < 48, 1.6);
                if (second && random(world) < 0.16 && world.entities.length < MAX_ENTITIES) {
                    const x = clamp(pair.entity.x + (random(world) - 0.5), 1, world.width - 2);
                    const y = clamp(pair.entity.y + (random(world) - 0.5), 1, world.height - 2);
                    addEntity(world, type, x, y);
                }
            }
        }

        world.entities = world.entities.filter(entity =>
            !LAND_CREATURES.has(entity.type) && entity.type !== "bird" ||
            (entity.hunger < 100 && entity.thirst < 100 && entity.age < 100000)
        );
    }

    function fireAt(world, x, y) {
        if (!inBounds(world, x, y) || world.entities.some(entity =>
            entity.type === "fire" && Math.floor(entity.x) === x && Math.floor(entity.y) === y)) return null;
        return addEntity(world, "fire", x + 0.5, y + 0.5, { burn: 8 });
    }

    function snapshot(world) {
        const safe = normalizeWorld(world);
        return {
            version: 2,
            width: safe.width,
            height: safe.height,
            tiles: safe.tiles,
            entities: safe.entities.map(entity => ({
                id: entity.id, type: entity.type,
                x: Number(entity.x.toFixed(3)), y: Number(entity.y.toFixed(3)),
                dir: Number(entity.dir.toFixed(3)), age: entity.age,
                hunger: Number(entity.hunger.toFixed(1)), thirst: Number(entity.thirst.toFixed(1)),
                growth: Number(entity.growth.toFixed(1)), food: Number(entity.food.toFixed(1)),
                burn: Number(entity.burn.toFixed(1)), mood: entity.mood
            })),
            nextId: safe.nextId,
            tick: safe.tick,
            weather: safe.weather,
            randomSeed: safe.randomSeed
        };
    }

    root.WonderWorldGame = Object.freeze({
        WIDTH,
        HEIGHT,
        MAX_ENTITIES,
        TILE,
        TILE_NAMES,
        ENTITY_TYPES,
        createWorld,
        normalizeWorld,
        snapshot,
        tileAt,
        canOccupy,
        moveEntityTo,
        paintTile,
        placeEntity,
        removeEntityAt,
        nearestEntity,
        tickWorld,
        fireAt
    });
})(window);