/* WonderWorld core — deterministic, client-safe discovery catalog. */
(function (root) {
    "use strict";

    const STARTING_IDS = Object.freeze(["water", "fire", "earth", "air"]);
    const ITEMS = [
        ["water","Water","💧","Primal","The quiet beginning of every river."],
        ["fire","Fire","🔥","Primal","A spark that turns possibility into change."],
        ["earth","Earth","🌱","Primal","A steady place for worlds to grow."],
        ["air","Air","🌬️","Primal","An unseen force that carries every story."],
        ["steam","Steam","♨️","Elements","Water meeting fire, rising into the air."],
        ["mud","Mud","🟤","Nature","Earth softened by water."],
        ["lava","Lava","🌋","Elements","Earth warmed until it flows."],
        ["smoke","Smoke","💨","Elements","Fire leaving a message in the air."],
        ["cloud","Cloud","☁️","Sky","A soft gathering of water in the sky."],
        ["dust","Dust","🌫️","Nature","Tiny pieces of earth on the move."],
        ["stone","Stone","🪨","Materials","A piece of the world made solid."],
        ["ocean","Ocean","🌊","Nature","A wide blue world with no visible edge."],
        ["sun","Sun","☀️","Sky","A little warmth for everything below."],
        ["wind","Wind","🍃","Sky","Air with somewhere to go."],
        ["energy","Energy","⚡","Elements","A spark of motion hidden inside the world."],
        ["metal","Metal","🔩","Materials","A strong material shaped by heat."],
        ["mountain","Mountain","⛰️","Nature","Stone reaching toward the clouds."],
        ["sand","Sand","🏖️","Materials","Small grains made by a world in motion."],
        ["glass","Glass","🫧","Materials","Sand transformed into something clear."],
        ["seed","Seed","🌰","Nature","A small promise held inside the earth."],
        ["plant","Plant","🪴","Nature","The first green sign of a living world."],
        ["flower","Flower","🌸","Nature","A bright answer to sunlight."],
        ["moon","Moon","🌙","Sky","A gentle light reflected across the night."],
        ["time","Time","⌛","Wonder","The quiet thread connecting every moment."],
        ["tree","Tree","🌳","Nature","A living shape that grows toward the light."],
        ["forest","Forest","🌲","Nature","Many trees becoming one place."],
        ["rain","Rain","🌧️","Sky","Clouds sharing their gathered water."],
        ["snow","Snow","❄️","Sky","Rain transformed by a colder wind."],
        ["ice","Ice","🧊","Materials","Water resting in a solid form."],
        ["lightning","Lightning","🌩️","Sky","A sudden bright path through a cloud."],
        ["rainbow","Rainbow","🌈","Sky","Sunlight finding colour in the rain."],
        ["star","Star","✨","Sky","A distant light to guide a curious mind."],
        ["comet","Comet","☄️","Sky","A traveller crossing the dark between stars."],
        ["volcano","Volcano","🌋","Nature","A mountain with a warm heart."],
        ["island","Island","🏝️","Nature","A small world surrounded by the ocean."],
        ["life","Life","🧬","Nature","A new possibility beginning to move."],
        ["fish","Fish","🐟","Nature","A living spark beneath the waves."],
        ["bird","Bird","🐦","Nature","A living spark carried by the air."],
        ["wood","Wood","🪵","Materials","A gift from a tree, ready for a new purpose."],
        ["brick","Brick","🧱","Materials","Mud shaped into a building block."],
        ["house","House","🏡","Places","A small shelter made with care."],
        ["boat","Boat","⛵","Places","A way to travel across the water."],
        ["lantern","Lantern","🏮","Tools","A little light you can carry."],
        ["compass","Compass","🧭","Tools","A guide when the path is not obvious."],
        ["paper","Paper","📜","Materials","A place where ideas can take shape."],
        ["map","Map","🗺️","Tools","A picture of places waiting to be found."],
        ["human","Human","🧑","Life","A curious mind ready to make discoveries."],
        ["story","Story","📖","Wonder","A little world made from words."],
        ["dream","Dream","💭","Wonder","A place the mind visits while it rests."],
        ["memory","Memory","🪞","Wonder","A moment kept safe for another day."],
        ["aurora","Aurora","🌌","Sky","Colourful light dancing across the dark."],
        ["garden","Garden","🌻","Places","A place where nature and care meet."],
        ["music","Music","🎵","Wonder","A pattern that can be heard and felt."],
        ["bridge","Bridge","🌉","Places","A way to bring two sides together."]
    ].map(([id,name,icon,realm,description]) => Object.freeze({id,name,icon,realm,description}));

    const RECIPE_ROWS = [
        ["water","fire","steam"], ["earth","water","mud"], ["earth","fire","lava"],
        ["air","fire","smoke"], ["air","water","cloud"], ["earth","air","dust"],
        ["earth","earth","stone"], ["water","water","ocean"], ["fire","fire","sun"],
        ["air","air","wind"], ["steam","fire","energy"], ["stone","lava","metal"],
        ["stone","stone","mountain"], ["dust","water","sand"], ["sand","fire","glass"],
        ["earth","energy","seed"], ["seed","water","plant"], ["plant","sun","flower"],
        ["ocean","sun","moon"], ["sun","moon","time"], ["plant","time","tree"],
        ["tree","tree","forest"], ["cloud","cloud","rain"], ["rain","wind","snow"],
        ["snow","water","ice"], ["cloud","sun","lightning"], ["rain","sun","rainbow"],
        ["sun","mountain","star"], ["star","ice","comet"], ["mountain","lava","volcano"],
        ["volcano","ocean","island"], ["seed","energy","life"], ["life","ocean","fish"],
        ["life","wind","bird"], ["tree","mountain","wood"], ["mud","fire","brick"],
        ["brick","wood","house"], ["wood","ocean","boat"], ["glass","energy","lantern"],
        ["metal","wind","compass"], ["wood","water","paper"], ["paper","compass","map"],
        ["earth","life","human"], ["human","paper","story"], ["moon","life","dream"],
        ["story","time","memory"], ["wind","lightning","aurora"], ["plant","house","garden"],
        ["wind","metal","music"], ["stone","wood","bridge"]
    ];

    function pairKey(first, second) {
        return [String(first || ""), String(second || "")].sort().join("+");
    }

    const RECIPES = RECIPE_ROWS.map(([first,second,result]) => Object.freeze({
        key: pairKey(first,second), first, second, result
    }));
    const ITEM_BY_ID = new Map(ITEMS.map(item => [item.id,item]));
    const RECIPE_BY_PAIR = new Map(RECIPES.map(recipe => [recipe.key,recipe]));

    function defaultProgress() {
        return { version: 1, discoveredItems: [...STARTING_IDS], discoveredRecipes: [], savedExperiments: [] };
    }

    function normalizeProgress(input) {
        const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
        const discovered = Array.isArray(source.discoveredItems) ? source.discoveredItems : STARTING_IDS;
        const discoveredItems = [...new Set([...STARTING_IDS, ...discovered.filter(id => ITEM_BY_ID.has(id))])].slice(0, ITEMS.length);
        const recipeKeys = Array.isArray(source.discoveredRecipes) ? source.discoveredRecipes : [];
        const discoveredRecipes = [...new Set(recipeKeys.filter(key => {
            const recipe = RECIPE_BY_PAIR.get(key);
            return Boolean(recipe && discoveredItems.includes(recipe.result));
        }))].slice(0, RECIPES.length);
        const savedSource = Array.isArray(source.savedExperiments) ? source.savedExperiments : [];
        const savedExperiments = [];
        for (const saved of savedSource.slice(0, 60)) {
            if (!saved || typeof saved !== "object") continue;
            const first = String(saved.first || "");
            const second = String(saved.second || "");
            const recipe = RECIPE_BY_PAIR.get(pairKey(first,second));
            if (!recipe || !discoveredItems.includes(recipe.result)) continue;
            const savedAt = typeof saved.savedAt === "string" && saved.savedAt.length <= 40 ? saved.savedAt : "";
            const id = typeof saved.id === "string" && saved.id.length <= 120 ? saved.id : pairKey(first,second);
            const title = typeof saved.title === "string" ? saved.title.slice(0,100) : "";
            if (savedExperiments.some(item => item.id === id)) continue;
            savedExperiments.push({id,first:recipe.first,second:recipe.second,result:recipe.result,savedAt,title});
        }
        return { version: 1, discoveredItems, discoveredRecipes, savedExperiments };
    }

    function combine(first, second) {
        const recipe = RECIPE_BY_PAIR.get(pairKey(first,second));
        if (!recipe) return null;
        const resultItem = ITEM_BY_ID.get(recipe.result);
        if (!ITEM_BY_ID.has(first) || !ITEM_BY_ID.has(second) || !resultItem) return null;
        return {
            key: recipe.key,
            first: recipe.first,
            second: recipe.second,
            result: recipe.result,
            firstItem: ITEM_BY_ID.get(recipe.first),
            secondItem: ITEM_BY_ID.get(recipe.second),
            resultItem
        };
    }

    function discover(progressInput, combo) {
        const progress = normalizeProgress(progressInput);
        const recipe = combo && RECIPE_BY_PAIR.get(combo.key);
        if (!recipe) return {progress,isNew:false};
        const isNew = !progress.discoveredItems.includes(recipe.result);
        if (isNew) progress.discoveredItems.push(recipe.result);
        if (!progress.discoveredRecipes.includes(recipe.key)) progress.discoveredRecipes.push(recipe.key);
        return {progress:normalizeProgress(progress),isNew};
    }

    function saveExperiment(progressInput, combo, now) {
        const progress = normalizeProgress(progressInput);
        const recipe = combo && RECIPE_BY_PAIR.get(combo.key);
        if (!recipe) return {progress,saved:false};
        const firstItem = ITEM_BY_ID.get(recipe.first);
        const secondItem = ITEM_BY_ID.get(recipe.second);
        const resultItem = ITEM_BY_ID.get(recipe.result);
        const existing = progress.savedExperiments.find(item => item.first === recipe.first && item.second === recipe.second);
        if (existing) return {progress,saved:false};
        if (progress.savedExperiments.length >= 60) progress.savedExperiments.shift();
        const savedAt = typeof now === "string" ? now : new Date().toISOString();
        progress.savedExperiments.push({
            id: recipe.key + ":" + savedAt,
            first: recipe.first,
            second: recipe.second,
            result: recipe.result,
            savedAt,
            title: firstItem.name + " + " + secondItem.name + " → " + resultItem.name
        });
        return {progress:normalizeProgress(progress),saved:true};
    }

    root.WonderWorldGame = Object.freeze({
        STARTING_IDS,
        ITEMS: Object.freeze(ITEMS),
        RECIPES: Object.freeze(RECIPES),
        defaultProgress,
        normalizeProgress,
        pairKey,
        combine,
        discover,
        saveExperiment,
        itemById: id => ITEM_BY_ID.get(id) || null,
        totalDiscoveries: ITEMS.length
    });
})(window);
