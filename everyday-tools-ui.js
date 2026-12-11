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
    }

    function openToolPage(sectionId) {
        const section = $(sectionId);
        if (!section) return;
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
        openCsvJsonConverter: "csvJsonConverterSection"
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
