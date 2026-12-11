/* Global utility-menu search. Runs on every page, not only inside a Tool route. */
(function () {
    "use strict";

    const root = document.documentElement;
    if (root && root.dataset.toolsMenuSearchBound === "true") return;
    if (root) root.dataset.toolsMenuSearchBound = "true";

    function normalize(value) {
        return String(value || "").normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();
    }

    function updateToolMenuSearch(search) {
        if (!search) return;
        const query = normalize(search.value).trim();
        const buttons = Array.from(document.querySelectorAll(".nav-tool-item"));
        const status = document.getElementById("navToolSearchResults");
        let visible = 0;

        buttons.forEach(button => {
            const text = normalize(button.textContent);
            const matches = !query || text.includes(query);
            button.hidden = !matches;
            if (matches) visible += 1;
        });

        if (status) {
            status.textContent = query
                ? (visible ? visible + " of " + buttons.length + " tools" : "No tools found")
                : buttons.length + " tools";
        }
    }

    function onSearchEvent(event) {
        const search = event.target;
        if (!search || search.id !== "navToolsSearch") return;

        if (event.type === "keydown" && event.key === "Escape" && search.value) {
            search.value = "";
            updateToolMenuSearch(search);
            event.stopPropagation();
            return;
        }

        updateToolMenuSearch(search);
    }

    /* Delegation keeps the behavior attached when the navigation is redrawn. */
    document.addEventListener("input", onSearchEvent);
    document.addEventListener("search", onSearchEvent);
    document.addEventListener("keydown", onSearchEvent);

    /* Keep the active query applied if the menu buttons are replaced in-place. */
    if (typeof MutationObserver === "function") {
        const nav = document.querySelector(".nav-inner");
        if (nav) {
            new MutationObserver(records => {
                const status = document.getElementById("navToolSearchResults");
                if (records.length && records.every(record => record.target === status)) return;
                updateToolMenuSearch(document.getElementById("navToolsSearch"));
            }).observe(nav, { childList: true, subtree: true });
        }
    }

    updateToolMenuSearch(document.getElementById("navToolsSearch"));
})();
