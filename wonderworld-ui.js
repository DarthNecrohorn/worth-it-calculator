/* WonderWorld — personal discovery playground. */
(function () {
    "use strict";
    const GAME = window.WonderWorldGame;
    const TABLE = "worth_it_wonderworld_progress";
    const GUEST_KEY = "worthItWonderWorldGuest:v1";
    const $ = id => document.getElementById(id);
    if (!GAME) return;

    let progress = GAME.defaultProgress();
    let currentUser = null;
    let loadedUserId = "__initial__";
    let activeView = "playground";
    let selected = ["", ""];
    let lastCombo = null;
    let lastWasNew = false;
    let inventoryQuery = "";
    let saveQueue = Promise.resolve();
    let loadSequence = 0;

    function esc(value) {
        return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    }
    function item(id) { return GAME.itemById(id); }
    function setMessage(message, tone) {
        const node = $("wwAccountStatus");
        if (!node) return;
        node.textContent = message;
        node.dataset.tone = tone || "info";
    }
    function guestProgress() {
        try {
            const raw = window.sessionStorage.getItem(GUEST_KEY);
            return raw ? GAME.normalizeProgress(JSON.parse(raw)) : GAME.defaultProgress();
        } catch (_) { return GAME.defaultProgress(); }
    }
    function saveGuestProgress() {
        try {
            window.sessionStorage.setItem(GUEST_KEY, JSON.stringify(GAME.normalizeProgress(progress)));
            setMessage("Guest world · progress stays in this browser tab. Sign in to sync it to your account.", "info");
        } catch (_) {
            setMessage("Guest progress is temporary in this browser session. Sign in to save it to your account.", "warning");
        }
    }
    async function loadAccountProgress(user) {
        const sequence = ++loadSequence;
        const userId = user && typeof user.id === "string" ? user.id : "";
        currentUser = user || null;
        loadedUserId = userId;
        selected = ["", ""];
        lastCombo = null;
        lastWasNew = false;
        progress = GAME.defaultProgress();
        renderAll();

        if (!userId) {
            progress = guestProgress();
            renderAll();
            $("wwAccountAction")?.removeAttribute("hidden");
            setMessage("Guest world · sign in to keep your discoveries with your Worth It account.", "info");
            return;
        }

        $("wwAccountAction")?.setAttribute("hidden", "");
        setMessage("Opening your personal world…", "info");
        const client = window.supabaseClient;
        if (!client || typeof client.from !== "function") {
            setMessage("Your world is ready, but account saving is unavailable right now. Please refresh and try again.", "error");
            return;
        }

        try {
            const response = await client.from(TABLE).select("progress, updated_at").eq("user_id", userId).maybeSingle();
            if (sequence !== loadSequence || loadedUserId !== userId) return;
            if (response.error) throw response.error;
            progress = response.data ? GAME.normalizeProgress(response.data.progress) : GAME.defaultProgress();
            renderAll();
            setMessage(
                response.data
                    ? "Your discoveries are synced to your Worth It account."
                    : "Your personal world is ready. New discoveries will be saved to your account automatically.",
                "success"
            );
        } catch (error) {
            if (sequence !== loadSequence || loadedUserId !== userId) return;
            console.error("WonderWorld account progress could not be loaded:", error);
            setMessage("We couldn't load your saved world. Your account data has not been changed; refresh and try again.", "error");
        }
    }
    function syncAuthUser(user) {
        const nextId = user && typeof user.id === "string" ? user.id : "";
        if (nextId === loadedUserId) { currentUser = user || null; return; }
        void loadAccountProgress(user || null);
    }
    async function persistProgress() {
        const snapshot = GAME.normalizeProgress(progress);
        progress = snapshot;
        if (!currentUser || !currentUser.id) { saveGuestProgress(); return; }
        const userId = currentUser.id;
        const write = async () => {
            if (loadedUserId !== userId) return;
            const client = window.supabaseClient;
            if (!client || typeof client.from !== "function") throw new Error("Supabase client is not available.");
            const response = await client.from(TABLE).upsert({
                user_id: userId,
                progress: snapshot,
                updated_at: new Date().toISOString()
            }, { onConflict: "user_id" });
            if (response.error) throw response.error;
            if (loadedUserId === userId) setMessage("Saved to your Worth It account.", "success");
        };
        saveQueue = saveQueue.then(write, write).catch(error => {
            console.error("WonderWorld account progress could not be saved:", error);
            if (loadedUserId === userId) setMessage("Your discovery is still visible here, but account sync failed. Please try again.", "error");
        });
        await saveQueue;
    }

    function setView(view) {
        if (!["playground","book","saved"].includes(view)) return;
        activeView = view;
        document.querySelectorAll("[data-ww-view]").forEach(button => {
            const active = button.getAttribute("data-ww-view") === view;
            button.classList.toggle("is-active", active);
            button.setAttribute("aria-pressed", String(active));
        });
        document.querySelectorAll("[data-ww-panel]").forEach(panel => {
            panel.hidden = panel.getAttribute("data-ww-panel") !== view;
        });
        if (view === "book") renderBook();
        if (view === "saved") renderSaved();
    }
    function renderProgress() {
        const count = progress.discoveredItems.length;
        const total = GAME.totalDiscoveries;
        const percent = Math.round(count / total * 100);
        if ($("wwDiscoveryCount")) $("wwDiscoveryCount").textContent = count + " / " + total;
        if ($("wwProgressPercent")) $("wwProgressPercent").textContent = percent + "% discovered";
        if ($("wwProgressFill")) $("wwProgressFill").style.width = percent + "%";
        if ($("wwBookCount")) $("wwBookCount").textContent = String(count);
        if ($("wwSavedCount")) $("wwSavedCount").textContent = String(progress.savedExperiments.length);
        if ($("wwRemainingCount")) $("wwRemainingCount").textContent = String(Math.max(0, total - count));
        if ($("wwRemainingCountBook")) $("wwRemainingCountBook").textContent = String(Math.max(0, total - count));
        const track = $("wwProgressFill")?.parentElement;
        if (track) track.setAttribute("aria-valuenow", String(count));
    }
    function renderSelection() {
        const first = item(selected[0]);
        const second = item(selected[1]);
        if ($("wwSlotOne")) $("wwSlotOne").innerHTML = first
            ? '<span class="ww-slot-icon">' + first.icon + '</span><span>' + esc(first.name) + '</span>'
            : '<span class="ww-slot-empty">Choose an element</span>';
        if ($("wwSlotTwo")) $("wwSlotTwo").innerHTML = second
            ? '<span class="ww-slot-icon">' + second.icon + '</span><span>' + esc(second.name) + '</span>'
            : '<span class="ww-slot-empty">Choose an element</span>';
        $("wwCombineButton")?.toggleAttribute("disabled", !(first && second));
        $("wwClearButton")?.toggleAttribute("disabled", !selected[0] && !selected[1]);
        $("wwSaveExperimentButton")?.toggleAttribute("hidden", !lastCombo);
    }
    function renderInventory() {
        const grid = $("wwInventoryGrid");
        if (!grid) return;
        const known = new Set(progress.discoveredItems);
        const query = inventoryQuery.trim().toLocaleLowerCase();
        const entries = GAME.ITEMS.filter(entry =>
            known.has(entry.id) &&
            (!query || (entry.name + " " + entry.realm + " " + entry.description).toLocaleLowerCase().includes(query))
        );
        grid.innerHTML = entries.map(entry => {
            const chosen = selected.includes(entry.id);
            const starting = GAME.STARTING_IDS.includes(entry.id);
            return '<button type="button" class="ww-item-card' + (chosen ? ' is-selected' : '') + '" data-ww-item="' + entry.id + '" aria-pressed="' + String(chosen) + '">' +
                '<span class="ww-item-icon" aria-hidden="true">' + entry.icon + '</span>' +
                '<span class="ww-item-copy"><strong>' + esc(entry.name) + '</strong><small>' + esc(entry.realm) + (starting ? ' · Starting element' : '') + '</small></span>' +
                '<span class="ww-item-check" aria-hidden="true">' + (chosen ? '✓' : '+') + '</span></button>';
        }).join("");
        if (!entries.length) grid.innerHTML = '<p class="ww-empty-state">No discovered items match that search.</p>';
        if ($("wwInventoryHeading")) $("wwInventoryHeading").textContent = "Your ingredients · " + progress.discoveredItems.length;
    }
    function renderOutcome() {
        const panel = $("wwOutcome");
        if (!panel) return;
        $("wwSaveExperimentButton")?.toggleAttribute("hidden", !lastCombo);
        if (!lastCombo) {
            panel.className = "ww-outcome";
            panel.innerHTML = '<span class="ww-outcome-spark" aria-hidden="true">✦</span><div><span class="ww-eyebrow">A world of possibilities</span><h3>Your next discovery starts here</h3><p>Choose two ingredients and see what the world makes of them.</p></div>';
            return;
        }
        const first = lastCombo.firstItem, second = lastCombo.secondItem, result = lastCombo.resultItem;
        panel.className = "ww-outcome is-revealed";
        panel.innerHTML = '<div class="ww-outcome-formula"><span>' + first.icon + ' ' + esc(first.name) + '</span><b>+</b><span>' + second.icon + ' ' + esc(second.name) + '</span></div>' +
            '<div class="ww-outcome-arrow" aria-hidden="true">↓</div>' +
            '<div class="ww-result-card"><span class="ww-result-icon" aria-hidden="true">' + result.icon + '</span>' +
            '<div><span class="ww-eyebrow">' + (lastWasNew ? 'New discovery' : 'Found again') + '</span><h3>' + esc(result.name) + '</h3><p>' + esc(result.description) + '</p></div></div>' +
            '<p class="ww-outcome-foot">' + (lastWasNew ? 'Added to your WonderBook.' : 'You already know this one. Try another path or save the experiment.') + '</p>';
    }
    function renderBook() {
        const grid = $("wwBookGrid");
        if (!grid) return;
        const filter = $("wwBookFilter")?.value || "all";
        const known = new Set(progress.discoveredItems);
        const discoveries = GAME.ITEMS.filter(entry => known.has(entry.id) && (filter === "all" || entry.realm === filter));
        grid.innerHTML = discoveries.map(entry =>
            '<article class="ww-book-card"><span class="ww-book-icon" aria-hidden="true">' + entry.icon + '</span>' +
            '<div><span class="ww-eyebrow">' + esc(entry.realm) + '</span><h3>' + esc(entry.name) + '</h3><p>' + esc(entry.description) + '</p></div></article>'
        ).join("");
        $("wwBookEmpty")?.toggleAttribute("hidden", discoveries.length > 0);
    }
    function renderSaved() {
        const list = $("wwSavedList");
        if (!list) return;
        const entries = progress.savedExperiments.slice().reverse();
        if (!entries.length) {
            list.innerHTML = "";
            $("wwSavedEmpty")?.removeAttribute("hidden");
            return;
        }
        $("wwSavedEmpty")?.setAttribute("hidden", "");
        list.innerHTML = entries.map(entry => {
            const first = item(entry.first), second = item(entry.second), result = item(entry.result);
            if (!first || !second || !result) return "";
            return '<article class="ww-saved-card"><div class="ww-saved-result"><span>' + result.icon + '</span><div><strong>' + esc(result.name) + '</strong><small>' +
                esc(entry.title || (first.name + ' + ' + second.name)) + '</small></div></div><div class="ww-saved-actions">' +
                '<button type="button" class="ww-button ww-button-secondary" data-ww-replay="' + esc(entry.id) + '">Replay</button>' +
                '<button type="button" class="ww-icon-button" data-ww-remove="' + esc(entry.id) + '" aria-label="Remove saved experiment" title="Remove saved experiment">×</button></div></article>';
        }).join("");
    }
    function renderAll() {
        renderProgress();
        renderInventory();
        renderSelection();
        renderOutcome();
        if (activeView === "book") renderBook();
        if (activeView === "saved") renderSaved();
    }
    async function combineSelected() {
        if (!selected[0] || !selected[1]) return;
        const combo = GAME.combine(selected[0], selected[1]);
        if (!combo) {
            lastCombo = null;
            const panel = $("wwOutcome");
            if (panel) {
                panel.className = "ww-outcome is-quiet";
                panel.innerHTML = '<span class="ww-outcome-spark" aria-hidden="true">✧</span><div><span class="ww-eyebrow">Not this time</span><h3>Those ingredients stay as they are</h3><p>There is no discovery for this pair yet. Try another combination — nothing is lost.</p></div>';
            }
            $("wwSaveExperimentButton")?.setAttribute("hidden", "");
            return;
        }
        const outcome = GAME.discover(progress, combo);
        progress = outcome.progress;
        lastCombo = combo;
        lastWasNew = outcome.isNew;
        renderAll();
        if (outcome.isNew) await persistProgress();
    }
    async function saveCurrentExperiment() {
        if (!lastCombo) return;
        const outcome = GAME.saveExperiment(progress, lastCombo);
        if (!outcome.saved) {
            setMessage("That experiment is already in My Experiments.", "info");
            return;
        }
        progress = outcome.progress;
        renderAll();
        await persistProgress();
        setView("saved");
    }
    async function removeSavedExperiment(id) {
        progress = GAME.normalizeProgress(progress);
        progress.savedExperiments = progress.savedExperiments.filter(entry => entry.id !== id);
        renderAll();
        await persistProgress();
    }
    function showLogin() {
        if (typeof window.openLoginModal === "function") window.openLoginModal("signin");
        else setMessage("Open Sign in from the Worth It menu to save discoveries to your account.", "info");
    }
    function openWonderWorld() {
        const section = $("wonderWorldSection");
        if (!section) return;
        document.documentElement.classList.remove("settings-open");
        if ($("settingsPanel")) $("settingsPanel").style.display = "none";
        if ($("settingsPage")) $("settingsPage").style.display = "none";
        if ($("homePage")) $("homePage").style.display = "none";
        document.querySelectorAll("#app > section").forEach(node => { if (node !== section) node.style.display = "none"; });
        document.querySelectorAll("#app .app").forEach(node => { node.classList.remove("active"); node.style.display = "none"; });
        $("ugcDetailSection")?.setAttribute("hidden", "");
        if (typeof window.hideWorthItProfileSection === "function") window.hideWorthItProfileSection();
        if (typeof window.hideWaterLevelsSection === "function") window.hideWaterLevelsSection();
        if (typeof window.hideShipTrackingSection === "function") window.hideShipTrackingSection();
        if (typeof window.closeMoreMenu === "function") window.closeMoreMenu();
        section.style.display = "block";
        window.scrollTo({top:0,behavior:"instant"});
        setView(activeView);
        if (loadedUserId === "__initial__" && window.worthItCurrentAuthUser?.id) void loadAccountProgress(window.worthItCurrentAuthUser);
    }
    function hideWonderWorldSection() {
        const section = $("wonderWorldSection");
        if (section) section.style.display = "none";
    }
    function bind() {
        document.querySelectorAll("[data-ww-view]").forEach(button => button.addEventListener("click", () => setView(button.getAttribute("data-ww-view"))));
        $("wwInventorySearch")?.addEventListener("input", event => { inventoryQuery = event.target.value || ""; renderInventory(); });
        $("wwInventoryGrid")?.addEventListener("click", event => {
            const button = event.target.closest("[data-ww-item]");
            if (!button || !progress.discoveredItems.includes(button.dataset.wwItem)) return;
            const id = button.dataset.wwItem;
            if (!selected[0]) selected[0] = id;
            else if (!selected[1]) selected[1] = id;
            else selected = [selected[1], id];
            lastCombo = null;
            renderInventory();
            renderSelection();
            renderOutcome();
        });
        $("wwCombineButton")?.addEventListener("click", () => void combineSelected());
        $("wwClearButton")?.addEventListener("click", () => {
            selected = ["", ""];
            lastCombo = null;
            renderInventory();
            renderSelection();
            renderOutcome();
        });
        $("wwSaveExperimentButton")?.addEventListener("click", () => void saveCurrentExperiment());
        $("wwBookFilter")?.addEventListener("change", renderBook);
        $("wwSavedList")?.addEventListener("click", event => {
            const replay = event.target.closest("[data-ww-replay]");
            const remove = event.target.closest("[data-ww-remove]");
            if (replay) {
                const entry = progress.savedExperiments.find(saved => saved.id === replay.dataset.wwReplay);
                if (!entry) return;
                selected = [entry.first, entry.second];
                lastCombo = null;
                setView("playground");
                renderAll();
            } else if (remove) void removeSavedExperiment(remove.dataset.wwRemove);
        });
        $("wwAccountAction")?.addEventListener("click", showLogin);
    }

    window.openWonderWorld = openWonderWorld;
    window.openWonderWorldFromMenu = function () {
        if (typeof window.closeMoreMenu === "function") window.closeMoreMenu();
        openWonderWorld();
    };
    window.hideWonderWorldSection = hideWonderWorldSection;
    bind();
    renderAll();

    Promise.resolve(window.worthItAuthReady).catch(() => null).then(() => syncAuthUser(window.worthItCurrentAuthUser || null));
    if (window.supabaseClient?.auth?.onAuthStateChange) {
        window.supabaseClient.auth.onAuthStateChange((_event, session) => syncAuthUser(session?.user || null));
    }
})();
