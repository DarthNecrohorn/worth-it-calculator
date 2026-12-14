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
            return text.toLocaleLowerCase().replace(/(^|[\s([{])([\p{L}\p{N}])/gu, (match, prefix, character) =>
                prefix + character.toLocaleUpperCase());
        }
        if (action === "clean") {
            return text.split(/\r\n|\r|\n/).map(line => line.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
        }
        if (action === "duplicates") {
            const seen = new Set();
            return text.split(/\r\n|\r|\n/).filter(line => {
                const key = line.trim().toLocaleLowerCase();
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            }).join("\n");
        }
        if (action === "sortAZ" || action === "sortZA") {
            const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
            return text.split(/\r\n|\r|\n/).sort((a, b) =>
                action === "sortZA" ? collator.compare(b, a) : collator.compare(a, b)).join("\n");
        }
        if (action === "slug") {
            return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase()
                .replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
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

    function detectCsvDelimiter(input) {
        const firstLine = String(input || "").replace(/^\uFEFF/, "").split(/\r\n|\r|\n/, 1)[0] || "";
        const candidates = [",", ";", "\t"];
        let best = ",";
        let bestCount = -1;
        for (const delimiter of candidates) {
            let quoted = false;
            let count = 0;
            for (let index = 0; index < firstLine.length; index += 1) {
                const character = firstLine[index];
                if (character === '"') {
                    if (quoted && firstLine[index + 1] === '"') index += 1;
                    else quoted = !quoted;
                } else if (!quoted && character === delimiter) {
                    count += 1;
                }
            }
            if (count > bestCount) {
                best = delimiter;
                bestCount = count;
            }
        }
        return best;
    }

    function parseCsv(input, delimiterInput = "auto") {
        const source = String(input == null ? "" : input).replace(/^\uFEFF/, "");
        let delimiter = delimiterInput === "auto" ? detectCsvDelimiter(source) : delimiterInput;
        if (delimiter === "tab") delimiter = "\t";
        if (![",", ";", "\t"].includes(delimiter)) throw new Error("Choose comma, semicolon or tab as the delimiter.");
        const rows = [];
        let row = [];
        let field = "";
        let quoted = false;
        let closedQuote = false;

        for (let index = 0; index < source.length; index += 1) {
            const character = source[index];
            if (quoted) {
                if (character === '"') {
                    if (source[index + 1] === '"') {
                        field += '"';
                        index += 1;
                    } else {
                        quoted = false;
                        closedQuote = true;
                    }
                } else {
                    field += character;
                }
                continue;
            }

            if (character === '"') {
                if (field.length !== 0 || closedQuote) throw new Error("Unexpected quote in CSV input near character " + (index + 1) + ".");
                quoted = true;
            } else if (character === delimiter) {
                row.push(field);
                field = "";
                closedQuote = false;
            } else if (character === "\n" || character === "\r") {
                row.push(field);
                rows.push(row);
                row = [];
                field = "";
                closedQuote = false;
                if (character === "\r" && source[index + 1] === "\n") index += 1;
            } else if (closedQuote) {
                if (!/\s/u.test(character)) throw new Error("Unexpected text after a closing quote near character " + (index + 1) + ".");
            } else {
                field += character;
            }
        }

        if (quoted) throw new Error("A quoted CSV field was not closed.");
        if (field.length || row.length || (source.length && !/[\r\n]$/u.test(source))) {
            row.push(field);
            rows.push(row);
        }
        while (rows.length && rows[rows.length - 1].every(value => value === "")) rows.pop();
        return { delimiter, rows };
    }

    function csvToJson(input, delimiter = "auto", hasHeaders = true, indent = 2) {
        const parsed = parseCsv(input, delimiter);
        if (!parsed.rows.length) return "[]";
        if (!hasHeaders) return JSON.stringify(parsed.rows, null, indent);
        const rawHeaders = parsed.rows[0];
        const seen = new Map();
        const headers = rawHeaders.map((value, index) => {
            const base = value.trim() || "column_" + (index + 1);
            const count = (seen.get(base) || 0) + 1;
            seen.set(base, count);
            return count === 1 ? base : base + "_" + count;
        });
        const records = parsed.rows.slice(1).map(values =>
            Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
        return JSON.stringify(records, null, indent);
    }

    function csvEscape(value, delimiter) {
        const text = value == null ? "" :
            (typeof value === "object" ? JSON.stringify(value) : String(value));
        return /["\r\n]/u.test(text) || text.includes(delimiter)
            ? '"' + text.replace(/"/g, '""') + '"'
            : text;
    }

    function jsonToCsv(input, delimiter = ",") {
        const parsed = typeof input === "string" ? JSON.parse(input) : input;
        if (!Array.isArray(parsed)) throw new Error("JSON to CSV requires an array of objects or arrays.");
        if (![",", ";", "\t"].includes(delimiter)) throw new Error("Choose comma, semicolon or tab as the delimiter.");
        if (!parsed.length) return "";
        let rows;
        if (parsed.every(item => item && typeof item === "object" && !Array.isArray(item))) {
            const headers = [...new Set(parsed.flatMap(item => Object.keys(item)))];
            rows = [headers, ...parsed.map(item => headers.map(header => item[header]))];
        } else if (parsed.every(Array.isArray)) {
            rows = parsed;
        } else {
            throw new Error("Use an array containing only objects or only arrays.");
        }
        return rows.map(row => row.map(value => csvEscape(value, delimiter)).join(delimiter)).join("\r\n");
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


    function hexToRgb(value) {
        const raw = String(value || "").trim().replace(/^#/, "");
        const expanded = raw.length === 3 ? raw.split("").map(char => char + char).join("") : raw;
        if (!/^[0-9a-f]{6}$/i.test(expanded)) return null;
        return {
            r: parseInt(expanded.slice(0, 2), 16),
            g: parseInt(expanded.slice(2, 4), 16),
            b: parseInt(expanded.slice(4, 6), 16)
        };
    }

    function rgbToHex(rgb) {
        if (!rgb || !["r", "g", "b"].every(key => Number.isFinite(Number(rgb[key])))) return null;
        return "#" + ["r", "g", "b"].map(key =>
            Math.max(0, Math.min(255, Math.round(Number(rgb[key])))).toString(16).padStart(2, "0")
        ).join("").toUpperCase();
    }

    function rgbToHsl(rgb) {
        if (!rgb) return null;
        const r = rgb.r / 255, g = rgb.g / 255, b = rgb.b / 255;
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        const delta = max - min;
        let h = 0, s = 0;
        const l = (max + min) / 2;
        if (delta) {
            s = delta / (1 - Math.abs(2 * l - 1));
            if (max === r) h = 60 * (((g - b) / delta) % 6);
            else if (max === g) h = 60 * ((b - r) / delta + 2);
            else h = 60 * ((r - g) / delta + 4);
        }
        return { h: (h + 360) % 360, s: s * 100, l: l * 100 };
    }

    function hslToRgb(h, s, l) {
        h = ((Number(h) % 360) + 360) % 360;
        s = Math.max(0, Math.min(100, Number(s))) / 100;
        l = Math.max(0, Math.min(100, Number(l))) / 100;
        const c = (1 - Math.abs(2 * l - 1)) * s;
        const x = c * (1 - Math.abs((h / 60) % 2 - 1));
        const m = l - c / 2;
        let rgb;
        if (h < 60) rgb = [c, x, 0];
        else if (h < 120) rgb = [x, c, 0];
        else if (h < 180) rgb = [0, c, x];
        else if (h < 240) rgb = [0, x, c];
        else if (h < 300) rgb = [x, 0, c];
        else rgb = [c, 0, x];
        return { r: (rgb[0] + m) * 255, g: (rgb[1] + m) * 255, b: (rgb[2] + m) * 255 };
    }

    function colorPalette(value) {
        const rgb = hexToRgb(value);
        const hsl = rgbToHsl(rgb);
        if (!hsl) return null;
        const make = (name, hue, saturation = hsl.s, lightness = hsl.l) => ({
            name,
            hex: rgbToHex(hslToRgb(hue, saturation, lightness))
        });
        return [
            { name: "Original", hex: rgbToHex(rgb) },
            make("Complementary", hsl.h + 180),
            make("Analogous −30°", hsl.h - 30),
            make("Analogous +30°", hsl.h + 30),
            make("Triadic −120°", hsl.h - 120),
            make("Triadic +120°", hsl.h + 120),
            make("Lighter", hsl.h, hsl.s, Math.min(94, hsl.l + 22)),
            make("Darker", hsl.h, hsl.s, Math.max(6, hsl.l - 22))
        ];
    }

    function relativeLuminance(rgb) {
        const linear = channel => {
            const value = channel / 255;
            return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b);
    }

    function contrastRatio(foreground, background) {
        const fg = typeof foreground === "string" ? hexToRgb(foreground) : foreground;
        const bg = typeof background === "string" ? hexToRgb(background) : background;
        if (!fg || !bg) return null;
        const first = relativeLuminance(fg);
        const second = relativeLuminance(bg);
        return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
    }

    function generatePassword(options = {}, cryptoApi = root.crypto) {
        const length = Number(options.length ?? 20);
        if (!Number.isInteger(length) || length < 8 || length > 128) {
            throw new Error("Password length must be between 8 and 128 characters.");
        }
        const groups = [];
        if (options.lowercase !== false) groups.push("abcdefghijkmnopqrstuvwxyz");
        if (options.uppercase !== false) groups.push("ABCDEFGHJKLMNPQRSTUVWXYZ");
        if (options.numbers !== false) groups.push("23456789");
        if (options.symbols === true) groups.push("!@#$%^&*()-_=+[]{}:,.?");
        if (!groups.length) throw new Error("Choose at least one character type.");
        if (!cryptoApi || typeof cryptoApi.getRandomValues !== "function") {
            throw new Error("A secure random-number generator is not available in this browser.");
        }
        const randomIndex = max => {
            const limit = 256 - (256 % max);
            const buffer = new Uint8Array(1);
            do {
                cryptoApi.getRandomValues(buffer);
            } while (buffer[0] >= limit);
            return buffer[0] % max;
        };
        const alphabet = [...new Set(groups.join(""))];
        const output = groups.map(group => group[randomIndex(group.length)]);
        while (output.length < length) output.push(alphabet[randomIndex(alphabet.length)]);
        for (let index = output.length - 1; index > 0; index -= 1) {
            const other = randomIndex(index + 1);
            [output[index], output[other]] = [output[other], output[index]];
        }
        return output.join("");
    }

    function parsePageRanges(value, pageCount) {
        if (!Number.isInteger(pageCount) || pageCount < 1) {
            throw new Error("The PDF must contain at least one page.");
        }
        const raw = String(value || "").trim();
        if (!raw) return Array.from({ length: pageCount }, (_, index) => index);
        const pages = new Set();
        for (const piece of raw.split(/[\s,;]+/).filter(Boolean)) {
            const match = piece.match(/^(\d+)(?:-(\d+))?$/);
            if (!match) throw new Error("Use page numbers such as 1-3,5,8-10.");
            const start = Number(match[1]);
            const end = Number(match[2] || match[1]);
            if (start < 1 || end < start || end > pageCount) {
                throw new Error("Page selections must be between 1 and " + pageCount + ".");
            }
            for (let page = start; page <= end; page += 1) pages.add(page - 1);
        }
        if (!pages.size) throw new Error("Select at least one page.");
        return [...pages].sort((a, b) => a - b);
    }

    function parsePageOrder(value, pageCount) {
        if (!Number.isInteger(pageCount) || pageCount < 1) {
            throw new Error("The PDF must contain at least one page.");
        }
        const raw = String(value || "").trim();
        if (!raw) return Array.from({ length: pageCount }, (_, index) => index);
        const pages = [];
        const seen = new Set();
        for (const piece of raw.split(/[\s,;]+/).filter(Boolean)) {
            const match = piece.match(/^(\d+)(?:-(\d+))?$/);
            if (!match) throw new Error("Use an explicit page order such as 3,1,2,4-6.");
            const start = Number(match[1]);
            const end = Number(match[2] || match[1]);
            if (start < 1 || end < start || end > pageCount) {
                throw new Error("Page selections must be between 1 and " + pageCount + ".");
            }
            for (let page = start; page <= end; page += 1) {
                const index = page - 1;
                if (seen.has(index)) throw new Error("Page " + page + " appears more than once. Each page can be used only once.");
                seen.add(index);
                pages.push(index);
            }
        }
        if (!pages.length) throw new Error("Select at least one page.");
        return pages;
    }

    function buildVCardContact(contact = {}) {
        const name = String(contact.name || "").trim();
        const organization = String(contact.organization || "").trim();
        const phone = String(contact.phone || "").trim();
        const email = String(contact.email || "").trim();
        const website = String(contact.website || "").trim();
        if (!name) throw new Error("Enter the contact's full name.");
        if (phone && !/^\+?[\d\s().-]{5,32}$/.test(phone)) {
            throw new Error("Enter a valid contact phone number.");
        }
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw new Error("Enter a valid contact email address.");
        }
        let safeWebsite = "";
        if (website) {
            try {
                const parsed = new URL(website);
                if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("unsupported protocol");
                safeWebsite = parsed.href;
            } catch (_) {
                throw new Error("Enter a valid contact website starting with https:// or http://.");
            }
        }
        const escapeValue = value => String(value || "")
            .replace(/\\/g, "\\\\")
            .replace(/\r\n|\r|\n/g, "\\n")
            .replace(/([,;])/g, "\\$1");
        const lines = ["BEGIN:VCARD", "VERSION:3.0", "FN:" + escapeValue(name)];
        if (organization) lines.push("ORG:" + escapeValue(organization));
        if (phone) lines.push("TEL;TYPE=VOICE:" + phone.replace(/[\s().-]/g, ""));
        if (email) lines.push("EMAIL:" + email);
        if (safeWebsite) lines.push("URL:" + safeWebsite);
        lines.push("END:VCARD");
        return lines.join("\r\n");
    }

    function diffText(beforeText, afterText, options = {}) {
        const before = String(beforeText ?? "").split(/\r\n|\r|\n/);
        const after = String(afterText ?? "").split(/\r\n|\r|\n/);
        if (before.length > 800 || after.length > 800 || before.length * after.length > 300000) {
            throw new Error("This comparison is too large. Compare up to 800 lines at a time.");
        }
        const key = value => {
            let result = options.ignoreWhitespace ? value.trim().replace(/\s+/g, " ") : value;
            if (options.ignoreCase) result = result.toLocaleLowerCase();
            return result;
        };
        const left = before.map(key);
        const right = after.map(key);
        const columns = right.length + 1;
        const matrix = new Uint32Array((left.length + 1) * columns);
        for (let i = left.length - 1; i >= 0; i -= 1) {
            for (let j = right.length - 1; j >= 0; j -= 1) {
                const index = i * columns + j;
                matrix[index] = left[i] === right[j]
                    ? matrix[(i + 1) * columns + j + 1] + 1
                    : Math.max(matrix[(i + 1) * columns + j], matrix[i * columns + j + 1]);
            }
        }
        const changes = [];
        let i = 0, j = 0, added = 0, removed = 0, unchanged = 0;
        while (i < before.length || j < after.length) {
            if (i < before.length && j < after.length && left[i] === right[j]) {
                changes.push({ type: "equal", value: before[i] });
                i += 1; j += 1; unchanged += 1;
            } else if (i < before.length &&
                (j >= after.length || matrix[(i + 1) * columns + j] >= matrix[i * columns + j + 1])) {
                changes.push({ type: "remove", value: before[i] });
                i += 1; removed += 1;
            } else {
                changes.push({ type: "add", value: after[j] });
                j += 1; added += 1;
            }
        }
        return { changes, added, removed, unchanged };
    }


    function calculatePercentageOf(valueInput,percentageInput){const value=finiteNumber(valueInput),percentage=finiteNumber(percentageInput);return value===null||percentage===null?null:roundResult(value*percentage/100);}
    function calculateDiscount(priceInput,discountInput){const price=finiteNumber(priceInput),discountPercent=finiteNumber(discountInput);if(price===null||discountPercent===null||price<0||discountPercent<0||discountPercent>100)return null;const discountAmount=roundResult(price*discountPercent/100);return{discountAmount,finalPrice:roundResult(price-discountAmount),discountPercent};}
    function calculatePercentageChange(originalInput,newInput){const original=finiteNumber(originalInput),next=finiteNumber(newInput);if(original===null||next===null||original===0)return null;const change=roundResult(next-original);return{change,percentage:roundResult(change/Math.abs(original)*100),direction:change>0?"increase":change<0?"decrease":"unchanged"};}
    const UNIT_PRICE_UNITS=Object.freeze({g:{category:"weight",factor:.001,label:"kg"},kg:{category:"weight",factor:1,label:"kg"},ml:{category:"volume",factor:.001,label:"L"},l:{category:"volume",factor:1,label:"L"},item:{category:"count",factor:1,label:"item"}});
    function compareUnitPrices(priceAInput,quantityAInput,unitA,priceBInput,quantityBInput,unitB){const priceA=finiteNumber(priceAInput),quantityA=finiteNumber(quantityAInput),priceB=finiteNumber(priceBInput),quantityB=finiteNumber(quantityBInput),first=UNIT_PRICE_UNITS[unitA],second=UNIT_PRICE_UNITS[unitB];if(priceA===null||quantityA===null||priceB===null||quantityB===null||priceA<0||priceB<0||quantityA<=0||quantityB<=0||!first||!second||first.category!==second.category)return null;const perUnitA=roundResult(priceA/(quantityA*first.factor)),perUnitB=roundResult(priceB/(quantityB*second.factor)),difference=roundResult(Math.abs(perUnitA-perUnitB)),winner=Math.abs(perUnitA-perUnitB)<1e-10?"tie":perUnitA<perUnitB?"a":"b",higher=Math.max(perUnitA,perUnitB);return{perUnitA,perUnitB,unitLabel:first.label,winner,difference,savingsPercent:higher>0?roundResult(difference/higher*100):0};}
    function greatestCommonDivisor(a,b){let left=Math.abs(Math.round(a)),right=Math.abs(Math.round(b));while(right){const remainder=left%right;left=right;right=remainder;}return left||1;}
    function calculateAspectRatio(widthInput,heightInput,targetWidthInput){const width=finiteNumber(widthInput),height=finiteNumber(heightInput),targetWidth=targetWidthInput===undefined||targetWidthInput===null||targetWidthInput===""?width:finiteNumber(targetWidthInput);if(width===null||height===null||targetWidth===null||width<=0||height<=0||targetWidth<=0||width>1e9||height>1e9||targetWidth>1e9)return null;const w=Math.round(width),h=Math.round(height);if(w<1||h<1)return null;const divisor=greatestCommonDivisor(w,h);return{ratio:(w/divisor)+":"+(h/divisor),width:w,height:h,targetWidth:roundResult(targetWidth),targetHeight:roundResult(targetWidth*h/w)};}
    function countdownDurationMs(minutesInput,secondsInput){const minutes=finiteNumber(minutesInput),seconds=finiteNumber(secondsInput);if(minutes===null||seconds===null||!Number.isInteger(minutes)||!Number.isInteger(seconds)||minutes<0||minutes>5999||seconds<0||seconds>59)return null;const duration=(minutes*60+seconds)*1000;return duration>0?duration:null;}
    function formatTimerDuration(millisecondsInput){const ms=finiteNumber(millisecondsInput);if(ms===null)return"00:00.00";const centiseconds=Math.floor(Math.max(0,ms)/10),totalSeconds=Math.floor(centiseconds/100),hundredths=centiseconds%100,seconds=totalSeconds%60,minutes=Math.floor(totalSeconds/60)%60,totalMinutes=Math.floor(totalSeconds/60),hours=Math.floor(totalSeconds/3600),pad=value=>String(value).padStart(2,"0");return hours?pad(hours)+":"+pad(minutes)+":"+pad(seconds)+"."+pad(hundredths):pad(totalMinutes)+":"+pad(seconds)+"."+pad(hundredths);}
    function shuffleListItems(input,randomSource){const items=String(input==null?"":input).split(/\r\n|\r|\n/).map(item=>item.trim()).filter(Boolean),unique=[],seen=new Set();items.forEach(item=>{const key=item.toLocaleLowerCase();if(!seen.has(key)){seen.add(key);unique.push(item);}});const random=typeof randomSource==="function"?randomSource:Math.random;for(let index=unique.length-1;index>0;index--){const sample=Number(random()),target=Math.max(0,Math.min(index,Math.floor((Number.isFinite(sample)?sample:0)*(index+1))));[unique[index],unique[target]]=[unique[target],unique[index]];}return unique;}
    function pickRandomItems(input,countInput,options={}){const items=shuffleListItems(input,options.random),previous=new Set((Array.isArray(options.previousItems)?options.previousItems:[]).map(item=>String(item).trim().toLocaleLowerCase())),available=options.avoidRepeats===true?items.filter(item=>!previous.has(item.toLocaleLowerCase())):items,requested=finiteNumber(countInput),count=requested===null?1:Math.max(1,Math.min(100,Math.floor(requested))),picked=available.slice(0,count);return{picked,remainingCount:Math.max(0,available.length-picked.length),sourceCount:items.length,exhausted:available.length===0};}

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
        formatInTimeZone,
        detectCsvDelimiter,
        parseCsv,
        csvToJson,
        jsonToCsv,
        hexToRgb,
        rgbToHex,
        rgbToHsl,
        hslToRgb,
        colorPalette,
        contrastRatio,
        generatePassword,
        parsePageRanges,
        parsePageOrder,
        buildVCardContact,
        diffText,
        calculatePercentageOf,
        calculateDiscount,
        calculatePercentageChange,
        compareUnitPrices,
        calculateAspectRatio,
        countdownDurationMs,
        formatTimerDuration,
        shuffleListItems,
        pickRandomItems
    });
})(window);