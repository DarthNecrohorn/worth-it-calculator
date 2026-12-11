/* WonderWorld interface — world editor, living simulation and creature first-person view. */
(function () {
    "use strict";
    const GAME = window.WonderWorldGame;
    const TABLE = "worth_it_wonderworld_progress";
    const GUEST_KEY = "worthItWonderWorldWorld:v2";
    const $ = id => document.getElementById(id);
    if (!GAME || !$("wonderWorldSection")) return;

    let world = GAME.createWorld();
    let currentUser = null;
    let loadedUserId = "__initial__";
    let activeTool = "inspect";
    let activeView = "world";
    let controlledId = null;
    let playing = true;
    let speed = 1;
    let lastFrame = 0;
    let accumulator = 0;
    let saveQueue = Promise.resolve();
    let loadSequence = 0;
    const keys = new Set();
    const FOV = Math.PI / 2.9;

    function esc(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, char => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        }[char]));
    }
    function status(message, tone) {
        const node = $("wwAccountStatus");
        if (!node) return;
        node.textContent = message;
        node.dataset.tone = tone || "info";
    }
    function living(entity) {
        return entity && ["rabbit", "deer", "wolf", "bird", "fish", "human"].includes(entity.type);
    }
    function controlledCreature() {
        return world.entities.find(entity => entity.id === controlledId && living(entity)) || null;
    }
    function ensureControlled() {
        const current = controlledCreature();
        if (current) return current;
        const next = world.entities.find(living);
        controlledId = next ? next.id : null;
        return next || null;
    }
    function guestWorld() {
        try {
            const raw = sessionStorage.getItem(GUEST_KEY);
            const parsed = raw ? JSON.parse(raw) : null;
            return parsed && parsed.worldState ? GAME.normalizeWorld(parsed.worldState) : null;
        } catch (_) {
            return null;
        }
    }
    function storedLegacyProgress(value) {
        const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
        const starting = ["water", "fire", "earth", "air"];
        const discovered = Array.isArray(source.discoveredItems) ? source.discoveredItems : starting;
        const recipes = Array.isArray(source.discoveredRecipes) ? source.discoveredRecipes : [];
        const saved = Array.isArray(source.savedExperiments) ? source.savedExperiments : [];
        return {
            version: 2,
            discoveredItems: Array.from(new Set(starting.concat(discovered.filter(item => typeof item === "string")))).slice(0, 54),
            discoveredRecipes: Array.from(new Set(recipes.filter(item => typeof item === "string"))).slice(0, 50),
            savedExperiments: saved.filter(item => item && typeof item === "object").slice(0, 60)
        };
    }
    async function loadWorldForUser(user) {
        const sequence = ++loadSequence;
        const userId = user && typeof user.id === "string" ? user.id : "";
        currentUser = user || null;
        loadedUserId = userId;
        world = GAME.createWorld();
        if (!userId) {
            world = guestWorld() || world;
            ensureControlled();
            renderAll();
            $("wwAccountAction")?.removeAttribute("hidden");
            status("Guest world · saved in this browser tab. Sign in to sync your world to your account.", "info");
            return;
        }
        $("wwAccountAction")?.setAttribute("hidden", "");
        status("Loading your saved world…", "info");
        const client = window.supabaseClient;
        if (!client || typeof client.from !== "function") {
            status("The world is ready, but account sync is unavailable. You can still play and save this session locally.", "warning");
            return;
        }
        try {
            const response = await client.from(TABLE).select("progress, updated_at").eq("user_id", userId).maybeSingle();
            if (sequence !== loadSequence || loadedUserId !== userId) return;
            if (response.error) throw response.error;
            if (response.data && response.data.progress && response.data.progress.worldState) {
                world = GAME.normalizeWorld(response.data.progress.worldState);
                status("Your world has been loaded from your Worth It account.", "success");
            } else {
                // Preserve any legacy discovery progress while creating the new world format.
                world = GAME.createWorld();
                status(response.data
                    ? "Your new living world is ready. Previous WonderWorld records remain preserved in your account."
                    : "Your living world is ready. Save it to your Worth It account whenever you like.", "success");
            }
            ensureControlled();
            renderAll();
        } catch (error) {
            if (sequence !== loadSequence || loadedUserId !== userId) return;
            console.error("WonderWorld account world could not be loaded:", error);
            status("We couldn't load the saved world. Your account data has not been changed; you can continue with a fresh world.", "error");
        }
    }
    function syncAuthUser(user) {
        const nextId = user && typeof user.id === "string" ? user.id : "";
        if (nextId === loadedUserId) {
            currentUser = user || null;
            return;
        }
        void loadWorldForUser(user || null);
    }
    async function saveWorld() {
        const snapshot = GAME.snapshot(world);
        if (!currentUser || !currentUser.id) {
            try {
                sessionStorage.setItem(GUEST_KEY, JSON.stringify({ version: 2, worldState: snapshot }));
                status("World saved in this browser tab. Sign in to keep it with your Worth It account.", "success");
            } catch (error) {
                console.error("WonderWorld guest save failed:", error);
                status("This browser could not save the world. Try reducing the number of placed creatures.", "error");
            }
            return;
        }
        const userId = currentUser.id;
        const write = async () => {
            if (loadedUserId !== userId) return;
            const client = window.supabaseClient;
            if (!client || typeof client.from !== "function") throw new Error("Supabase client is not available.");
            const prior = await client.from(TABLE).select("progress").eq("user_id", userId).maybeSingle();
            if (prior.error) throw prior.error;
            const payload = storedLegacyProgress(prior.data && prior.data.progress);
            payload.worldState = snapshot;
            if (new Blob([JSON.stringify(payload)]).size > 60000) {
                throw new Error("The world save is too large. Remove a few placed creatures and try again.");
            }
            const response = await client.from(TABLE).upsert({
                user_id: userId,
                progress: payload,
                updated_at: new Date().toISOString()
            }, { onConflict: "user_id" });
            if (response.error) throw response.error;
            if (loadedUserId === userId) status("World saved securely to your Worth It account.", "success");
        };
        saveQueue = saveQueue.then(write, write).catch(error => {
            console.error("WonderWorld account world could not be saved:", error);
            if (loadedUserId === userId) {
                status(error && /too large/i.test(error.message)
                    ? error.message
                    : "The world is still open, but account sync failed. Please try saving again.", "error");
            }
        });
        await saveQueue;
    }

    function canvasSize(canvas) {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        const width = Math.max(1, Math.round(rect.width * ratio));
        const height = Math.max(1, Math.round(rect.height * ratio));
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }
        const context = canvas.getContext("2d");
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        return { context, width: rect.width, height: rect.height };
    }
    function terrainColour(tile) {
        return ["#315f49", "#705b42", "#c2a36b", "#277c9d", "#69717a"][tile] || "#315f49";
    }
    function drawWorld() {
        const canvas = $("wwWorldCanvas");
        const size = canvas && canvasSize(canvas);
        if (!size) return;
        const ctx = size.context, width = size.width, height = size.height;
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = "#142a27";
        ctx.fillRect(0, 0, width, height);
        const cell = Math.min(width / world.width, height / world.height);
        const originX = (width - cell * world.width) / 2;
        const originY = (height - cell * world.height) / 2;
        const time = world.tick;
        for (let y = 0; y < world.height; y += 1) {
            for (let x = 0; x < world.width; x += 1) {
                const tile = GAME.tileAt(world, x, y);
                const left = originX + x * cell, top = originY + y * cell;
                ctx.fillStyle = terrainColour(tile);
                ctx.fillRect(left, top, cell + 0.3, cell + 0.3);
                if (tile === GAME.TILE.WATER) {
                    ctx.strokeStyle = "rgba(210,245,255,.18)";
                    ctx.lineWidth = 1;
                    const wave = ((x * 7 + y * 11 + Math.floor(time / 3)) % 9) / 9;
                    ctx.beginPath();
                    ctx.moveTo(left + cell * 0.16, top + cell * (0.32 + wave * 0.25));
                    ctx.quadraticCurveTo(left + cell * 0.5, top + cell * (0.12 + wave * 0.25), left + cell * 0.84, top + cell * (0.32 + wave * 0.25));
                    ctx.stroke();
                } else if (tile === GAME.TILE.GRASS && (x * 17 + y * 13) % 5 === 0) {
                    ctx.fillStyle = "rgba(210,241,197,.18)";
                    ctx.fillRect(left + cell * 0.23, top + cell * 0.25, Math.max(1, cell * 0.08), Math.max(1, cell * 0.08));
                } else if (tile === GAME.TILE.STONE) {
                    ctx.fillStyle = "rgba(255,255,255,.12)";
                    ctx.fillRect(left + cell * .18, top + cell * .22, cell * .56, cell * .18);
                }
            }
        }
        ctx.strokeStyle = "rgba(235,255,246,.12)";
        ctx.lineWidth = 0.6;
        for (let x = 0; x <= world.width; x += 1) {
            ctx.beginPath(); ctx.moveTo(originX + x * cell, originY); ctx.lineTo(originX + x * cell, originY + world.height * cell); ctx.stroke();
        }
        for (let y = 0; y <= world.height; y += 1) {
            ctx.beginPath(); ctx.moveTo(originX, originY + y * cell); ctx.lineTo(originX + world.width * cell, originY + y * cell); ctx.stroke();
        }
        world.entities.slice().sort((a, b) => a.y - b.y).forEach(entity => {
            const x = originX + entity.x * cell;
            const y = originY + entity.y * cell;
            const selected = entity.id === controlledId;
            const plant = ["tree", "bush", "flower"].includes(entity.type);
            const sizePx = cell * (entity.type === "tree" ? 0.92 : plant ? 0.72 : 0.72) * (plant ? 0.62 + entity.growth / 260 : 1);
            if (selected) {
                ctx.beginPath();
                ctx.strokeStyle = "#ffe28b";
                ctx.lineWidth = 2.2;
                ctx.arc(x, y, cell * .48, 0, Math.PI * 2);
                ctx.stroke();
                ctx.fillStyle = "rgba(255,226,139,.2)";
                ctx.fill();
            }
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.font = Math.max(12, sizePx) + "px Apple Color Emoji, Segoe UI Emoji, sans-serif";
            ctx.fillText(GAME.ENTITY_TYPES[entity.type].icon, x, y);
            if (entity.type === "tree" || entity.type === "bush") {
                ctx.fillStyle = "rgba(15,32,27,.55)";
                ctx.fillRect(x - 2, y + cell * .2, 4, Math.max(2, cell * .16));
            }
        });
        const creature = controlledCreature();
        if (creature) {
            ctx.fillStyle = "rgba(6,13,20,.78)";
            ctx.fillRect(10, 10, Math.min(260, width - 20), 27);
            ctx.fillStyle = "#f5f5ee";
            ctx.font = "12px system-ui, sans-serif";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText("Playing as " + GAME.ENTITY_TYPES[creature.type].label + " · select a creature to inhabit it", 19, 23);
        }
        ctx.save();
        ctx.fillStyle = "rgba(4,10,14,.68)";
        ctx.fillRect(originX, originY + world.height * cell + 4, 155, 19);
        ctx.fillStyle = "#f1f4ee";
        ctx.font = "11px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText("Click the map to place or inspect", originX + 7, originY + world.height * cell + 14);
        ctx.restore();
        window.__wonderWorldCanvasBounds = { originX, originY, cell, width, height };
    }
    function buildFirstPersonBlockers(player) {
        const blockers = new Array(world.width * world.height).fill(null);
        world.entities.forEach(entity => {
            if (entity.type === "tree" || entity.type === "hut") {
                const x = Math.floor(entity.x), y = Math.floor(entity.y);
                if (x >= 0 && y >= 0 && x < world.width && y < world.height) {
                    blockers[y * world.width + x] = entity;
                }
            }
        });
        return blockers;
    }
    function rayHit(player, angle, maxDistance, blockers) {
        const dx = Math.cos(angle), dy = Math.sin(angle);
        const step = 0.075;
        for (let distance = 0.08; distance < maxDistance; distance += step) {
            const x = player.x + dx * distance, y = player.y + dy * distance;
            const tile = GAME.tileAt(world, x, y);
            const tx = Math.floor(x), ty = Math.floor(y);
            const object = tx >= 0 && ty >= 0 && tx < world.width && ty < world.height
                ? blockers[ty * world.width + tx]
                : null;
            const blockingTile = tile === GAME.TILE.STONE ||
                (tile === GAME.TILE.WATER && player.type !== "fish") ||
                (tile !== GAME.TILE.WATER && player.type === "fish");
            if (blockingTile || object) return { distance, tile, object };
        }
        return { distance: maxDistance, tile: GAME.TILE.GRASS, object: null };
    }
    function angleDelta(angle) {
        while (angle > Math.PI) angle -= Math.PI * 2;
        while (angle < -Math.PI) angle += Math.PI * 2;
        return angle;
    }
    function drawFirstPerson() {
        const canvas = $("wwFirstPersonCanvas");
        const size = canvas && canvasSize(canvas);
        const player = ensureControlled();
        if (!size || !player) return;
        const ctx = size.context, width = size.width, height = size.height;
        const horizon = height * 0.43;
        const sky = ctx.createLinearGradient(0, 0, 0, horizon);
        sky.addColorStop(0, world.weather === "rain" ? "#263d55" : "#3b6980");
        sky.addColorStop(1, world.weather === "wind" ? "#c0b59c" : "#a8c8bd");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, horizon);
        const ground = ctx.createLinearGradient(0, horizon, 0, height);
        ground.addColorStop(0, "#536b52");
        ground.addColorStop(1, "#152b27");
        ctx.fillStyle = ground;
        ctx.fillRect(0, horizon, width, height - horizon);

        const columns = Math.min(180, Math.max(80, Math.round(width / 4)));
        const strip = width / columns;
        const projection = width / (2 * Math.tan(FOV / 2));
        const blockers = buildFirstPersonBlockers(player);
        for (let column = 0; column < columns; column += 1) {
            const angle = player.dir + (column / columns - 0.5) * FOV;
            const hit = rayHit(player, angle, 15, blockers);
            const corrected = Math.max(0.12, hit.distance * Math.cos(angle - player.dir));
            const wallHeight = Math.min(height * 1.5, height * 0.82 / corrected);
            const top = horizon - wallHeight * 0.5;
            let shade = Math.max(0.34, 1 - corrected / 18);
            let wallColour = hit.object
                ? (hit.object.type === "tree" ? "#416c45" : "#9a7555")
                : hit.tile === GAME.TILE.WATER ? "#2b7799" : "#6a737d";
            const band = Math.floor(hit.distance * 2) % 2 === 0 ? 1 : 0.91;
            ctx.fillStyle = wallColour;
            ctx.globalAlpha = shade * band;
            ctx.fillRect(column * strip, top, strip + 1, wallHeight);
            if (hit.object && hit.object.type === "tree") {
                ctx.fillStyle = "#234b35";
                ctx.fillRect(column * strip, top, strip + 1, wallHeight * .36);
            } else if (hit.tile === GAME.TILE.WATER) {
                ctx.fillStyle = "rgba(197,239,248,.23)";
                ctx.fillRect(column * strip, top + wallHeight * .35, strip + 1, wallHeight * .08);
            }
            ctx.globalAlpha = 1;
            ctx.fillStyle = "rgba(20,28,22,.22)";
            ctx.fillRect(column * strip, horizon, strip + 1, Math.max(0, height - horizon));
        }

        // Floor guide lines create depth without a heavy 3D dependency.
        ctx.strokeStyle = "rgba(225,240,216,.13)";
        ctx.lineWidth = 1;
        for (let line = 1; line <= 7; line += 1) {
            const y = horizon + (height - horizon) * Math.pow(line / 8, 1.65);
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
        }

        const visible = world.entities
            .filter(entity => entity.id !== player.id && !["tree", "hut"].includes(entity.type))
            .map(entity => {
                const dx = entity.x - player.x, dy = entity.y - player.y;
                const distance = Math.hypot(dx, dy);
                const angle = angleDelta(Math.atan2(dy, dx) - player.dir);
                return { entity, distance, angle };
            })
            .filter(item => item.distance > .35 && item.distance < 13 && Math.abs(item.angle) < FOV * .56)
            .sort((a, b) => b.distance - a.distance);
        visible.forEach(item => {
            const corrected = Math.max(.3, item.distance * Math.cos(item.angle));
            const x = width / 2 + Math.tan(item.angle) * projection;
            const sizePx = Math.min(height * .54, height * .6 / corrected);
            const y = horizon + height * .035 + sizePx * .12;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.font = Math.max(15, sizePx * .72) + "px Apple Color Emoji, Segoe UI Emoji, sans-serif";
            ctx.fillText(GAME.ENTITY_TYPES[item.entity.type].icon, x, y - sizePx * .18);
            if (sizePx > 32) {
                ctx.font = "11px system-ui,sans-serif";
                ctx.fillStyle = "rgba(255,255,255,.92)";
                ctx.fillText(GAME.ENTITY_TYPES[item.entity.type].label, x, y + sizePx * .25);
            }
        });

        const shade = ctx.createRadialGradient(width / 2, height * .54, height * .15, width / 2, height * .54, height * .8);
        shade.addColorStop(0, "rgba(0,0,0,0)");
        shade.addColorStop(1, "rgba(0,0,0,.38)");
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, width, height);
        ctx.strokeStyle = "rgba(255,255,255,.78)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(width / 2 - 6, height / 2); ctx.lineTo(width / 2 + 6, height / 2);
        ctx.moveTo(width / 2, height / 2 - 6); ctx.lineTo(width / 2, height / 2 + 6);
        ctx.stroke();

        const label = GAME.ENTITY_TYPES[player.type].label;
        ctx.fillStyle = "rgba(3,10,15,.75)";
        ctx.fillRect(12, 12, 190, 42);
        ctx.fillStyle = "#fff";
        ctx.font = "12px system-ui,sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText("First person · " + label, 23, 26);
        ctx.fillStyle = "rgba(255,255,255,.72)";
        ctx.font = "10px system-ui,sans-serif";
        ctx.fillText("WASD move · arrows look · click to focus", 23, 42);
    }

    function renderCreatureOptions() {
        const select = $("wwCreatureSelect");
        if (!select) return;
        const creatures = world.entities.filter(living).sort((a, b) =>
            GAME.ENTITY_TYPES[a.type].label.localeCompare(GAME.ENTITY_TYPES[b.type].label));
        select.innerHTML = creatures.map(entity =>
            '<option value="' + entity.id + '">' + esc(GAME.ENTITY_TYPES[entity.type].icon) + " " +
            esc(GAME.ENTITY_TYPES[entity.type].label) + " #" + entity.id + "</option>"
        ).join("");
        if (!creatures.length) {
            controlledId = null;
            select.innerHTML = '<option value="">No creatures yet</option>';
            return;
        }
        if (!creatures.some(entity => entity.id === controlledId)) controlledId = creatures[0].id;
        select.value = String(controlledId);
    }
    function renderStats() {
        const counts = { plants: 0, animals: 0, people: 0, structures: 0 };
        world.entities.forEach(entity => {
            if (["tree", "bush", "flower"].includes(entity.type)) counts.plants += 1;
            else if (entity.type === "human") counts.people += 1;
            else if (entity.type === "hut") counts.structures += 1;
            else if (living(entity)) counts.animals += 1;
        });
        if ($("wwPlantCount")) $("wwPlantCount").textContent = String(counts.plants);
        if ($("wwAnimalCount")) $("wwAnimalCount").textContent = String(counts.animals);
        if ($("wwPeopleCount")) $("wwPeopleCount").textContent = String(counts.people);
        if ($("wwHutCount")) $("wwHutCount").textContent = String(counts.structures);
        if ($("wwTickCount")) $("wwTickCount").textContent = String(world.tick);
        if ($("wwWeatherLabel")) $("wwWeatherLabel").textContent = world.weather === "clear" ? "Clear" : world.weather === "rain" ? "Rain" : "Wind";
        if ($("wwEntityLimit")) $("wwEntityLimit").textContent = world.entities.length + " / " + GAME.MAX_ENTITIES + " living things & objects";
        if ($("wwPlayButton")) $("wwPlayButton").textContent = playing ? "Ⅱ Pause" : "▶ Play";
        document.querySelectorAll("[data-ww-speed]").forEach(button => {
            const active = Number(button.dataset.wwSpeed) === speed;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }
    function renderAll() {
        ensureControlled();
        renderCreatureOptions();
        renderStats();
        drawWorld();
        if (activeView === "first-person") drawFirstPerson();
    }
    function setTool(tool) {
        activeTool = tool;
        document.querySelectorAll("[data-ww-tool]").forEach(button => {
            const active = button.dataset.wwTool === tool;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", String(active));
        });
        const current = $("wwSelectedTool");
        if (current) current.textContent = document.querySelector('[data-ww-tool="' + tool + '"]')?.getAttribute("aria-label") || "Inspect";
    }
    function setView(view) {
        activeView = view === "first-person" ? "first-person" : "world";
        if (activeView !== "first-person") {
            if (document.pointerLockElement === $("wwFirstPersonCanvas")) document.exitPointerLock?.();
            keys.clear();
        }
        $("wwWorldCanvasWrap")?.toggleAttribute("hidden", activeView !== "world");
        $("wwFirstPersonWrap")?.toggleAttribute("hidden", activeView !== "first-person");
        $("wwViewToggle")?.setAttribute("aria-pressed", String(activeView === "first-person"));
        if ($("wwViewToggle")) $("wwViewToggle").textContent = activeView === "first-person" ? "↩ Return to world map" : "👁 Enter first person";
        $("wwWorldModeLabel").textContent = activeView === "world" ? "World editor" : "First-person view";
        if (activeView === "first-person") ensureControlled();
        renderAll();
    }
    function pointOnMap(event) {
        const canvas = $("wwWorldCanvas");
        const bounds = canvas && canvas.getBoundingClientRect();
        const layout = window.__wonderWorldCanvasBounds;
        if (!bounds || !layout) return null;
        const px = event.clientX - bounds.left;
        const py = event.clientY - bounds.top;
        const x = Math.floor((px - layout.originX) / layout.cell);
        const y = Math.floor((py - layout.originY) / layout.cell);
        return x >= 0 && y >= 0 && x < world.width && y < world.height ? { x, y } : null;
    }
    function inspectCreature(x, y) {
        const found = GAME.nearestEntity(world, x + .5, y + .5, living, .75);
        if (!found) return false;
        controlledId = found.entity.id;
        renderAll();
        status("Selected " + GAME.ENTITY_TYPES[found.entity.type].label + " #" + found.entity.id + ". Enter first person to experience the world as this creature.", "success");
        return true;
    }
    function applyTool(x, y) {
        if (activeTool === "inspect") {
            if (!inspectCreature(x, y)) status("Choose a creature or person, or select a tool to shape the world.", "info");
            return;
        }
        if (activeTool === "erase") {
            const removed = GAME.removeEntityAt(world, x, y);
            if (!removed) GAME.paintTile(world, x, y, "grass");
            if (removed && removed.id === controlledId) controlledId = null;
        } else if (["grass", "soil", "sand", "water", "stone"].includes(activeTool)) {
            GAME.paintTile(world, x, y, activeTool);
        } else if (activeTool === "fire") {
            GAME.fireAt(world, x, y);
        } else {
            const placed = GAME.placeEntity(world, activeTool, x + .5, y + .5);
            if (!placed) {
                status("That creature cannot live on this terrain, or the world has reached its object limit.", "warning");
                return;
            }
            if (living(placed)) controlledId = placed.id;
        }
        renderAll();
    }
    function movePlayer(forward, strafe, turn, elapsed) {
        const player = controlledCreature();
        if (!player) return;
        player.dir += turn * elapsed * 1.7;
        const pace = (player.type === "bird" ? 4.1 : player.type === "fish" ? 3.3 : 2.4) * elapsed;
        const dx = Math.cos(player.dir) * forward * pace + Math.cos(player.dir + Math.PI / 2) * strafe * pace;
        const dy = Math.sin(player.dir) * forward * pace + Math.sin(player.dir + Math.PI / 2) * strafe * pace;
        GAME.moveEntityTo(world, player, player.x + dx, player.y + dy);
    }
    function processKeys(delta) {
        if (activeView !== "first-person") return;
        const forward = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
        const strafe = (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0);
        const turn = (keys.has("arrowright") || keys.has("e") ? 1 : 0) - (keys.has("arrowleft") || keys.has("q") ? 1 : 0);
        if (forward || strafe || turn) movePlayer(forward, strafe, turn, Math.min(delta, .05));
    }
    function toggleRun() {
        playing = !playing;
        renderStats();
    }
    function resetWorld() {
        if (!window.confirm("Start a new WonderWorld? The current map will be replaced. Save it first if you want to keep it.")) return;
        world = GAME.createWorld(Date.now() >>> 0);
        controlledId = null;
        ensureControlled();
        accumulator = 0;
        renderAll();
        status("A new living world has been created. Shape it and watch it develop.", "success");
    }

    function bind() {
        document.querySelectorAll("[data-ww-tool]").forEach(button =>
            button.addEventListener("click", () => setTool(button.dataset.wwTool)));
        $("wwWorldCanvas")?.addEventListener("click", event => {
            const point = pointOnMap(event);
            if (point) applyTool(point.x, point.y);
        });
        $("wwWorldCanvas")?.addEventListener("contextmenu", event => {
            event.preventDefault();
            const point = pointOnMap(event);
            if (point) inspectCreature(point.x, point.y);
        });
        $("wwPlayButton")?.addEventListener("click", toggleRun);
        $("wwSaveButton")?.addEventListener("click", () => void saveWorld());
        $("wwResetButton")?.addEventListener("click", resetWorld);
        $("wwWeatherSelect")?.addEventListener("change", event => {
            world.weather = ["clear", "rain", "wind"].includes(event.target.value) ? event.target.value : "clear";
            renderAll();
        });
        $("wwViewToggle")?.addEventListener("click", () =>
            setView(activeView === "world" ? "first-person" : "world"));
        $("wwCreatureSelect")?.addEventListener("change", event => {
            controlledId = Number(event.target.value) || null;
            ensureControlled();
            renderAll();
        });
        document.querySelectorAll("[data-ww-speed]").forEach(button =>
            button.addEventListener("click", () => {
                speed = Math.max(1, Math.min(4, Number(button.dataset.wwSpeed) || 1));
                renderStats();
            }));
        document.querySelectorAll("[data-ww-move]").forEach(button => {
            button.addEventListener("click", () => {
                const action = button.dataset.wwMove;
                if (action === "left") movePlayer(0, 0, -1, .32);
                if (action === "right") movePlayer(0, 0, 1, .32);
                if (action === "forward") movePlayer(1, 0, 0, .32);
                if (action === "back") movePlayer(-1, 0, 0, .32);
                drawFirstPerson();
                drawWorld();
            });
        });
        $("wwFirstPersonCanvas")?.addEventListener("click", () => {
            const canvas = $("wwFirstPersonCanvas");
            if (canvas && canvas.requestPointerLock && document.pointerLockElement !== canvas) {
                try { canvas.requestPointerLock(); } catch (_) {}
            }
        });
        document.addEventListener("pointerlockchange", () => {
            if (document.pointerLockElement !== $("wwFirstPersonCanvas")) keys.clear();
        });
        document.addEventListener("mousemove", event => {
            if (document.pointerLockElement === $("wwFirstPersonCanvas")) {
                const player = controlledCreature();
                if (player) player.dir += event.movementX * .0026;
            }
        });
        document.addEventListener("keydown", event => {
            const key = String(event.key || "").toLowerCase();
            if (activeView !== "first-person" || !["w","a","s","d","q","e","arrowup","arrowdown","arrowleft","arrowright"].includes(key)) return;
            event.preventDefault();
            keys.add(key);
        });
        document.addEventListener("keyup", event => keys.delete(String(event.key || "").toLowerCase()));
        window.addEventListener("blur", () => keys.clear());
        $("wwAccountAction")?.addEventListener("click", () => {
            if (typeof window.openLoginModal === "function") window.openLoginModal("signin");
            else status("Open Sign in from the Worth It menu to sync your world to your account.", "info");
        });
    }

    function frame(timestamp) {
        if (!lastFrame) lastFrame = timestamp;
        const delta = Math.min(.08, Math.max(0, (timestamp - lastFrame) / 1000));
        lastFrame = timestamp;
        const sectionVisible = $("wonderWorldSection")?.style.display !== "none";
        if (document.visibilityState !== "hidden" && sectionVisible) {
            processKeys(delta);
            if (playing) {
                accumulator += delta * speed;
                let ticks = 0;
                while (accumulator >= .35 && ticks < 4) {
                    GAME.tickWorld(world, 1);
                    accumulator -= .35;
                    ticks += 1;
                }
                if (ticks) {
                    ensureControlled();
                    renderCreatureOptions();
                    renderStats();
                }
            }
            drawWorld();
            if (activeView === "first-person") drawFirstPerson();
        } else {
            accumulator = 0;
            keys.clear();
        }
        window.requestAnimationFrame(frame);
    }

    function openWonderWorld() {
        const section = $("wonderWorldSection");
        if (!section) return;
        document.documentElement.classList.remove("settings-open");
        if ($("settingsPanel")) $("settingsPanel").style.display = "none";
        if ($("settingsPage")) $("settingsPage").style.display = "none";
        if ($("homePage")) $("homePage").style.display = "none";
        document.querySelectorAll("#app > section").forEach(node => {
            if (node !== section) node.style.display = "none";
        });
        document.querySelectorAll("#app .app").forEach(node => {
            node.classList.remove("active");
            node.style.display = "none";
        });
        $("ugcDetailSection")?.setAttribute("hidden", "");
        if (typeof window.hideWorthItProfileSection === "function") window.hideWorthItProfileSection();
        if (typeof window.hideWaterLevelsSection === "function") window.hideWaterLevelsSection();
        if (typeof window.hideShipTrackingSection === "function") window.hideShipTrackingSection();
        if (typeof window.closeMoreMenu === "function") window.closeMoreMenu();
        section.style.display = "block";
        window.scrollTo({ top: 0, behavior: "instant" });
        if (loadedUserId === "__initial__" && window.worthItCurrentAuthUser) {
            void loadWorldForUser(window.worthItCurrentAuthUser);
        }
        renderAll();
    }
    function hideWonderWorldSection() {
        const section = $("wonderWorldSection");
        if (section) section.style.display = "none";
        if (document.pointerLockElement === $("wwFirstPersonCanvas")) document.exitPointerLock?.();
        keys.clear();
    }

    window.openWonderWorld = openWonderWorld;
    window.openWonderWorldFromMenu = function () {
        if (typeof window.closeMoreMenu === "function") window.closeMoreMenu();
        openWonderWorld();
    };
    window.hideWonderWorldSection = hideWonderWorldSection;

    bind();
    ensureControlled();
    setTool("inspect");
    renderAll();
    Promise.resolve(window.worthItAuthReady).catch(() => null).then(() =>
        loadWorldForUser(window.worthItCurrentAuthUser || null));
    if (window.supabaseClient?.auth?.onAuthStateChange) {
        window.supabaseClient.auth.onAuthStateChange((_event, session) =>
            syncAuthUser(session?.user || null));
    }
    window.requestAnimationFrame(frame);
})();