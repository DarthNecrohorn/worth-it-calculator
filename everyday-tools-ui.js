/* Everyday Tools UI — all user-entered content stays in the browser. */
(function () {
    "use strict";
    const TOOLS = window.WorthItEverydayTools;
    const $ = id => document.getElementById(id);
    if (!TOOLS || !document.querySelector("#app > .et-tool-page")) return;

    const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 8 });
    const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeZone: "UTC" });
    let jsonOutputValue = "";

    function showValue(node, value) {
        if (node) node.textContent = value;
    }

    function setInputValue(node, value) {
        if (node) node.value = value;
    }

    function localDateValue(date) {
        return date.getFullYear() + "-" +
            String(date.getMonth() + 1).padStart(2, "0") + "-" +
            String(date.getDate()).padStart(2, "0");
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

    async function copyText(value, statusNode, successMessage) {
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(value);
            } else {
                const temporary = document.createElement("textarea");
                temporary.value = value;
                temporary.setAttribute("readonly", "");
                temporary.style.position = "fixed";
                temporary.style.opacity = "0";
                document.body.appendChild(temporary);
                temporary.select();
                const copied = document.execCommand("copy");
                temporary.remove();
                if (!copied) throw new Error("Copy unavailable");
            }
            showValue(statusNode, successMessage);
        } catch (_) {
            showValue(statusNode, "Copy is unavailable in this browser. Select the result and copy it manually.");
        }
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

    function getHolidayDates() {
        const raw = $("etHolidayDates")?.value || "";
        const tokens = raw.split(/[,;\s]+/).map(value => value.trim()).filter(Boolean);
        const valid = tokens.filter(value => TOOLS.isValidDateOnly(value));
        return { dates: [...new Set(valid)], invalidCount: tokens.length - valid.length };
    }

    function getDateOptions() {
        const holidays = getHolidayDates();
        return {
            excludeWeekends: $("etDateExcludeWeekends")?.checked !== false,
            excludeHolidays: $("etDateExcludeHolidays")?.checked !== false,
            holidays: holidays.dates,
            invalidHolidayCount: holidays.invalidCount
        };
    }

    function updateDateTool() {
        const mode = $("etDateMode")?.value || "difference";
        const isDifference = mode === "difference";
        const isCountdown = mode === "countdown";
        const isWorking = mode === "addWorking" || mode === "subtractWorking";
        $("etDateEndWrap")?.toggleAttribute("hidden", !isDifference);
        $("etDateAmountWrap")?.toggleAttribute("hidden", isDifference || isCountdown);
        $("etDateCountdownWrap")?.toggleAttribute("hidden", !isCountdown);
        $("etDateOptionsWrap")?.toggleAttribute("hidden", isCountdown || (!isDifference && !isWorking));
        $("etDateHolidaysWrap")?.toggleAttribute("hidden", isCountdown || (!isDifference && !isWorking));
        const start = $("etDateStart")?.value || "";
        const result = $("etDateResult");
        const detail = $("etDateDetail");
        const options = getDateOptions();
        if (isCountdown) {
            const targetValue = $("etDateCountdown")?.value || "";
            const target = targetValue ? new Date(targetValue) : null;
            if (!target || !Number.isFinite(target.getTime())) {
                showValue(result, "Choose a valid target date and time");
                showValue(detail, "The countdown uses the local time on this device.");
                return;
            }
            let delta = target.getTime() - Date.now();
            const past = delta < 0;
            delta = Math.abs(delta);
            const days = Math.floor(delta / 86400000);
            const hours = Math.floor((delta % 86400000) / 3600000);
            const minutes = Math.floor((delta % 3600000) / 60000);
            showValue(result, (past ? " " : "") + days + " days · " + hours + " hours · " + minutes + " minutes");
            showValue(detail, past ? "This date and time has already passed." : "Time remaining until " + target.toLocaleString() + ".");
            return;
        }
        if (isDifference) {
            const difference = TOOLS.dateDifference(start, $("etDateEnd")?.value || "", options);
            if (!difference) {
                showValue(result, "Choose two valid dates");
                showValue(detail, "Calendar days and working days will be calculated here.");
                return;
            }
            showValue(result, numberFormat.format(difference.calendarDays) + " calendar days");
            const weekText = difference.weeks ? difference.weeks + " weeks and " + difference.remainingDays + " days" : difference.remainingDays + " days";
            const ruleText = options.excludeWeekends ? "weekends excluded" : "weekends included";
            const holidayText = options.excludeHolidays ? "listed holidays excluded" : "listed holidays included";
            showValue(detail, weekText + " · " + difference.workingDays + " counted days (" + ruleText + ", " + holidayText + ")." +
                (options.invalidHolidayCount ? " " + options.invalidHolidayCount + " invalid holiday date(s) ignored." : ""));
            return;
        }
        const rawAmount = $("etDateAmount")?.value ?? "";
        const amount = Number(rawAmount);
        if (String(rawAmount).trim() === "" || !Number.isFinite(amount) || !Number.isInteger(amount) || Math.abs(amount) > 100000) {
            showValue(result, "Enter a whole number of days");
            showValue(detail, "Use a value between 0 and 100,000.");
            return;
        }
        const signed = mode === "subtract" || mode === "subtractWorking" ? -amount : amount;
        const output = isWorking
            ? TOOLS.addWorkingDays(start, signed, options)
            : TOOLS.addCalendarDays(start, signed);
        if (!output) {
            showValue(result, "Choose a valid start date");
            showValue(detail, "The resulting date could not be calculated.");
            return;
        }
        showValue(result, dateFormat.format(new Date(Date.parse(output + "T00:00:00Z"))));
        const unit = isWorking ? "working days" : "calendar days";
        showValue(detail, (signed >= 0 ? "Added " : "Subtracted ") + Math.abs(signed) + " " + unit + " · " + output +
            (options.invalidHolidayCount ? " · " + options.invalidHolidayCount + " invalid holiday date(s) ignored." : ""));
    }

    function populateTimeZones() {
        const zones = TOOLS.TIME_ZONES.map(([value, label]) => ({ value, label: label + " — " + value }));
        const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const startingZone = zones.some(zone => zone.value === localZone) ? localZone : "UTC";
        setOptions($("etTimeFrom"), zones, startingZone);
        setOptions($("etTimeTo"), zones, "America/New_York");
        setOptions($("etTimeCity3"), zones, "Asia/Tokyo");
        setOptions($("etTimeCity4"), zones, "Australia/Sydney");
    }

    function formatOffset(minutes) {
        const sign = minutes > 0 ? "+" : minutes < 0 ? "−" : "";
        const absolute = Math.abs(minutes);
        const hours = Math.floor(absolute / 60);
        const remainder = absolute % 60;
        return minutes === 0 ? "Same as reference" : sign + hours + (remainder ? "h " + remainder + "m" : "h");
    }

    function cityName(zone) {
        return TOOLS.TIME_ZONES.find(item => item[0] === zone)?.[1] || zone;
    }

    function renderTimeComparison(instant, zones) {
        const grid = $("etTimeCompareGrid");
        if (!grid) return;
        grid.replaceChildren();
        const uniqueZones = [...new Set(zones)];
        const baseZone = uniqueZones[0];
        const baseOffset = TOOLS.getTimeZoneOffsetMinutes(instant, baseZone);
        uniqueZones.forEach((zone, index) => {
            const offset = TOOLS.getTimeZoneOffsetMinutes(instant, zone);
            const card = document.createElement("div");
            card.className = "et-time-city-card";
            const city = document.createElement("strong");
            city.textContent = cityName(zone);
            const time = document.createElement("span");
            const dateInZone = new Intl.DateTimeFormat(undefined, {
                timeZone: zone, weekday: "short", day: "2-digit", month: "short",
                hour: "2-digit", minute: "2-digit", hourCycle: "h23"
            }).format(instant);
            time.textContent = dateInZone;
            const difference = document.createElement("small");
            difference.textContent = index === 0 ? "Reference city · " + zone : formatOffset(offset - baseOffset) + " vs. " + cityName(baseZone);
            card.append(city, time, difference);
            grid.appendChild(card);
        });
        let changes = false;
        if (baseOffset !== null) {
            const baselineDifferences = uniqueZones.map(zone =>
                TOOLS.getTimeZoneOffsetMinutes(instant, zone) - baseOffset);
            // Check the year ahead daily so short gaps between regional clock changes are detected.
            for (let day = 1; day <= 370 && !changes; day += 1) {
                const sample = new Date(instant.getTime() + day * 86400000);
                const referenceOffset = TOOLS.getTimeZoneOffsetMinutes(sample, baseZone);
                if (referenceOffset === null) continue;
                changes = uniqueZones.some((zone, index) => {
                    if (index === 0) return false;
                    const offset = TOOLS.getTimeZoneOffsetMinutes(sample, zone);
                    return offset !== null && offset - referenceOffset !== baselineDifferences[index];
                });
            }
        }
        showValue($("etTimeCompareWarning"), changes
            ? "Daylight-saving changes can alter the time difference between these cities during the year. The cards show the difference for the selected date."
            : "The displayed time differences are based on the selected date. Some regions may still change their clocks on dates not shown here.");
    }

    function updateTimeZoneResult() {
        const localValue = $("etTimeInput")?.value || "";
        const fromZone = $("etTimeFrom")?.value || "UTC";
        const toZone = $("etTimeTo")?.value || "UTC";
        const instant = TOOLS.localDateTimeToInstant(localValue, fromZone);
        if (!instant) {
            showValue($("etTimeResult"), "Choose a valid local date and time");
            showValue($("etTimeDetail"), "Times that do not exist during the daylight-saving clock change cannot be converted.");
            $("etTimeCompareGrid")?.replaceChildren();
            showValue($("etTimeCompareWarning"), "");
            return;
        }
        const count = Number($("etTimeCompareCount")?.value || 3);
        $("etTimeCity4Wrap")?.toggleAttribute("hidden", count !== 4);
        const zones = [fromZone, toZone, $("etTimeCity3")?.value || "Asia/Tokyo"];
        if (count === 4) zones.push($("etTimeCity4")?.value || "Australia/Sydney");
        const uniqueZones = [...new Set(zones)];
        const converted = TOOLS.formatInTimeZone(instant, toZone);
        const sourceFormatted = TOOLS.formatInTimeZone(instant, fromZone);
        if (!converted || !sourceFormatted) {
            showValue($("etTimeResult"), "This time zone could not be used");
            showValue($("etTimeDetail"), "Choose another time zone and try again.");
            return;
        }
        showValue($("etTimeResult"), converted);
        showValue($("etTimeDetail"), sourceFormatted + " in " + cityName(fromZone) +
            " is the same moment as " + converted + " in " + cityName(toZone) + ".");
        renderTimeComparison(instant, uniqueZones);
        if (uniqueZones.length !== zones.length) {
            showValue($("etTimeCompareWarning"), "Each city should be different. Duplicate selections are shown only once.");
        }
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

    function setTextMessage(message) {
        showValue($("etTextMessage"), message);
    }

    function bindTextToolkit() {
        $("etTextInput")?.addEventListener("input", updateTextStats);
        document.querySelectorAll("[data-et-text-action]").forEach(button => {
            button.addEventListener("click", () => {
                const input = $("etTextInput");
                if (!input) return;
                input.value = TOOLS.transformText(input.value, button.dataset.etTextAction);
                updateTextStats();
                input.focus();
                setTextMessage("Text updated in this browser.");
            });
        });
        $("etTextFindReplace")?.addEventListener("click", () => {
            const input = $("etTextInput");
            if (!input) return;
            const result = TOOLS.findReplaceText(
                input.value,
                $("etTextFind")?.value || "",
                $("etTextReplace")?.value || "",
                $("etTextCaseSensitive")?.checked === true
            );
            if (!$("etTextFind")?.value) {
                setTextMessage("Enter text to find first.");
                return;
            }
            input.value = result.text;
            updateTextStats();
            setTextMessage(result.replacements + " replacement(s) made.");
        });
        $("etTextCopy")?.addEventListener("click", () =>
            copyText($("etTextInput")?.value || "", $("etTextMessage"), "Text copied."));
        $("etTextClear")?.addEventListener("click", () => {
            if ($("etTextInput")) $("etTextInput").value = "";
            updateTextStats();
            setTextMessage("Text cleared.");
        });
    }

    function appendJsonNode(parent, label, value, depth, counter) {
        counter.nodes += 1;
        if (counter.nodes > 1800 || depth > 30) return false;
        const isContainer = value !== null && typeof value === "object";
        if (!isContainer) {
            const leaf = document.createElement("div");
            leaf.className = "et-json-tree-leaf";
            const key = document.createElement("strong");
            key.textContent = label + ": ";
            const content = document.createElement("span");
            content.textContent = value === null ? "null" : String(value);
            content.dataset.type = value === null ? "null" : typeof value;
            leaf.append(key, content);
            parent.appendChild(leaf);
            return true;
        }
        const entries = Array.isArray(value) ? value.map((item, index) => [String(index), item]) : Object.entries(value);
        const details = document.createElement("details");
        details.className = "et-json-tree-node";
        details.open = depth < 1;
        const summary = document.createElement("summary");
        summary.textContent = label + (Array.isArray(value) ? "  [ " + entries.length + " ]" : "  { " + entries.length + " }");
        details.appendChild(summary);
        const children = document.createElement("div");
        children.className = "et-json-tree-children";
        details.appendChild(children);
        parent.appendChild(details);
        for (const [childLabel, childValue] of entries) {
            if (!appendJsonNode(children, childLabel, childValue, depth + 1, counter)) {
                const limit = document.createElement("p");
                limit.className = "et-inline-note";
                limit.textContent = "Tree preview stopped at its safety limit. The JSON result is still available above.";
                children.appendChild(limit);
                break;
            }
        }
        return true;
    }

    function showJsonError(source, error) {
        let position = null;
        let message = String(error?.message || "Invalid JSON");
        const positionMatch = message.match(/position\s+(\d+)/i);
        const lineMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
        if (positionMatch) position = Number(positionMatch[1]);
        if (lineMatch) {
            showValue($("etJsonStatus"), "Invalid JSON · line " + lineMatch[1] + ", column " + lineMatch[2] + ". " + message);
            return;
        }
        if (position !== null && Number.isFinite(position)) {
            const before = source.slice(0, position);
            const line = before.split(/\r\n|\r|\n/).length;
            const lastBreak = Math.max(before.lastIndexOf("\n"), before.lastIndexOf("\r"));
            const column = before.length - lastBreak;
            showValue($("etJsonStatus"), "Invalid JSON · line " + line + ", column " + column + ". " + message);
            return;
        }
        showValue($("etJsonStatus"), "Invalid JSON. " + message);
    }

    function processJson(action) {
        const source = $("etJsonInput")?.value || "";
        if (!source.trim()) {
            showValue($("etJsonStatus"), "Paste JSON first.");
            return;
        }
        let parsed;
        try {
            parsed = JSON.parse(source);
        } catch (error) {
            $("etJsonOutput")?.toggleAttribute("hidden", false);
            $("etJsonTree")?.toggleAttribute("hidden", true);
            showValue($("etJsonOutput"), "");
            jsonOutputValue = "";
            showJsonError(source, error);
            return;
        }
        const indent = Number($("etJsonIndent")?.value || 2);
        const formatted = JSON.stringify(parsed, null, indent);
        const minified = JSON.stringify(parsed);
        jsonOutputValue = action === "minify" ? minified : formatted;
        if ($("etJsonOutput")) {
            $("etJsonOutput").textContent = action === "minify" ? minified : formatted;
            $("etJsonOutput").hidden = action === "tree";
        }
        if ($("etJsonTree")) {
            $("etJsonTree").replaceChildren();
            $("etJsonTree").hidden = action !== "tree";
            if (action === "tree") {
                const counter = { nodes: 0 };
                appendJsonNode($("etJsonTree"), "root", parsed, 0, counter);
            }
        }
        const size = new Blob([source]).size;
        if (action === "validate") {
            showValue($("etJsonStatus"), "Valid JSON · " + numberFormat.format(size) + " bytes.");
        } else if (action === "minify") {
            showValue($("etJsonStatus"), "JSON minified · " + numberFormat.format(size) + " bytes in the input.");
        } else if (action === "tree") {
            showValue($("etJsonStatus"), "Valid JSON · interactive tree view.");
        } else {
            showValue($("etJsonStatus"), "Valid JSON · formatted with " + indent + " spaces.");
        }
    }

    function bindJsonToolkit() {
        document.querySelectorAll("[data-et-json-action]").forEach(button => {
            button.addEventListener("click", () => processJson(button.dataset.etJsonAction));
        });
        $("etJsonCopy")?.addEventListener("click", () =>
            copyText(jsonOutputValue, $("etJsonStatus"), "Result copied."));
        $("etJsonClear")?.addEventListener("click", () => {
            if ($("etJsonInput")) $("etJsonInput").value = "";
            if ($("etJsonOutput")) $("etJsonOutput").textContent = "";
            $("etJsonTree")?.replaceChildren();
            $("etJsonTree")?.toggleAttribute("hidden", true);
            $("etJsonOutput")?.toggleAttribute("hidden", false);
            jsonOutputValue = "";
            showValue($("etJsonStatus"), "JSON input and result cleared.");
        });
    }

    function populateTimestampZones() {
        const options = [{ value: "local", label: "Device local time" }, { value: "UTC", label: "UTC" }]
            .concat(TOOLS.TIME_ZONES.filter(([zone]) => zone !== "UTC")
                .map(([value, label]) => ({ value, label: label + " — " + value })));
        setOptions($("etTimestampZone"), options, "local");
    }

    function timestampTimeZone() {
        const selected = $("etTimestampZone")?.value || "local";
        return selected === "local" ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" : selected;
    }

    function updateTimestampTool() {
        const raw = $("etTimestampInput")?.value.trim() || "";
        if (!raw || !/^-?\d+(?:\.\d+)?$/u.test(raw)) {
            showValue($("etTimestampResult"), "Enter a valid Unix timestamp");
            showValue($("etTimestampDetail"), "Use seconds or milliseconds. Auto-detect uses the size of the number.");
            return;
        }
        const numeric = Number(raw);
        if (!Number.isFinite(numeric)) {
            showValue($("etTimestampResult"), "Timestamp is outside the supported range");
            return;
        }
        let unit = $("etTimestampUnit")?.value || "auto";
        if (unit === "auto") unit = Math.abs(numeric) >= 1e11 ? "milliseconds" : "seconds";
        const milliseconds = unit === "seconds" ? numeric * 1000 : numeric;
        const date = new Date(milliseconds);
        if (!Number.isFinite(date.getTime())) {
            showValue($("etTimestampResult"), "Timestamp is outside the supported date range");
            showValue($("etTimestampDetail"), "JavaScript supports dates up to approximately ±8.64 quadrillion milliseconds from 1970.");
            return;
        }
        const zone = timestampTimeZone();
        const display = TOOLS.formatInTimeZone(date, zone);
        if (!display) {
            showValue($("etTimestampResult"), "This time zone is not supported");
            return;
        }
        showValue($("etTimestampResult"), display);
        showValue($("etTimestampDetail"), "UTC: " + date.toISOString() + " · " +
            (unit === "seconds" ? "Interpreted as seconds" : "Interpreted as milliseconds") +
            " · Unix seconds: " + (milliseconds / 1000) + " · Unix milliseconds: " + milliseconds);
        showValue($("etTimestampStatus"), "Displayed in " + (zone === "UTC" ? "UTC" : zone) + ".");
    }

    function convertDateToTimestamp() {
        const value = $("etTimestampDateTime")?.value || "";
        const instant = TOOLS.localDateTimeToInstant(value, timestampTimeZone());
        if (!instant) {
            showValue($("etTimestampStatus"), "Choose a valid date and time. Non-existent local times during a daylight-saving change cannot be converted.");
            showValue($("etTimestampSeconds"), "—");
            showValue($("etTimestampMilliseconds"), "—");
            return;
        }
        const milliseconds = instant.getTime();
        showValue($("etTimestampSeconds"), String(milliseconds / 1000));
        showValue($("etTimestampMilliseconds"), String(milliseconds));
        showValue($("etTimestampStatus"), "Converted from " + value + " in " + timestampTimeZone() + ".");
    }

    function convertUrl() {
        const source = $("etUrlInput")?.value || "";
        const mode = $("etUrlMode")?.value || "encode";
        const type = $("etUrlType")?.value || "component";
        let result = "";
        try {
            if (mode === "encode") {
                result = type === "uri" ? encodeURI(source) : encodeURIComponent(source);
            } else {
                result = type === "uri" ? decodeURI(source) : decodeURIComponent(source);
            }
            setInputValue($("etUrlOutput"), result);
            showValue($("etUrlStatus"), mode === "encode" ? "Text encoded successfully." : "Text decoded successfully.");
        } catch (_) {
            setInputValue($("etUrlOutput"), "");
            showValue($("etUrlStatus"), "Could not decode this input. Check for incomplete or invalid percent-encoded characters.");
        }
    }

    function convertCsvJson() {
        const mode = $("etCsvJsonMode")?.value || "csvToJson";
        const delimiter = $("etCsvDelimiter")?.value || "auto";
        const source = $("etCsvJsonInput")?.value || "";
        if (!source.trim()) {
            showValue($("etCsvJsonStatus"), "Paste CSV or JSON input first.");
            setInputValue($("etCsvJsonOutput"), "");
            return;
        }
        try {
            const result = mode === "csvToJson"
                ? TOOLS.csvToJson(source, delimiter, $("etCsvHasHeaders")?.checked !== false, 2)
                : TOOLS.jsonToCsv(source, delimiter === "auto" ? "," : delimiter === "tab" ? "\t" : delimiter);
            setInputValue($("etCsvJsonOutput"), result);
            const lines = result ? result.split(/\r\n|\r|\n/u).length : 0;
            showValue($("etCsvJsonStatus"), mode === "csvToJson"
                ? "CSV converted to JSON successfully · " + lines + " JSON line(s)."
                : "JSON converted to CSV successfully · " + lines + " CSV row(s).");
        } catch (error) {
            showValue($("etCsvJsonOutput"), "");
            showValue($("etCsvJsonStatus"), error?.message || "The input could not be converted. Check its format and try again.");
        }
    }

    function bindTimestampTool() {
        ["etTimestampInput", "etTimestampUnit", "etTimestampZone"].forEach(id => {
            $(id)?.addEventListener("input", updateTimestampTool);
            $(id)?.addEventListener("change", updateTimestampTool);
        });
        $("etTimestampNow")?.addEventListener("click", () => {
            if ($("etTimestampInput")) $("etTimestampInput").value = String(Math.floor(Date.now() / 1000));
            if ($("etTimestampUnit")) $("etTimestampUnit").value = "auto";
            updateTimestampTool();
        });
        $("etTimestampClear")?.addEventListener("click", () => {
            if ($("etTimestampInput")) $("etTimestampInput").value = "";
            showValue($("etTimestampResult"), "Enter a timestamp");
            showValue($("etTimestampDetail"), "The date, UTC value and timestamp precision will appear here.");
            showValue($("etTimestampStatus"), "Timestamp input cleared.");
        });
        $("etTimestampConvertDate")?.addEventListener("click", convertDateToTimestamp);
    }

    function bindUrlTool() {
        $("etUrlConvert")?.addEventListener("click", convertUrl);
        ["etUrlMode", "etUrlType"].forEach(id => {
            $(id)?.addEventListener("change", convertUrl);
        });
        $("etUrlCopy")?.addEventListener("click", () =>
            copyText($("etUrlOutput")?.value || "", $("etUrlStatus"), "Result copied."));
        $("etUrlClear")?.addEventListener("click", () => {
            if ($("etUrlInput")) $("etUrlInput").value = "";
            if ($("etUrlOutput")) $("etUrlOutput").value = "";
            showValue($("etUrlStatus"), "Input and result cleared.");
        });
    }

    function bindCsvJsonTool() {
        $("etCsvJsonConvert")?.addEventListener("click", convertCsvJson);
        ["etCsvJsonMode", "etCsvDelimiter", "etCsvHasHeaders"].forEach(id => {
            $(id)?.addEventListener("change", () => {
                $("etCsvHasHeaders")?.closest(".et-field")?.toggleAttribute("hidden",
                    $("etCsvJsonMode")?.value !== "csvToJson");
                $("etCsvDelimiter")?.closest(".et-field")?.toggleAttribute("hidden",
                    $("etCsvJsonMode")?.value !== "csvToJson" && $("etCsvJsonMode")?.value !== "jsonToCsv");
            });
        });
        $("etCsvJsonCopy")?.addEventListener("click", () =>
            copyText($("etCsvJsonOutput")?.value || "", $("etCsvJsonStatus"), "Result copied."));
        $("etCsvJsonClear")?.addEventListener("click", () => {
            if ($("etCsvJsonInput")) $("etCsvJsonInput").value = "";
            if ($("etCsvJsonOutput")) $("etCsvJsonOutput").value = "";
            showValue($("etCsvJsonStatus"), "Input and result cleared.");
        });
    }


    let generatedQrPng = "";
    let generatedQrSvg = "";
    let imageBitmap = null;
    let imageOutputUrl = "";
    let pdfOutputUrl = "";
    let pdfLibraryPromise = null;

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        anchor.style.display = "none";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function downloadDataUrl(dataUrl, filename) {
        const anchor = document.createElement("a");
        anchor.href = dataUrl;
        anchor.download = filename;
        anchor.style.display = "none";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
    }

    function qrEscapeWifi(value) {
        return String(value || "").replace(/([\\;,:"])/g, "\\$1");
    }



    function buildQrPayload() {
        const mode = $("etQrType")?.value || "text";
        if (mode === "wifi") {
            const ssid = $("etQrWifiSsid")?.value || "";
            const security = $("etQrWifiSecurity")?.value || "WPA";
            const password = $("etQrWifiPassword")?.value || "";
            if (!ssid.trim()) throw new Error("Enter the Wi-Fi network name (SSID).");
            if (security !== "nopass" && !password) throw new Error("Enter the Wi-Fi password or choose an open network.");
            const hidden = $("etQrWifiHidden")?.checked === true;
            return "WIFI:T:" + security + ";S:" + qrEscapeWifi(ssid) +
                (security === "nopass" ? "" : ";P:" + qrEscapeWifi(password)) +
                ";H:" + (hidden ? "true" : "false") + ";;";
        }
        if (mode === "email") {
            const email = ($("etQrEmail")?.value || "").trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
            const params = new URLSearchParams();
            const subject = $("etQrEmailSubject")?.value || "";
            const body = $("etQrEmailBody")?.value || "";
            if (subject) params.set("subject", subject);
            if (body) params.set("body", body);
            return "mailto:" + email + (params.size ? "?" + params.toString() : "");
        }
        if (mode === "phone") {
            const phone = ($("etQrPhone")?.value || "").trim();
            if (!/^\+?[\d\s().-]{5,24}$/.test(phone)) throw new Error("Enter a valid phone number.");
            return "tel:" + phone.replace(/[\s().-]/g, "");
        }
        if (mode === "contact") {
            return TOOLS.buildVCardContact({
                name: $("etQrContactName")?.value || "",
                organization: $("etQrContactOrganization")?.value || "",
                phone: $("etQrContactPhone")?.value || "",
                email: $("etQrContactEmail")?.value || "",
                website: $("etQrContactWebsite")?.value || ""
            });
        }
        const text = $("etQrText")?.value || "";
        if (!text.trim()) throw new Error("Enter text or a URL to create a QR code.");
        return text;
    }

    function updateQrMode() {
        const mode = $("etQrType")?.value || "text";
        $("etQrTextWrap")?.toggleAttribute("hidden", mode !== "text");
        $("etQrWifiWrap")?.toggleAttribute("hidden", mode !== "wifi");
        $("etQrEmailWrap")?.toggleAttribute("hidden", mode !== "email");
        $("etQrPhoneWrap")?.toggleAttribute("hidden", mode !== "phone");
        $("etQrContactWrap")?.toggleAttribute("hidden", mode !== "contact");
        $("etQrWifiPasswordWrap")?.toggleAttribute("hidden", $("etQrWifiSecurity")?.value === "nopass");
    }

    function generateQrCode() {
        const status = $("etQrStatus");
        const image = $("etQrImage");
        try {
            if (typeof window.qrcode !== "function") throw new Error("The QR generator could not be loaded. Refresh the page and try again.");
            const payload = buildQrPayload();
            if (payload.length > 2800) throw new Error("This content is too long for this QR tool. Shorten it and try again.");
            const qr = window.qrcode(0, "M");
            qr.addData(payload);
            qr.make();
            const moduleCount = qr.getModuleCount();
            const requested = Number($("etQrSize")?.value || 512);
            const cellSize = Math.max(3, Math.floor(requested / (moduleCount + 8)));
            const margin = 4;
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = (moduleCount + margin * 2) * cellSize;
            const context = canvas.getContext("2d");
            if (!context) throw new Error("Canvas is not available in this browser.");
            context.fillStyle = "#ffffff";
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.fillStyle = "#000000";
            for (let row = 0; row < moduleCount; row += 1) {
                for (let column = 0; column < moduleCount; column += 1) {
                    if (qr.isDark(row, column)) {
                        context.fillRect((column + margin) * cellSize, (row + margin) * cellSize, cellSize, cellSize);
                    }
                }
            }
            generatedQrPng = canvas.toDataURL("image/png");
            generatedQrSvg = qr.createSvgTag({ cellSize: 8, margin, scalable: true });
            if (image) {
                image.src = generatedQrPng;
                image.alt = "Generated QR code";
                image.hidden = false;
            }
            $("etQrDownloads")?.toggleAttribute("hidden", false);
            showValue(status, "QR code ready · " + moduleCount + " × " + moduleCount + " modules · " + payload.length + " characters.");
        } catch (error) {
            generatedQrPng = "";
            generatedQrSvg = "";
            if (image) {
                image.removeAttribute("src");
                image.hidden = true;
            }
            $("etQrDownloads")?.toggleAttribute("hidden", true);
            showValue(status, error?.message || "The QR code could not be generated.");
        }
    }

    function bindQrTool() {
        $("etQrType")?.addEventListener("change", updateQrMode);
        $("etQrWifiSecurity")?.addEventListener("change", updateQrMode);
        $("etQrGenerate")?.addEventListener("click", generateQrCode);
        $("etQrDownloadPng")?.addEventListener("click", () => {
            if (generatedQrPng) downloadDataUrl(generatedQrPng, "worth-it-qr-code.png");
        });
        $("etQrDownloadSvg")?.addEventListener("click", () => {
            if (generatedQrSvg) downloadBlob(new Blob([generatedQrSvg], { type: "image/svg+xml;charset=utf-8" }), "worth-it-qr-code.svg");
        });
        updateQrMode();
    }

    function securePasswordOptions() {
        return {
            length: Number($("etPasswordLength")?.value || 20),
            lowercase: $("etPasswordLowercase")?.checked === true,
            uppercase: $("etPasswordUppercase")?.checked === true,
            numbers: $("etPasswordNumbers")?.checked === true,
            symbols: $("etPasswordSymbols")?.checked === true
        };
    }

    function generatePasswordFromForm() {
        const options = securePasswordOptions();
        try {
            const password = TOOLS.generatePassword(options, window.crypto);
            setInputValue($("etPasswordOutput"), password);
            const alphabetSize =
                (options.lowercase ? 25 : 0) +
                (options.uppercase ? 24 : 0) +
                (options.numbers ? 8 : 0) +
                (options.symbols ? 22 : 0);
            const entropy = Math.round(options.length * Math.log2(alphabetSize));
            const strength = entropy >= 100 ? "Very strong" : entropy >= 70 ? "Strong" : "Moderate";
            showValue($("etPasswordStatus"), strength + " · approximately " + entropy + " bits of entropy. Generated with the browser's cryptographic random-number generator.");
        } catch (error) {
            setInputValue($("etPasswordOutput"), "");
            showValue($("etPasswordStatus"), error?.message || "A secure password could not be generated.");
        }
    }

    function bindPasswordTool() {
        $("etPasswordGenerate")?.addEventListener("click", generatePasswordFromForm);
        $("etPasswordCopy")?.addEventListener("click", () => {
            const output = $("etPasswordOutput")?.value || "";
            if (!output) {
                showValue($("etPasswordStatus"), "Generate a password first.");
                return;
            }
            copyText(output, $("etPasswordStatus"), "Password copied to the clipboard.");
        });
        $("etPasswordLength")?.addEventListener("input", () =>
            showValue($("etPasswordLengthValue"), $("etPasswordLength")?.value || "20"));
        ["etPasswordLowercase", "etPasswordUppercase", "etPasswordNumbers", "etPasswordSymbols"].forEach(id => {
            $(id)?.addEventListener("change", () => {
                if (!["etPasswordLowercase", "etPasswordUppercase", "etPasswordNumbers", "etPasswordSymbols"]
                    .some(key => $(key)?.checked)) showValue($("etPasswordStatus"), "Choose at least one character type.");
            });
        });
    }

    function updateColorTool() {
        const hexInput = $("etColorHex")?.value || $("etColorPicker")?.value || "";
        const rgb = TOOLS.hexToRgb(hexInput);
        if (!rgb) {
            showValue($("etColorStatus"), "Enter a valid 3- or 6-digit HEX colour.");
            return;
        }
        const hex = TOOLS.rgbToHex(rgb);
        const hsl = TOOLS.rgbToHsl(rgb);
        if ($("etColorPicker")) $("etColorPicker").value = hex.toLowerCase();
        if ($("etColorHex")) $("etColorHex").value = hex;
        if ($("etColorPreview")) $("etColorPreview").style.backgroundColor = hex;
        showValue($("etColorRgb"), "rgb(" + rgb.r + ", " + rgb.g + ", " + rgb.b + ")");
        showValue($("etColorHsl"), "hsl(" + Math.round(hsl.h) + "°, " + Math.round(hsl.s) + "%, " + Math.round(hsl.l) + "%)");
        const palette = $("etColorPalette");
        if (palette) {
            palette.replaceChildren();
            TOOLS.colorPalette(hex).forEach(color => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "et-color-swatch";
                button.style.backgroundColor = color.hex;
                button.title = color.name + " · " + color.hex;
                button.setAttribute("aria-label", "Use " + color.name + " " + color.hex);
                const label = document.createElement("span");
                label.textContent = color.hex;
                button.appendChild(label);
                button.addEventListener("click", () => {
                    setInputValue($("etColorHex"), color.hex);
                    updateColorTool();
                });
                palette.appendChild(button);
            });
        }
        updateColorContrast();
        showValue($("etColorStatus"), "Colour values and harmony palette updated.");
    }

    function updateColorContrast() {
        const foreground = $("etColorForeground")?.value || "#000000";
        const background = $("etColorBackground")?.value || "#ffffff";
        const ratio = TOOLS.contrastRatio(foreground, background);
        if (ratio === null) {
            showValue($("etColorContrast"), "Enter valid foreground and background colours.");
            return;
        }
        const aa = ratio >= 4.5;
        const aaLarge = ratio >= 3;
        const aaa = ratio >= 7;
        showValue($("etColorContrast"), ratio.toFixed(2) + ":1 · " +
            (aa ? "WCAG AA normal text passes" : "WCAG AA normal text does not pass") + " · " +
            (aaLarge ? "large text passes" : "large text does not pass") + " · " +
            (aaa ? "WCAG AAA normal text passes" : "WCAG AAA normal text does not pass"));
    }

    function bindColorTool() {
        $("etColorPicker")?.addEventListener("input", () => {
            setInputValue($("etColorHex"), $("etColorPicker").value);
            updateColorTool();
        });
        $("etColorHex")?.addEventListener("change", updateColorTool);
        $("etColorHex")?.addEventListener("keydown", event => {
            if (event.key === "Enter") updateColorTool();
        });
        ["etColorForeground", "etColorBackground"].forEach(id => {
            $(id)?.addEventListener("input", updateColorContrast);
        });
        $("etColorCopy")?.addEventListener("click", () =>
            copyText($("etColorHex")?.value || "", $("etColorStatus"), "HEX colour copied."));
        updateColorTool();
    }

    async function loadSelectedImage() {
        const file = $("etImageInput")?.files?.[0];
        if (imageBitmap?.close) imageBitmap.close();
        imageBitmap = null;
        if (!file) {
            showValue($("etImageStatus"), "Choose an image to begin.");
            return;
        }
        const acceptedImage = /^image\/(png|jpeg|webp|gif)$/i.test(file.type) || /\.(png|jpe?g|webp|gif)$/i.test(file.name);
        if (!acceptedImage || file.size > 30 * 1024 * 1024) {
            showValue($("etImageStatus"), "Choose a PNG, JPG, WebP or GIF image up to 30 MB.");
            return;
        }
        try {
            if (typeof window.createImageBitmap !== "function") {
                throw new Error("This browser does not support local image editing. Try a recent version of Chrome, Edge, Firefox or Safari.");
            }
            imageBitmap = await window.createImageBitmap(file);
            if (!imageBitmap.width || !imageBitmap.height) throw new Error("The image dimensions could not be read.");
            if (imageBitmap.width * imageBitmap.height > 50000000) throw new Error("This image is too large to process safely (maximum 50 megapixels).");
            setInputValue($("etImageWidth"), String(imageBitmap.width));
            setInputValue($("etImageHeight"), String(imageBitmap.height));
            const sizeNote = imageBitmap.width + " × " + imageBitmap.height + " px · " + numberFormat.format(file.size / 1024) + " KB";
            showValue($("etImageOriginalInfo"), sizeNote);
            showValue($("etImageStatus"), "Image ready. Adjust the size or format, then convert.");
        } catch (error) {
            showValue($("etImageStatus"), error?.message || "This image could not be opened.");
        }
    }

    function bindImageTool() {
        let aspectRatio = 1;
        let lastQuarterTurn = false;
        const syncImageOrientation = () => {
            if (!imageBitmap) return;
            const quarterTurn = [90, 270].includes(Number($("etImageRotation")?.value || 0));
            if (quarterTurn !== lastQuarterTurn) {
                const width = $("etImageWidth"), height = $("etImageHeight");
                if (width && height) {
                    const oldWidth = width.value;
                    width.value = height.value;
                    height.value = oldWidth;
                }
                lastQuarterTurn = quarterTurn;
            }
            const width = Number($("etImageWidth")?.value);
            const height = Number($("etImageHeight")?.value);
            if (width > 0 && height > 0) aspectRatio = width / height;
        };
        $("etImageInput")?.addEventListener("change", async () => {
            await loadSelectedImage();
            if (imageBitmap) {
                const quarterTurn = [90, 270].includes(Number($("etImageRotation")?.value || 0));
                const width = quarterTurn ? imageBitmap.height : imageBitmap.width;
                const height = quarterTurn ? imageBitmap.width : imageBitmap.height;
                setInputValue($("etImageWidth"), String(width));
                setInputValue($("etImageHeight"), String(height));
                lastQuarterTurn = quarterTurn;
                aspectRatio = width / height;
            }
        });
        $("etImageRotation")?.addEventListener("change", syncImageOrientation);
        $("etImageWidth")?.addEventListener("input", () => {
            const width = Number($("etImageWidth")?.value);
            if ($("etImageKeepRatio")?.checked && width > 0 && aspectRatio > 0) {
                setInputValue($("etImageHeight"), String(Math.max(1, Math.round(width / aspectRatio))));
            }
        });
        $("etImageHeight")?.addEventListener("input", () => {
            const height = Number($("etImageHeight")?.value);
            if ($("etImageKeepRatio")?.checked && height > 0 && aspectRatio > 0) {
                setInputValue($("etImageWidth"), String(Math.max(1, Math.round(height * aspectRatio))));
            }
        });
        $("etImageConvert")?.addEventListener("click", async () => {
            const file = $("etImageInput")?.files?.[0];
            if (!file || !imageBitmap) {
                showValue($("etImageStatus"), "Choose a valid image first.");
                return;
            }
            const width = Number($("etImageWidth")?.value);
            const height = Number($("etImageHeight")?.value);
            if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
                width > 8192 || height > 8192 || width * height > 50000000) {
                showValue($("etImageStatus"), "Use dimensions from 1 to 8,192 pixels and no more than 50 megapixels.");
                return;
            }
            const format = $("etImageFormat")?.value || "image/webp";
            const quality = Math.max(0.4, Math.min(1, Number($("etImageQuality")?.value || 0.85)));
            const canvas = document.createElement("canvas");
            canvas.width = width;
            canvas.height = height;
            const context = canvas.getContext("2d");
            if (!context) {
                showValue($("etImageStatus"), "Canvas is not available in this browser.");
                return;
            }
            if (format === "image/jpeg") {
                context.fillStyle = "#ffffff";
                context.fillRect(0, 0, width, height);
            }
            const rotation = Number($("etImageRotation")?.value || 0);
            const quarterTurn = rotation === 90 || rotation === 270;
            const drawWidth = quarterTurn ? height : width;
            const drawHeight = quarterTurn ? width : height;
            context.save();
            context.translate(width / 2, height / 2);
            context.rotate(rotation * Math.PI / 180);
            context.scale(
                $("etImageFlipHorizontal")?.checked ? -1 : 1,
                $("etImageFlipVertical")?.checked ? -1 : 1
            );
            context.drawImage(imageBitmap, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
            context.restore();
            try {
                const blob = await new Promise((resolve, reject) => {
                    canvas.toBlob(result => result ? resolve(result) : reject(new Error("This image format could not be created in your browser.")), format, quality);
                });
                if (imageOutputUrl) URL.revokeObjectURL(imageOutputUrl);
                imageOutputUrl = URL.createObjectURL(blob);
                const preview = $("etImagePreview");
                if (preview) {
                    preview.src = imageOutputUrl;
                    preview.hidden = false;
                }
                const extension = format === "image/jpeg" ? "jpg" : format === "image/png" ? "png" : "webp";
                const base = file.name.replace(/\.[^.]+$/, "").replace(/[^a-z0-9_-]+/gi, "-") || "image";
                const download = $("etImageDownload");
                if (download) {
                    download.href = imageOutputUrl;
                    download.download = base + "-converted." + extension;
                    download.hidden = false;
                }
                $("etImageResultWrap")?.toggleAttribute("hidden", false);
                showValue($("etImageResultInfo"), width + " × " + height + " px · " +
                    numberFormat.format(blob.size / 1024) + " KB · " +
                    (blob.size <= file.size ? "saved " : "increased ") +
                    Math.abs(Math.round((1 - blob.size / file.size) * 100)) + "% compared with the original");
                showValue($("etImageStatus"), "Image converted successfully. The original file has not been changed.");
            } catch (error) {
                showValue($("etImageStatus"), error?.message || "Image conversion failed.");
            }
        });
        $("etImageQuality")?.addEventListener("input", () =>
            showValue($("etImageQualityValue"), Math.round(Number($("etImageQuality")?.value || 0.85) * 100) + "%"));
    }

    function ensurePdfLibrary() {
        if (window.PDFLib?.PDFDocument) return Promise.resolve(window.PDFLib);
        if (pdfLibraryPromise) return pdfLibraryPromise;
        pdfLibraryPromise = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js";
            script.async = true;
            script.crossOrigin = "anonymous";
            script.referrerPolicy = "no-referrer";
            script.onload = () => {
                if (window.PDFLib?.PDFDocument) resolve(window.PDFLib);
                else {
                    pdfLibraryPromise = null;
                    reject(new Error("The PDF engine loaded without its expected API."));
                }
            };
            script.onerror = () => {
                pdfLibraryPromise = null;
                reject(new Error("The PDF engine could not be downloaded. Check your connection and try again."));
            };
            document.head.appendChild(script);
        });
        return pdfLibraryPromise;
    }

    function parsePdfPageRanges(value, pageCount) {
        return TOOLS.parsePageRanges(value, pageCount);
    }

    function parsePdfPageOrder(value, pageCount) {
        return TOOLS.parsePageOrder(value, pageCount);
    }

    function updatePdfMode() {
        const mode = $("etPdfMode")?.value || "merge";
        const usesPages = mode === "extract" || mode === "rotate" || mode === "reorder";
        $("etPdfPagesWrap")?.toggleAttribute("hidden", !usesPages);
        $("etPdfRotationWrap")?.toggleAttribute("hidden", mode !== "rotate");
        const hint = $("etPdfPagesHint");
        if (hint) hint.textContent = mode === "reorder"
            ? "Enter the exact new order, e.g. 3,1,2,4-6. Any page you omit will be removed. Duplicate pages are not allowed."
            : "Page numbers start at 1. Use ranges such as 1-3,5. Leave blank to use all pages.";
        showValue($("etPdfModeNote"), mode === "merge"
            ? "PDFs are combined in the order shown by the file picker."
            : mode === "extract"
                ? "Copy only the selected pages into a new PDF."
                : mode === "rotate"
                    ? "Choose pages to rotate, or leave blank to rotate every page."
                    : "Set a custom page order. Unlisted pages will not appear in the output PDF.");
    }

    function bindPdfTool() {
        $("etPdfMode")?.addEventListener("change", updatePdfMode);
        $("etPdfFiles")?.addEventListener("change", () => {
            const files = Array.from($("etPdfFiles")?.files || []);
            const total = files.reduce((sum, file) => sum + file.size, 0);
            showValue($("etPdfFileInfo"), files.length
                ? files.length + " PDF file(s) selected · " + numberFormat.format(total / 1024 / 1024) + " MB"
                : "No PDF files selected.");
        });
        $("etPdfProcess")?.addEventListener("click", async () => {
            const files = Array.from($("etPdfFiles")?.files || []);
            const mode = $("etPdfMode")?.value || "merge";
            if (!files.length) {
                showValue($("etPdfStatus"), "Choose one or more PDF files first.");
                return;
            }
            if (files.some(file => file.type !== "application/pdf" && !/\.pdf$/i.test(file.name))) {
                showValue($("etPdfStatus"), "Only PDF files are supported.");
                return;
            }
            if (files.reduce((sum, file) => sum + file.size, 0) > 120 * 1024 * 1024) {
                showValue($("etPdfStatus"), "The combined PDF input is larger than the 120 MB limit.");
                return;
            }
            if (mode === "merge" && files.length < 2) {
                showValue($("etPdfStatus"), "Select at least two PDFs to merge.");
                return;
            }
            if (mode !== "merge" && files.length !== 1) {
                showValue($("etPdfStatus"), "Select exactly one PDF for page extraction, rotation or reordering.");
                return;
            }
            const button = $("etPdfProcess");
            if (button) button.disabled = true;
            showValue($("etPdfStatus"), "Preparing the PDF engine and processing your files locally…");
            try {
                const PDFLib = await ensurePdfLibrary();
                const output = await PDFLib.PDFDocument.create();
                let outputName = "worth-it-pdf-toolkit.pdf";
                let selectedPageCount = 0;
                if (mode === "merge") {
                    for (const file of files) {
                        const source = await PDFLib.PDFDocument.load(await file.arrayBuffer());
                        const copied = await output.copyPages(source, source.getPageIndices());
                        copied.forEach(page => output.addPage(page));
                    }
                    outputName = "worth-it-merged.pdf";
                } else {
                    const source = await PDFLib.PDFDocument.load(await files[0].arrayBuffer());
                    const pageCount = source.getPageCount();
                    const selected = mode === "reorder"
                        ? parsePdfPageOrder($("etPdfPages")?.value, pageCount)
                        : parsePdfPageRanges($("etPdfPages")?.value, pageCount);
                    selectedPageCount = selected.length;
                    if (mode === "extract") {
                        const copied = await output.copyPages(source, selected);
                        copied.forEach(page => output.addPage(page));
                        outputName = "worth-it-extracted-pages.pdf";
                    } else if (mode === "rotate") {
                        const rotation = Number($("etPdfRotation")?.value || 90);
                        selected.forEach(index => {
                            const page = source.getPage(index);
                            page.setRotation(PDFLib.degrees(((page.getRotation().angle || 0) + rotation) % 360));
                        });
                        const copied = await output.copyPages(source, source.getPageIndices());
                        copied.forEach(page => output.addPage(page));
                        outputName = "worth-it-rotated.pdf";
                    } else if (mode === "reorder") {
                        const copied = await output.copyPages(source, selected);
                        copied.forEach(page => output.addPage(page));
                        outputName = "worth-it-reordered.pdf";
                    }
                }
                const bytes = await output.save();
                const blob = new Blob([bytes], { type: "application/pdf" });
                if (pdfOutputUrl) URL.revokeObjectURL(pdfOutputUrl);
                pdfOutputUrl = URL.createObjectURL(blob);
                const link = $("etPdfDownload");
                if (link) {
                    link.href = pdfOutputUrl;
                    link.download = outputName;
                    link.hidden = false;
                }
                const resultInfo = $("etPdfResultInfo");
                showValue(resultInfo, "Ready to download · " + numberFormat.format(blob.size / 1024) + " KB.");
                $("etPdfResultWrap")?.toggleAttribute("hidden", false);
                showValue($("etPdfStatus"), mode === "merge"
                    ? files.length + " PDF files merged successfully."
                    : mode === "extract"
                        ? selectedPageCount + " page(s) extracted successfully."
                        : mode === "rotate"
                            ? selectedPageCount + " page(s) rotated successfully."
                            : selectedPageCount + " page(s) reordered successfully; unlisted pages were removed.");
            } catch (error) {
                showValue($("etPdfStatus"), error?.message || "The PDF could not be processed. It may be damaged or password-protected.");
            } finally {
                if (button) button.disabled = false;
            }
        });
        updatePdfMode();
    }

    function renderTextDiff() {
        const before = $("etDiffBefore")?.value || "";
        const after = $("etDiffAfter")?.value || "";
        try {
            const result = TOOLS.diffText(before, after, {
                ignoreWhitespace: $("etDiffIgnoreWhitespace")?.checked === true,
                ignoreCase: $("etDiffIgnoreCase")?.checked === true
            });
            const output = $("etDiffOutput");
            if (output) {
                output.replaceChildren();
                result.changes.forEach(change => {
                    const row = document.createElement("div");
                    row.className = "et-diff-line et-diff-" + change.type;
                    const marker = document.createElement("span");
                    marker.className = "et-diff-marker";
                    marker.textContent = change.type === "add" ? "+" : change.type === "remove" ? "−" : " ";
                    const text = document.createElement("code");
                    text.textContent = change.value || " ";
                    row.append(marker, text);
                    output.appendChild(row);
                });
            }
            showValue($("etDiffSummary"), "+" + result.added + " added · −" + result.removed +
                " removed · " + result.unchanged + " unchanged line(s).");
            showValue($("etDiffStatus"), "Comparison complete.");
        } catch (error) {
            $("etDiffOutput")?.replaceChildren();
            showValue($("etDiffSummary"), "");
            showValue($("etDiffStatus"), error?.message || "The text could not be compared.");
        }
    }

    function bindTextDiffTool() {
        $("etDiffCompare")?.addEventListener("click", renderTextDiff);
        $("etDiffSwap")?.addEventListener("click", () => {
            const before = $("etDiffBefore"), after = $("etDiffAfter");
            if (!before || !after) return;
            const value = before.value;
            before.value = after.value;
            after.value = value;
            renderTextDiff();
        });
        $("etDiffClear")?.addEventListener("click", () => {
            setInputValue($("etDiffBefore"), "");
            setInputValue($("etDiffAfter"), "");
            $("etDiffOutput")?.replaceChildren();
            showValue($("etDiffSummary"), "");
            showValue($("etDiffStatus"), "Both text fields cleared.");
        });
    }


    function formatToolNumber(value){return Number.isFinite(value)?numberFormat.format(value):"—";}
    function updatePercentageTool(){const mode=$("etPercentMode")?.value||"of",first=$("etPercentFirst")?.value??"",second=$("etPercentSecond")?.value??"";if($("etPercentFirstLabel"))$("etPercentFirstLabel").textContent=mode==="change"?"Original value":mode==="discount"?"Original price":"Value";if($("etPercentSecondLabel"))$("etPercentSecondLabel").textContent=mode==="change"?"New value":"Percentage (%)";if(mode==="of"){const n=TOOLS.calculatePercentageOf(first,second);showValue($("etPercentResult"),n===null?"Enter valid values":formatToolNumber(n));showValue($("etPercentDetail"),n===null?"Enter a value and a percentage.":second+"% of "+first+" is "+formatToolNumber(n)+".");}else if(mode==="discount"){const n=TOOLS.calculateDiscount(first,second);showValue($("etPercentResult"),n===null?"Check the price and discount":formatToolNumber(n.finalPrice));showValue($("etPercentDetail"),n===null?"Use a non-negative price and a discount from 0% to 100%.":"You save "+formatToolNumber(n.discountAmount)+" ("+n.discountPercent+"%).");}else{const n=TOOLS.calculatePercentageChange(first,second);showValue($("etPercentResult"),n===null?"Enter valid non-zero original value":(n.percentage>0?"+":"")+formatToolNumber(n.percentage)+"%");showValue($("etPercentDetail"),n===null?"The original value must be non-zero.":"Change: "+(n.change>0?"+":"")+formatToolNumber(n.change)+" · "+n.direction+".");}}
    function bindPercentageTool(){["etPercentMode","etPercentFirst","etPercentSecond"].forEach(id=>{$(id)?.addEventListener("input",updatePercentageTool);$(id)?.addEventListener("change",updatePercentageTool);});updatePercentageTool();}
    const UNIT_PRICE_OPTIONS={weight:[{value:"g",label:"Grams (g)"},{value:"kg",label:"Kilograms (kg)"}],volume:[{value:"ml",label:"Millilitres (ml)"},{value:"l",label:"Litres (L)"}],count:[{value:"item",label:"Items"}]};
    function refreshUnitPriceUnits(){const category=$("etCompareCategory")?.value||"weight",opts=UNIT_PRICE_OPTIONS[category]||UNIT_PRICE_OPTIONS.weight,a=$("etCompareUnitA"),b=$("etCompareUnitB"),av=a?.value,bv=b?.value,fallback=category==="weight"?"g":category==="volume"?"ml":"item";setOptions(a,opts,opts.some(o=>o.value===av)?av:fallback);setOptions(b,opts,opts.some(o=>o.value===bv)?bv:fallback);showValue($("etCompareUnitLabel"),category==="weight"?"per kilogram":category==="volume"?"per litre":"per item");updateUnitPriceComparison();}
    function updateUnitPriceComparison(){const n=TOOLS.compareUnitPrices($("etComparePriceA")?.value,$("etCompareQuantityA")?.value,$("etCompareUnitA")?.value,$("etComparePriceB")?.value,$("etCompareQuantityB")?.value,$("etCompareUnitB")?.value);if(!n){showValue($("etComparePerA"),"—");showValue($("etComparePerB"),"—");showValue($("etCompareStatus"),"Enter two non-negative prices and positive quantities in the same measurement category.");return;}showValue($("etComparePerA"),formatToolNumber(n.perUnitA)+" / "+n.unitLabel);showValue($("etComparePerB"),formatToolNumber(n.perUnitB)+" / "+n.unitLabel);showValue($("etCompareStatus"),n.winner==="tie"?"Both options have the same unit price.":"Option "+n.winner.toUpperCase()+" is better value by "+formatToolNumber(n.difference)+" per "+n.unitLabel+" ("+formatToolNumber(n.savingsPercent)+"% lower).");}
    function bindUnitPriceComparator(){$("etCompareCategory")?.addEventListener("change",refreshUnitPriceUnits);["etComparePriceA","etCompareQuantityA","etComparePriceB","etCompareQuantityB","etCompareUnitA","etCompareUnitB"].forEach(id=>{$(id)?.addEventListener("input",updateUnitPriceComparison);$(id)?.addEventListener("change",updateUnitPriceComparison);});refreshUnitPriceUnits();}
    function bindStopwatchCountdown(){const modeSelect=$("etTimerMode"),display=$("etTimerDisplay"),fields=$("etTimerCountdownFields"),startBtn=$("etTimerStart"),pauseBtn=$("etTimerPause"),lapBtn=$("etTimerLap"),status=$("etTimerStatus"),lapList=$("etTimerLaps");if(!display||!startBtn||!pauseBtn||typeof window.setInterval!=="function")return;let mode=modeSelect?.value==="countdown"?"countdown":"stopwatch",running=false,interval=null,startAt=0,elapsed=0,deadline=0,remaining=0,priorLap=0;const laps=[];function stop(){if(interval!==null)window.clearInterval(interval);interval=null;running=false;}function stopwatchMs(){return elapsed+(running?Math.max(0,Date.now()-startAt):0);}function alertEnd(){try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;const audio=new Audio(),osc=audio.createOscillator(),gain=audio.createGain();osc.frequency.value=880;gain.gain.value=.08;osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+.28);osc.onended=()=>audio.close();}catch(_){}}function renderLaps(){if(!lapList)return;lapList.replaceChildren();laps.forEach((lap,i)=>{const li=document.createElement("li");li.textContent="Lap "+(i+1)+" · "+lap;lapList.appendChild(li);});}function render(){showValue(display,TOOLS.formatTimerDuration(mode==="stopwatch"?stopwatchMs():remaining));startBtn.disabled=running;pauseBtn.disabled=!running;if(lapBtn)lapBtn.disabled=mode!=="stopwatch"||!running;}function reset(){stop();elapsed=0;priorLap=0;remaining=mode==="countdown"?(TOOLS.countdownDurationMs($("etTimerMinutes")?.value,$("etTimerSeconds")?.value)||0):0;laps.length=0;renderLaps();showValue(status,mode==="countdown"&&remaining===0?"Set a countdown longer than zero seconds.":"Ready.");render();}function tick(){if(!running)return;if(mode==="stopwatch"){render();return;}remaining=Math.max(0,deadline-Date.now());if(remaining<=0){stop();showValue(status,"Countdown complete.");alertEnd();}render();}function start(){if(running)return;if(mode==="countdown"&&remaining<=0){remaining=TOOLS.countdownDurationMs($("etTimerMinutes")?.value,$("etTimerSeconds")?.value)||0;if(remaining<=0){showValue(status,"Enter a countdown longer than zero seconds.");render();return;}}if(mode==="countdown")deadline=Date.now()+remaining;else startAt=Date.now();running=true;showValue(status,mode==="countdown"?"Countdown running.":"Stopwatch running.");interval=window.setInterval(tick,50);render();}function pause(){if(!running)return;if(mode==="stopwatch")elapsed=stopwatchMs();else remaining=Math.max(0,deadline-Date.now());stop();showValue(status,"Paused.");render();}startBtn.addEventListener("click",start);pauseBtn.addEventListener("click",pause);$("etTimerReset")?.addEventListener("click",reset);lapBtn?.addEventListener("click",()=>{if(mode!=="stopwatch"||!running)return;const now=stopwatchMs();laps.unshift(TOOLS.formatTimerDuration(now-priorLap));priorLap=now;renderLaps();});modeSelect?.addEventListener("change",()=>{mode=modeSelect.value==="countdown"?"countdown":"stopwatch";if(fields)fields.hidden=mode!=="countdown";reset();});["etTimerMinutes","etTimerSeconds"].forEach(id=>$(id)?.addEventListener("input",()=>{if(!running&&mode==="countdown")reset();}));if(fields)fields.hidden=mode!=="countdown";reset();}
    function updateAspectRatioTool(){const n=TOOLS.calculateAspectRatio($("etAspectWidth")?.value,$("etAspectHeight")?.value,$("etAspectTargetWidth")?.value);showValue($("etAspectRatioResult"),n?n.ratio:"Enter valid dimensions");showValue($("etAspectHeightResult"),n?formatToolNumber(n.targetHeight)+" px":"—");showValue($("etAspectStatus"),n?"A "+n.width+" × "+n.height+" image keeps the same proportions at the selected width.":"Width, height and target width must be positive numbers.");}
    function bindAspectRatioTool(){const presets={"16:9":[16,9],"9:16":[9,16],"1:1":[1,1],"4:3":[4,3],"3:2":[3,2],"21:9":[21,9]};$("etAspectPreset")?.addEventListener("change",()=>{const ratio=presets[$("etAspectPreset").value];if(ratio){const width=Math.max(1,Number($("etAspectWidth")?.value)||1920);setInputValue($("etAspectWidth"),String(width));setInputValue($("etAspectHeight"),String(Math.round(width*ratio[1]/ratio[0])));}updateAspectRatioTool();});["etAspectWidth","etAspectHeight","etAspectTargetWidth"].forEach(id=>$(id)?.addEventListener("input",updateAspectRatioTool));updateAspectRatioTool();}
    function appendMarkdownInline(parent,source){const pattern=/(\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*[^*]+\*\*|~~[^~]+~~|\x60[^\x60]+\x60|\*[^*]+\*)/g;const appendText=value=>{const node=typeof document.createTextNode==="function"?document.createTextNode(value):document.createElement("span");if(node.nodeType===undefined)node.textContent=value;parent.appendChild(node);};String(source).split(pattern).filter(v=>v!=="").forEach(piece=>{if(piece.startsWith("**")&&piece.endsWith("**")){const el=document.createElement("strong");el.textContent=piece.slice(2,-2);parent.appendChild(el);}else if(piece.startsWith("~~")&&piece.endsWith("~~")){const el=document.createElement("s");el.textContent=piece.slice(2,-2);parent.appendChild(el);}else if(piece.charAt(0)==="\x60"&&piece.charAt(piece.length-1)==="\x60"){const el=document.createElement("code");el.textContent=piece.slice(1,-1);parent.appendChild(el);}else if(piece.startsWith("*")&&piece.endsWith("*")&&piece.length>2){const el=document.createElement("em");el.textContent=piece.slice(1,-1);parent.appendChild(el);}else if(piece.startsWith("[")&&piece.includes("](")){const m=piece.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);if(m){try{const url=new URL(m[2]);if(url.protocol==="https:"||url.protocol==="http:"){const a=document.createElement("a");a.textContent=m[1];a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";parent.appendChild(a);return;}}catch(_){}}appendText(piece);}else appendText(piece);});}
    function renderMarkdownPreview(source,container){if(!container)return;container.replaceChildren();const text=String(source||"").replace(/\r\n?/g,"\n"),lines=text.split("\n"),fence=String.fromCharCode(96).repeat(3);let i=0;const special=line=>{const s=line.trim();return!s||s.startsWith(fence)||/^#{1,4}\s+/.test(s)||/^>\s?/.test(s)||/^[-*+]\s+/.test(s)||/^\d+\.\s+/.test(s);};while(i<lines.length){const s=lines[i].trim();if(!s){i++;continue;}if(s.startsWith(fence)){i++;const codeLines=[];while(i<lines.length&&!lines[i].trim().startsWith(fence))codeLines.push(lines[i++]);if(i<lines.length)i++;const pre=document.createElement("pre"),code=document.createElement("code");code.textContent=codeLines.join("\n");pre.appendChild(code);container.appendChild(pre);continue;}const heading=s.match(/^(#{1,4})\s+(.*)$/);if(heading){const el=document.createElement("h"+(heading[1].length+1));appendMarkdownInline(el,heading[2]);container.appendChild(el);i++;continue;}if(/^>\s?/.test(s)){const quote=document.createElement("blockquote");while(i<lines.length&&/^>\s?/.test(lines[i].trim())){const p=document.createElement("p");appendMarkdownInline(p,lines[i++].trim().replace(/^>\s?/,""));quote.appendChild(p);}container.appendChild(quote);continue;}if(/^[-*+]\s+/.test(s)||/^\d+\.\s+/.test(s)){const ordered=/^\d+\.\s+/.test(s),list=document.createElement(ordered?"ol":"ul"),re=ordered?/^\d+\.\s+/:/^[-*+]\s+/;while(i<lines.length&&re.test(lines[i].trim())){const li=document.createElement("li");appendMarkdownInline(li,lines[i++].trim().replace(re,""));list.appendChild(li);}container.appendChild(list);continue;}const paragraph=[];while(i<lines.length&&!special(lines[i]))paragraph.push(lines[i++].trim());const p=document.createElement("p");appendMarkdownInline(p,paragraph.join(" "));container.appendChild(p);}if(!text.trim()){const p=document.createElement("p");p.className="et-inline-note";p.textContent="Your formatted Markdown preview will appear here.";container.appendChild(p);}}
    function bindMarkdownPreviewer(){const input=$("etMarkdownInput"),preview=$("etMarkdownPreview");if(!input||!preview)return;input.addEventListener("input",()=>renderMarkdownPreview(input.value,preview));renderMarkdownPreview(input.value,preview);}
    function bindRandomListPicker(){const input=$("etRandomItems"),count=$("etRandomCount"),avoid=$("etRandomAvoidRepeats"),output=$("etRandomResults"),status=$("etRandomStatus");if(!input||!output)return;let prior=[];$("etRandomPick")?.addEventListener("click",()=>{const n=TOOLS.pickRandomItems(input.value,count?.value,{avoidRepeats:avoid?.checked===true,previousItems:prior});if(!n.picked.length){showValue(status,n.sourceCount?"Every item has already been picked. Reset the selection to start again.":"Add at least one non-empty item, with one item per line.");return;}if(avoid?.checked)prior=prior.concat(n.picked);output.replaceChildren();n.picked.forEach(item=>{const li=document.createElement("li");li.textContent=item;output.appendChild(li);});showValue(status,"Picked "+n.picked.length+" of "+n.sourceCount+" unique items. "+n.remainingCount+" remain in the current pool.");});$("etRandomShuffle")?.addEventListener("click",()=>{const items=TOOLS.shuffleListItems(input.value);setInputValue(input,items.join("\n"));showValue(status,items.length?"List shuffled.":"Add at least one item to shuffle.");});$("etRandomReset")?.addEventListener("click",()=>{prior=[];output.replaceChildren();showValue(status,"Previous picks cleared.");});}

    function bindExtraTools() {
        bindQrTool(); bindPasswordTool(); bindColorTool(); bindImageTool(); bindPdfTool(); bindTextDiffTool();
        bindPercentageTool(); bindUnitPriceComparator(); bindStopwatchCountdown();
        bindAspectRatioTool(); bindMarkdownPreviewer(); bindRandomListPicker();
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

        ["etDateMode", "etDateStart", "etDateEnd", "etDateAmount", "etDateCountdown",
            "etDateExcludeWeekends", "etDateExcludeHolidays", "etHolidayDates"].forEach(id => {
            $(id)?.addEventListener("input", updateDateTool);
            $(id)?.addEventListener("change", updateDateTool);
        });

        ["etTimeInput", "etTimeFrom", "etTimeTo", "etTimeCity3", "etTimeCity4", "etTimeCompareCount"].forEach(id => {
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

        bindTextToolkit();
        bindJsonToolkit();
        bindTimestampTool();
        bindUrlTool();
        bindCsvJsonTool();
        bindExtraTools();
    }

    function openToolPage(sectionId) {
        const section = $(sectionId);
        if (!section) return;
        const routeEntry = Object.entries(toolRoutes).find(([, id]) => id === sectionId);
        const targetPath = routeEntry ? toolPaths[routeEntry[0]] : null;
        if (targetPath && window.location && window.history && typeof window.history.pushState === "function" &&
            window.location.pathname !== targetPath) {
            const previousPath = window.location.pathname + window.location.search + window.location.hash;
            const previousState = window.history.state && typeof window.history.state === "object"
                ? window.history.state
                : {};
            window.history.pushState({
                ...previousState,
                worthItRoute: true,
                worthItRoutePath: targetPath,
                worthItRoutePrevious: previousPath
            }, "", targetPath);
        }
        document.documentElement.classList.remove("settings-open");
        if ($("settingsPanel")) $("settingsPanel").style.display = "none";
        if ($("settingsPage")) $("settingsPage").style.display = "none";
        if ($("homePage")) $("homePage").style.display = "none";
        document.querySelectorAll("#app > section").forEach(node => {
            node.style.display = node === section ? "block" : "none";
        });
        document.querySelectorAll("#app .app").forEach(node => {
            node.classList.remove("active");
            node.style.display = "none";
        });
        if ($("ugcDetailSection")) $("ugcDetailSection").hidden = true;
        if (typeof window.hideWorthItProfileSection === "function") window.hideWorthItProfileSection();
        if (typeof window.hideWaterLevelsSection === "function") window.hideWaterLevelsSection();
        if (typeof window.hideShipTrackingSection === "function") window.hideShipTrackingSection();
        if (typeof window.closeMoreMenu === "function") window.closeMoreMenu();
        const navLinks = $("navLinks");
        if (navLinks && typeof window.closeNavMenuUnlessPreserved === "function") {
            window.closeNavMenuUnlessPreserved(navLinks);
        }
        document.documentElement.style.overflowY = "auto";
        document.body.style.overflowY = "auto";
        window.scrollTo({ top: 0, behavior: "auto" });
    }

    function hideEverydayToolsSection() {
        document.querySelectorAll("#app > .et-tool-page").forEach(section => {
            section.style.display = "none";
        });
    }

    const toolRoutes = {
        openTimeZoneTool: "timeZoneToolSection",
        openDateCalculator: "dateCalculatorSection",
        openTextToolkit: "textToolkitSection",
        openUnitConverter: "unitConverterSection",
        openJsonToolkit: "jsonToolkitSection",
        openTimestampConverter: "timestampConverterSection",
        openUrlEncoder: "urlEncoderSection",
        openCsvJsonConverter: "csvJsonConverterSection",
        openQrCodeGenerator: "qrCodeGeneratorSection",
        openImageToolbox: "imageToolboxSection",
        openPasswordGenerator: "passwordGeneratorSection",
        openPdfToolkit: "pdfToolkitSection",
        openColorToolkit: "colorToolkitSection",
        openTextDiffChecker: "textDiffCheckerSection",
        openPercentageDiscountCalculator: "percentageDiscountToolSection",
        openUnitPriceComparator: "unitPriceComparatorSection",
        openStopwatchCountdown: "stopwatchCountdownSection",
        openAspectRatioCalculator: "aspectRatioCalculatorSection",
        openMarkdownPreviewer: "markdownPreviewerSection",
        openRandomListPicker: "randomListPickerSection",
        openBarcodeGenerator: "barcodeGeneratorSection",
        openUuidGenerator: "uuidGeneratorSection",
        openSha256Tool: "sha256ChecksumSection",
        openXmlFormatter: "xmlFormatterSection",
        openYamlJsonConverter: "yamlJsonConverterSection",
        openHtmlEntityEncoder: "htmlEntityEncoderSection",
        openCssGradientGenerator: "cssGradientGeneratorSection",
        openCssShadowGenerator: "cssShadowGeneratorSection",
        openBarcodeScanner: "barcodeScannerSection",
        openFaviconGenerator: "faviconGeneratorSection"
    };
    const toolPaths = {
        openTimeZoneTool: "/tools/time-zone-converter",
        openDateCalculator: "/tools/date-calculator",
        openTextToolkit: "/tools/text-toolkit",
        openUnitConverter: "/tools/unit-converter",
        openJsonToolkit: "/tools/json-toolkit",
        openTimestampConverter: "/tools/timestamp-converter",
        openUrlEncoder: "/tools/url-encoder-decoder",
        openCsvJsonConverter: "/tools/csv-json-converter",
        openQrCodeGenerator: "/tools/qr-code-generator",
        openImageToolbox: "/tools/image-toolbox",
        openPasswordGenerator: "/tools/password-generator",
        openPdfToolkit: "/tools/pdf-toolkit",
        openColorToolkit: "/tools/color-toolkit",
        openTextDiffChecker: "/tools/text-diff-checker",
        openPercentageDiscountCalculator: "/tools/percentage-discount-calculator",
        openUnitPriceComparator: "/tools/unit-price-comparator",
        openStopwatchCountdown: "/tools/stopwatch-countdown-timer",
        openAspectRatioCalculator: "/tools/aspect-ratio-calculator",
        openMarkdownPreviewer: "/tools/markdown-previewer",
        openRandomListPicker: "/tools/random-list-picker",
        openBarcodeGenerator: "/tools/barcode-generator",
        openUuidGenerator: "/tools/uuid-generator",
        openSha256Tool: "/tools/sha-256-checksum-tool",
        openXmlFormatter: "/tools/xml-formatter-validator",
        openYamlJsonConverter: "/tools/yaml-json-converter",
        openHtmlEntityEncoder: "/tools/html-entity-encoder",
        openCssGradientGenerator: "/tools/css-gradient-generator",
        openCssShadowGenerator: "/tools/css-shadow-generator",
        openBarcodeScanner: "/tools/qr-barcode-scanner",
        openFaviconGenerator: "/tools/favicon-app-icon-generator"
    };


    Object.entries(toolRoutes).forEach(([name, sectionId]) => {
        window[name] = () => openToolPage(sectionId);
        const fromMenuName = name + "FromMenu";
        window[fromMenuName] = () => {
            if (typeof window.closeMoreMenu === "function") window.closeMoreMenu();
            window[name]();
        };
    });

    window.hideEverydayToolsSection = hideEverydayToolsSection;

    const today = new Date();
    if ($("etDateStart")) $("etDateStart").value = localDateValue(today);
    if ($("etDateEnd")) {
        const nextWeek = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
        $("etDateEnd").value = localDateValue(nextWeek);
    }
    if ($("etDateCountdown")) {
        const target = new Date(today.getTime() + 7 * 86400000);
        $("etDateCountdown").value = localDateTimeValue(target);
    }
    if ($("etTimeInput")) $("etTimeInput").value = localDateTimeValue(today);
    if ($("etTimestampDateTime")) $("etTimestampDateTime").value =
        localDateTimeValue(today) + ":" + String(today.getSeconds()).padStart(2, "0");

    refreshUnitOptions();
    populateTimeZones();
    populateTimestampZones();
    updateDateTool();
    updateTimeZoneResult();
    updateTextStats();
    updateTimestampTool();
    bind();
})();
