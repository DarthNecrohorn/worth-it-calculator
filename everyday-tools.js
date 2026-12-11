/* Everyday Tools — small, privacy-friendly utilities that run entirely in the browser. */
(function (root) {
    "use strict";

    const DAY_MS = 86400000;
    const TIME_ZONE_PART_FORMATTERS = new Map();

    const UNIT_GROUPS = Object.freeze({
        length: {
            label: "Length",
            units: [
                ["mm","Millimetres","mm",0.001],["cm","Centimetres","cm",0.01],
                ["m","Metres","m",1],["km","Kilometres","km",1000],
                ["in","Inches","in",0.0254],["ft","Feet","ft",0.3048],
                ["yd","Yards","yd",0.9144],["mi","Miles","mi",1609.344]
            ]
        },
        mass: {
            label: "Weight / mass",
            units: [
                ["mg","Milligrams","mg",0.000001],["g","Grams","g",0.001],
                ["kg","Kilograms","kg",1],["t","Metric tonnes","t",1000],
                ["oz","Ounces","oz",0.028349523125],["lb","Pounds","lb",0.45359237]
            ]
        },
        temperature: {
            label: "Temperature",
            units: [
                ["c","Celsius","°C"],["f","Fahrenheit","°F"],["k","Kelvin","K"]
            ]
        },
        area: {
            label: "Area",
            units: [
                ["mm2","Square millimetres","mm²",0.000001],["cm2","Square centimetres","cm²",0.0001],
                ["m2","Square metres","m²",1],["km2","Square kilometres","km²",1000000],
                ["ha","Hectares","ha",10000],["ft2","Square feet","ft²",0.09290304],
                ["acre","Acres","ac",4046.8564224]
            ]
        },
        volume: {
            label: "Volume",
            units: [
                ["ml","Millilitres","ml",0.001],["l","Litres","L",1],
                ["m3","Cubic metres","m³",1000],["floz","US fluid ounces","fl oz",0.0295735295625],
                ["cup","US cups","cup",0.2365882365],["gal","US gallons","US gal",3.785411784],
                ["ukgal","Imperial gallons","Imp gal",4.54609]
            ]
        },
        speed: {
            label: "Speed",
            units: [
                ["ms","Metres per second","m/s",1],["kmh","Kilometres per hour","km/h",1/3.6],
                ["mph","Miles per hour","mph",0.44704],["kn","Knots","kn",0.514444444444]
            ]
        },
        digital: {
            label: "Digital storage",
            units: [
                ["b","Bytes","B",1],["kb","Kilobytes (decimal)","KB",1000],
                ["mb","Megabytes (decimal)","MB",1000000],["gb","Gigabytes (decimal)","GB",1000000000],
                ["tb","Terabytes (decimal)","TB",1000000000000],
                ["kib","Kibibytes (binary)","KiB",1024],["mib","Mebibytes (binary)","MiB",1048576],
                ["gib","Gibibytes (binary)","GiB",1073741824],["tib","Tebibytes (binary)","TiB",1099511627776]
            ]
        }
    });

    const TIME_ZONES = Object.freeze([
        ["UTC","UTC"],["Europe/London","London"],["Europe/Paris","Paris"],
        ["Europe/Berlin","Berlin"],["Europe/Istanbul","Istanbul"],["Europe/Belgrade","Belgrade"],
        ["America/New_York","New York"],["America/Chicago","Chicago"],
        ["America/Denver","Denver"],["America/Los_Angeles","Los Angeles"],
        ["America/Toronto","Toronto"],["America/Sao_Paulo","São Paulo"],
        ["Asia/Dubai","Dubai"],["Asia/Kolkata","New Delhi"],["Asia/Bangkok","Bangkok"],
        ["Asia/Singapore","Singapore"],["Asia/Tokyo","Tokyo"],["Asia/Seoul","Seoul"],
        ["Australia/Sydney","Sydney"],["Pacific/Auckland","Auckland"]
    ]);

    function finiteNumber(value) {
        if (typeof value === "string" && value.trim() === "") return null;
        const number = typeof value === "number" ? value : Number(String(value).trim());
        return Number.isFinite(number) ? number : null;
    }

    function roundResult(value) {
        if (!Number.isFinite(value)) return null;
        return Math.abs(value) < 1e-12 ? 0 : Number(value.toPrecision(12));
    }

    function temperatureToCelsius(value, unit) {
        if (unit === "f") return (value - 32) * 5 / 9;
        if (unit === "k") return value - 273.15;
        return value;
    }

    function celsiusToTemperature(value, unit) {
        if (unit === "f") return value * 9 / 5 + 32;
        if (unit === "k") return value + 273.15;
        return value;
    }

    function convertUnit(valueInput, category, fromId, toId) {
        const value = finiteNumber(valueInput);
        const group = UNIT_GROUPS[category];
        if (value === null || !group) return null;
        const from = group.units.find(unit => unit[0] === fromId);
        const to = group.units.find(unit => unit[0] === toId);
        if (!from || !to) return null;
        if (category === "temperature") {
            const celsius = temperatureToCelsius(value, fromId);
            if (celsius < -273.15) return null;
            return roundResult(celsiusToTemperature(celsius, toId));
        }
        return roundResult(value * from[3] / to[3]);
    }

    function parseDateOnly(value) {
        const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!match) return null;
        const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
        const stamp = Date.UTC(year, month - 1, day);
        const date = new Date(stamp);
        if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
        return stamp;
    }

    function formatDateOnly(stamp) {
        const date = new Date(stamp);
        return [
            String(date.getUTCFullYear()).padStart(4, "0"),
            String(date.getUTCMonth() + 1).padStart(2, "0"),
            String(date.getUTCDate()).padStart(2, "0")
        ].join("-");
    }

    function normalizeHolidaySet(holidays) {
        if (!Array.isArray(holidays)) return new Set();
        return new Set(holidays.filter(value => parseDateOnly(value) !== null));
    }

    function isIncludedDate(stamp, options, holidaySet) {
        const weekday = new Date(stamp).getUTCDay();
        if (options.excludeWeekends !== false && (weekday === 0 || weekday === 6)) return false;
        if (options.excludeHolidays !== false && holidaySet.has(formatDateOnly(stamp))) return false;
        return true;
    }

    function dateDifference(startInput, endInput, options = {}) {
        const start = parseDateOnly(startInput);
        const end = parseDateOnly(endInput);
        if (start === null || end === null) return null;
        const direction = end >= start ? 1 : -1;
        const earlier = Math.min(start, end);
        const later = Math.max(start, end);
        const calendarDays = Math.round((later - earlier) / DAY_MS);
        const holidaySet = normalizeHolidaySet(options.holidays);
        let workingDays = 0;
        for (let stamp = earlier + DAY_MS; stamp <= later; stamp += DAY_MS) {
            if (isIncludedDate(stamp, options, holidaySet)) workingDays += 1;
        }
        return {
            calendarDays,
            businessDays: workingDays,
            workingDays,
            weeks: Math.floor(calendarDays / 7),
            remainingDays: calendarDays % 7,
            direction
        };
    }

    function addCalendarDays(startInput, amountInput) {
        const start = parseDateOnly(startInput);
        const amount = finiteNumber(amountInput);
        if (start === null || amount === null || !Number.isInteger(amount) || Math.abs(amount) > 100000) return null;
        const date = new Date(start);
        date.setUTCDate(date.getUTCDate() + amount);
        return formatDateOnly(date.getTime());
    }

    function addWorkingDays(startInput, amountInput, options = {}) {
        const start = parseDateOnly(startInput);
        const amount = finiteNumber(amountInput);
        if (start === null || amount === null || !Number.isInteger(amount) || Math.abs(amount) > 100000) return null;
        if (amount === 0) return formatDateOnly(start);
        const holidaySet = normalizeHolidaySet(options.holidays);
        const direction = amount > 0 ? 1 : -1;
        let remaining = Math.abs(amount);
        let stamp = start;
        let attempts = 0;
        while (remaining > 0 && attempts < 700000) {
            stamp += direction * DAY_MS;
            attempts += 1;
            if (isIncludedDate(stamp, options, holidaySet)) remaining -= 1;
        }
        return remaining === 0 ? formatDateOnly(stamp) : null;
    }

    function countText(textInput) {
        const text = String(textInput == null ? "" : textInput);
        const trimmed = text.trim();
        const words = trimmed ? (trimmed.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) || []) : [];
        const lines = text ? text.split(/\r\n|\r|\n/).length : 0;
        const sentences = trimmed ? Math.max(1, (trimmed.match(/[.!?]+(?=\s|$)/g) || []).length) : 0;
        return {
            characters: Array.from(text).length,
            charactersNoSpaces: Array.from(text.replace(/\s/gu, "")).length,
            words: words.length,
            sentences,
            lines,
            readingMinutes: words.length ? Math.max(1, Math.ceil(words.length / 200)) : 0
        };
    }

    function transformText(textInput, action) {
        const text = String(textInput == null ? "" : textInput);
        if (action === "uppercase") return text.toLocaleUpperCase();
        if (action === "lowercase") return text.toLocaleLowerCase();
        if (action === "title") {
            return text.toLocaleLowerCase().replace(/(^|[\\s([{])([\\p{L}\\p{N}])/gu, (match, prefix, character) =>
                prefix + character.toLocaleUpperCase());
        }
        if (action === "clean") {
            return text.split(/\\r\\n|\\r|\\n/).map(line => line.replace(/[ \\t]+/g, " ").trim()).join("\\n").replace(/\\n{3,}/g, "\\n\\n").trim();
        }
        if (action === "duplicates") {
            const seen = new Set();
            return text.split(/\\r\\n|\\r|\\n/).filter(line => {
                const key = line.trim().toLocaleLowerCase();
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            }).join("\\n");
        }
        if (action === "sortAZ" || action === "sortZA") {
            const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
            return text.split(/\\r\\n|\\r|\\n/).sort((a, b) =>
                action === "sortZA" ? collator.compare(b, a) : collator.compare(a, b)).join("\\n");
        }
        if (action === "slug") {
            return text.normalize("NFD").replace(/\\p{M}/gu, "").toLocaleLowerCase()
                .replace(/[^\\p{L}\\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
        }
        return text;
    }

    function findReplaceText(textInput, searchInput, replacementInput, caseSensitive = false) {
        const text = String(textInput == null ? "" : textInput);
        const search = String(searchInput == null ? "" : searchInput);
        const replacement = String(replacementInput == null ? "" : replacementInput);
        if (!search) return { text, replacements: 0 };
        const escaped = Array.from(search, character => "\\^$.*+?()[]{}|".includes(character) ? "\\" + character : character).join("");
        const matcher = new RegExp(escaped, caseSensitive ? "gu" : "giu");
        let replacements = 0;
        const output = text.replace(matcher, () => {
            replacements += 1;
            return replacement;
        });
        return { text: output, replacements };
    }

    function dateTimeParts(date, timeZone) {
        let formatter = TIME_ZONE_PART_FORMATTERS.get(timeZone);
        if (!formatter) {
            formatter = new Intl.DateTimeFormat("en-GB", {
                timeZone,
                year: "numeric", month: "2-digit", day: "2-digit",
                hour: "2-digit", minute: "2-digit", second: "2-digit",
                hourCycle: "h23"
            });
            TIME_ZONE_PART_FORMATTERS.set(timeZone, formatter);
        }
        const parts = {};
        formatter.formatToParts(date).forEach(part => {
            if (part.type !== "literal") parts[part.type] = Number(part.value);
        });
        return parts;
    }

    function dateTimeStampFromParts(parts) {
        return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second || 0);
    }

    function localDateTimeToInstant(localValue, timeZone) {
        if (typeof Intl === "undefined" || typeof Intl.DateTimeFormat !== "function") return null;
        const match = String(localValue || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
        if (!match) return null;
        const wanted = {
            year: Number(match[1]), month: Number(match[2]), day: Number(match[3]),
            hour: Number(match[4]), minute: Number(match[5]), second: Number(match[6] || 0)
        };
        if (wanted.month < 1 || wanted.month > 12 || wanted.day < 1 || wanted.day > 31 ||
            wanted.hour > 23 || wanted.minute > 59 || wanted.second > 59) return null;
        const targetStamp = dateTimeStampFromParts(wanted);
        const checkDate = new Date(targetStamp);
        if (checkDate.getUTCFullYear() !== wanted.year || checkDate.getUTCMonth() + 1 !== wanted.month ||
            checkDate.getUTCDate() !== wanted.day) return null;
        try {
            const offsets = new Set();
            [-36, -12, 0, 12, 36].forEach(hours => {
                const sample = new Date(targetStamp + hours * 3600000);
                offsets.add(dateTimeStampFromParts(dateTimeParts(sample, timeZone)) - sample.getTime());
            });
            const matches = [];
            offsets.forEach(offset => {
                const candidate = new Date(targetStamp - offset);
                const parts = dateTimeParts(candidate, timeZone);
                if (parts.year === wanted.year && parts.month === wanted.month && parts.day === wanted.day &&
                    parts.hour === wanted.hour && parts.minute === wanted.minute && parts.second === wanted.second) {
                    matches.push(candidate);
                }
            });
            if (!matches.length) return null;
            // During the repeated hour at the end of daylight saving time, choose the earlier occurrence.
            return new Date(Math.min(...matches.map(date => date.getTime())));
        } catch (_) {
            return null;
        }
    }

    function getTimeZoneOffsetMinutes(date, timeZone) {
        if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return null;
        try {
            const parts = dateTimeParts(date, timeZone);
            const localAsUtc = dateTimeStampFromParts(parts);
            const instantToSecond = date.getTime() - date.getUTCMilliseconds();
            return Math.round((localAsUtc - instantToSecond) / 60000);
        } catch (_) {
            return null;
        }
    }

    function formatInTimeZone(date, timeZone) {
        try {
            return new Intl.DateTimeFormat("en-GB", {
                timeZone,
                day: "2-digit", month: "short", year: "numeric",
                hour: "2-digit", minute: "2-digit",
                timeZoneName: "short",
                hourCycle: "h23"
            }).format(date);
        } catch (_) {
            return null;
        }
    }

    root.WorthItEverydayTools = Object.freeze({
        UNIT_GROUPS,
        TIME_ZONES,
        convertUnit,
        dateDifference,
        addCalendarDays,
        addWorkingDays,
        isValidDateOnly: value => parseDateOnly(value) !== null,
        countText,
        transformText,
        findReplaceText,
        localDateTimeToInstant,
        getTimeZoneOffsetMinutes,
        formatInTimeZone
    });
})(window);