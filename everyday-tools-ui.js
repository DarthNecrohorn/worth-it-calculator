/* Everyday Tools UI — input stays in the current browser session. */
(function () {
    "use strict";
    const TOOLS = window.WorthItEverydayTools;
    const $ = id => document.getElementById(id);
    const SECTION_ID = "everydayToolsSection";
    if (!TOOLS || !$(SECTION_ID)) return;

    const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 8 });
    const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeZone: "UTC" });

    function showValue(node, value) {
        if (node) node.textContent = value;
    }

    function localDateValue(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return year + "-" + month + "-" + day;
    }

    function localDateTimeValue(date) {
        return localDateValue(date) + "T" +
            String(date.getHours()).padStart(2, "0") + ":" +
            String(date.getMinutes()).padStart(2, "0");
    }

    function setOptions(select, options, selectedValue) {
        if (!select) return;
        select.replaceChildren();
        options.forEach(optionData => {
            const option = document.createElement("option");
            option.value = optionData.value;
            option.textContent = optionData.label;
            select.appendChild(option);
        });
        if (options.some(option => option.value === selectedValue)) select.value = selectedValue;
    }

    function unitsFor(category) {
        const group = TOOLS.UNIT_GROUPS[category];
        return group ? group.units.map(unit => ({ value: unit[0], label: unit[1] + " (" + unit[2] + ")" })) : [];
    }

    function refreshUnitOptions() {
        const category = $("etUnitCategory")?.value || "length";
        const units = unitsFor(category);
        const from = $("etUnitFrom")?.value;
        const to = $("etUnitTo")?.value;
        const defaults = {
            length: ["m", "ft"], mass: ["kg", "lb"], temperature: ["c", "f"],
            area: ["m2", "ft2"], volume: ["l", "gal"], speed: ["kmh", "mph"],
            digital: ["gb", "gib"]
        }[category] || [];
        setOptions($("etUnitFrom"), units, units.some(unit => unit.value === from) ? from : defaults[0] || units[0]?.value);
        setOptions($("etUnitTo"), units, units.some(unit => unit.value === to) ? to : defaults[1] || units[1]?.value || units[0]?.value);
        updateUnitResult();
    }

    function updateUnitResult() {
        const category = $("etUnitCategory")?.value || "length";
        const value = $("etUnitValue")?.value ?? "";
        const fromId = $("etUnitFrom")?.value || "";
        const toId = $("etUnitTo")?.value || "";
        const result = TOOLS.convertUnit(value, category, fromId, toId);
        const from = unitsFor(category).find(unit => unit.value === fromId);
        const to = unitsFor(category).find(unit => unit.value === toId);
        const inputNumber = Number(value);
        if (String(value).trim() === "" || !Number.isFinite(inputNumber) || result === null) {
            showValue($("etUnitResult"), "Enter a valid value");
            showValue($("etUnitFormula"), "The result will appear here.");
            return;
        }
        showValue($("etUnitResult"), numberFormat.format(result) + (to ? " " + to.label.match(/\(([^)]+)\)$/)?.[1] : ""));
        showValue($("etUnitFormula"), numberFormat.format(inputNumber) + " " +
            (from ? from.label.match(/\(([^)]+)\)$/)?.[1] : "") + " = " +
            numberFormat.format(result) + " " + (to ? to.label.match(/\(([^)]+)\)$/)?.[1] : ""));
    }

    function updateDateTool() {
        const mode = $("etDateMode")?.value || "difference";
        $("etDateEndWrap")?.toggleAttribute("hidden", mode !== "difference");
        $("etDateAmountWrap")?.toggleAttribute("hidden", mode === "difference");
        const start = $("etDateStart")?.value || "";
        const result = $("etDateResult");
        const detail = $("etDateDetail");
        if (mode === "difference") {
            const difference = TOOLS.dateDifference(start, $("etDateEnd")?.value || "");
            if (!difference) {
                showValue(result, "Choose two valid dates");
                showValue(detail, "Calendar days and weekdays will be calculated here.");
                return;
            }
            showValue(result, numberFormat.format(difference.calendarDays) + " days");
            const weekText = difference.weeks ? difference.weeks + " weeks and " + difference.remainingDays + " days" : difference.remainingDays + " days";
            showValue(detail, weekText + " · " + difference.businessDays + " working days (Monday–Friday, excluding the first date).");
            return;
        }
        const rawAmount = $("etDateAmount")?.value ?? "";
        const amount = Number(rawAmount);
        if (String(rawAmount).trim() === "" || !Number.isFinite(amount) || !Number.isInteger(amount) || Math.abs(amount) > 100000) {
            showValue(result, "Enter a whole number of days");
            showValue(detail, "Use a value between −100,000 and 100,000.");
            return;
        }
        const signed = mode === "subtract" ? -amount : amount;
        const output = TOOLS.addCalendarDays(start, signed);
        if (!output) {
            showValue(result, "Choose a valid start date");
            showValue(detail, "The resulting calendar date will appear here.");
            return;
        }
        const stamp = Date.parse(output + "T00:00:00Z");
        showValue(result, dateFormat.format(new Date(stamp)));
        showValue(detail, (signed >= 0 ? "Added " : "Subtracted ") + Math.abs(signed) +
            " calendar days · " + output);
    }

    function populateTimeZones() {
        const zones = TOOLS.TIME_ZONES.map(([value, label]) => ({ value, label: label + " — " + value }));
        const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const startingZone = zones.some(zone => zone.value === localZone) ? localZone : "UTC";
        setOptions($("etTimeFrom"), zones, startingZone);
        setOptions($("etTimeTo"), zones, zones.some(zone => zone.value === "America/New_York") ? "America/New_York" : "UTC");
    }

    function updateTimeZoneResult() {
        const localValue = $("etTimeInput")?.value || "";
        const fromZone = $("etTimeFrom")?.value || "UTC";
        const toZone = $("etTimeTo")?.value || "UTC";
        const instant = TOOLS.localDateTimeToInstant(localValue, fromZone);
        if (!instant) {
            showValue($("etTimeResult"), "Choose a valid local date and time");
            showValue($("etTimeDetail"), "Times that do not exist during the daylight-saving clock change cannot be converted.");
            return;
        }
        const converted = TOOLS.formatInTimeZone(instant, toZone);
        const sourceFormatted = TOOLS.formatInTimeZone(instant, fromZone);
        if (!converted || !sourceFormatted) {
            showValue($("etTimeResult"), "This time zone could not be used");
            showValue($("etTimeDetail"), "Choose another time zone and try again.");
            return;
        }
        showValue($("etTimeResult"), converted);
        showValue($("etTimeDetail"), sourceFormatted + " in " + fromZone + " is the same moment as " + converted + " in " + toZone + ".");
    }

    function updateTextStats() {
        const stats = TOOLS.countText($("etTextInput")?.value || "");
        showValue($("etTextCharacters"), numberFormat.format(stats.characters));
        showValue($("etTextNoSpaces"), numberFormat.format(stats.charactersNoSpaces));
        showValue($("etTextWords"), numberFormat.format(stats.words));
        showValue($("etTextSentences"), numberFormat.format(stats.sentences));
        showValue($("etTextLines"), numberFormat.format(stats.lines));
        showValue($("etTextReading"), stats.readingMinutes ? stats.readingMinutes + " min" : "0 min");
    }

    function setMessage(message) {
        showValue($("etTextMessage"), message);
    }

    function bind() {
        $("etUnitCategory")?.addEventListener("change", refreshUnitOptions);
        $("etUnitValue")?.addEventListener("input", updateUnitResult);
        $("etUnitFrom")?.addEventListener("change", updateUnitResult);
        $("etUnitTo")?.addEventListener("change", updateUnitResult);
        $("etUnitSwap")?.addEventListener("click", () => {
            const from = $("etUnitFrom"), to = $("etUnitTo");
            if (!from || !to) return;
            const current = from.value;
            from.value = to.value;
            to.value = current;
            updateUnitResult();
        });

        ["etDateMode", "etDateStart", "etDateEnd", "etDateAmount"].forEach(id => {
            $(id)?.addEventListener("input", updateDateTool);
            $(id)?.addEventListener("change", updateDateTool);
        });

        ["etTimeInput", "etTimeFrom", "etTimeTo"].forEach(id => {
            $(id)?.addEventListener("input", updateTimeZoneResult);
            $(id)?.addEventListener("change", updateTimeZoneResult);
        });
        $("etTimeSwap")?.addEventListener("click", () => {
            const from = $("etTimeFrom"), to = $("etTimeTo");
            if (!from || !to) return;
            const current = from.value;
            from.value = to.value;
            to.value = current;
            updateTimeZoneResult();
        });

        $("etTextInput")?.addEventListener("input", updateTextStats);
        document.querySelectorAll("[data-et-text-action]").forEach(button => {
            button.addEventListener("click", () => {
                const input = $("etTextInput");
                if (!input) return;
                input.value = TOOLS.transformText(input.value, button.dataset.etTextAction);
                updateTextStats();
                input.focus();
                setMessage("Text updated in this browser.");
            });
        });
        $("etTextCopy")?.addEventListener("click", async () => {
            const input = $("etTextInput");
            if (!input) return;
            try {
                if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(input.value);
                else {
                    input.focus();
                    input.select();
                    if (!document.execCommand("copy")) throw new Error("Copy was not available.");
                }
                setMessage("Text copied.");
            } catch (_) {
                setMessage("Copy is not available in this browser. Select the text and copy it manually.");
            }
        });
        $("etTextClear")?.addEventListener("click", () => {
            if ($("etTextInput")) $("etTextInput").value = "";
            updateTextStats();
            setMessage("Text cleared.");
        });
    }

    function openEverydayTools() {
        const section = $(SECTION_ID);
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
    }

    function hideEverydayToolsSection() {
        const section = $(SECTION_ID);
        if (section) section.style.display = "none";
    }

    window.openEverydayTools = openEverydayTools;
    window.openEverydayToolsFromMenu = function () {
        if (typeof window.closeMoreMenu === "function") window.closeMoreMenu();
        window.openEverydayTools();
    };
    window.hideEverydayToolsSection = hideEverydayToolsSection;

    const today = new Date();
    if ($("etDateStart")) $("etDateStart").value = localDateValue(today);
    if ($("etDateEnd")) {
        const nextWeek = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
        $("etDateEnd").value = localDateValue(nextWeek);
    }
    if ($("etTimeInput")) $("etTimeInput").value = localDateTimeValue(today);

    refreshUnitOptions();
    populateTimeZones();
    updateDateTool();
    updateTimeZoneResult();
    updateTextStats();
    bind();
})();