/* Global utility-menu search. Runs on every page, not only inside a Tool route. */
(function () {
    "use strict";
    const search = document.getElementById("navToolsSearch");
    if (!search || search.dataset.toolsSearchBound === "true") return;
    const buttons = Array.from(document.querySelectorAll(".nav-tool-item"));
    const status = document.getElementById("navToolSearchResults");

    function normalize(value) {
        return String(value || "").normalize("NFD")
            .replace(/[\\u0300-\\u036f]/g, "").toLocaleLowerCase();
    }

    function updateToolMenuSearch() {
        const query = normalize(search.value).trim();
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

    search.dataset.toolsSearchBound = "true";
    search.addEventListener("input", updateToolMenuSearch);
    search.addEventListener("search", updateToolMenuSearch);
    search.addEventListener("keydown", event => {
        if (event.key === "Escape" && search.value) {
            search.value = "";
            updateToolMenuSearch();
            event.stopPropagation();
        }
    });
    updateToolMenuSearch();
})();
