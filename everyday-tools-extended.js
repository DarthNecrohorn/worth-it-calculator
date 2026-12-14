/* Extra standalone tools — browser-only helpers. */
(function (root) {
    "use strict";
    const EAN_L = ["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
    const EAN_G = ["0100111","0110011","0011011","0100001","0011101","0111001","0000101","0010001","0001001","0010111"];
    const EAN_R = ["1110010","1100110","1101100","1000010","1011100","1001110","1010000","1000100","1001000","1110100"];
    const EAN_PARITY = ["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"];

    function ean13CheckDigit(body) {
        const value = String(body || "");
        if (!/^\d{12}$/.test(value)) return null;
        let sum = 0;
        for (let index = 0; index < value.length; index += 1) sum += Number(value[index]) * (index % 2 === 0 ? 1 : 3);
        return String((10 - (sum % 10)) % 10);
    }
    function upcACheckDigit(body) {
        const value = String(body || "");
        if (!/^\d{11}$/.test(value)) return null;
        let sum = 0;
        for (let index = 0; index < value.length; index += 1) sum += Number(value[index]) * (index % 2 === 0 ? 3 : 1);
        return String((10 - (sum % 10)) % 10);
    }
    function generateEanBarcode(input, format) {
        const kind = format === "upca" ? "upca" : "ean13";
        const raw = String(input == null ? "" : input).replace(/[\s-]/g, "");
        let digits = "";
        if (kind === "upca") {
            if (!/^\d{11,12}$/.test(raw)) throw new Error("Enter 11 UPC-A digits, or 12 digits including the check digit.");
            const body = raw.slice(0, 11), check = upcACheckDigit(body);
            if (raw.length === 12 && raw[11] !== check) throw new Error("The UPC-A check digit is not valid. Check the final digit.");
            digits = body + check;
        } else {
            if (!/^\d{12,13}$/.test(raw)) throw new Error("Enter 12 EAN-13 digits, or 13 digits including the check digit.");
            const body = raw.slice(0, 12), check = ean13CheckDigit(body);
            if (raw.length === 13 && raw[12] !== check) throw new Error("The EAN-13 check digit is not valid. Check the final digit.");
            digits = body + check;
        }
        const parity = EAN_PARITY[Number(digits[0])];
        let bits = "101";
        for (let index = 1; index <= 6; index += 1) {
            const digit = Number(digits[index]);
            bits += parity[index - 1] === "L" ? EAN_L[digit] : EAN_G[digit];
        }
        bits += "01010";
        for (let index = 7; index <= 12; index += 1) bits += EAN_R[Number(digits[index])];
        bits += "101";
        const quiet = 10, moduleWidth = 3, barcodeHeight = 82;
        const width = (bits.length + quiet * 2) * moduleWidth, bars = [];
        let index = 0;
        while (index < bits.length) {
            if (bits[index] !== "1") { index += 1; continue; }
            const start = index;
            while (index < bits.length && bits[index] === "1") index += 1;
            bars.push('<rect x="' + ((quiet + start) * moduleWidth) + '" y="8" width="' +
                ((index - start) * moduleWidth) + '" height="' + barcodeHeight + '"/>');
        }
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width +
            '" height="116" viewBox="0 0 ' + width + ' 116" role="img" aria-label="' +
            kind.toUpperCase() + ' barcode ' + digits + '">' +
            '<rect width="100%" height="100%" fill="#fff"/><g fill="#111">' + bars.join("") +
            '<text x="' + (width / 2) + '" y="108" text-anchor="middle" font-family="monospace" font-size="14" letter-spacing="1">' +
            digits + '</text></g></svg>';
        return { format: kind, digits, modules: bits, svg };
    }
    function generateUuid(cryptoProvider) {
        if (!cryptoProvider || (typeof cryptoProvider.randomUUID !== "function" && typeof cryptoProvider.getRandomValues !== "function")) {
            throw new Error("A secure browser random-number generator is required.");
        }
        if (typeof cryptoProvider.randomUUID === "function") return cryptoProvider.randomUUID().toLowerCase();
        const bytes = new Uint8Array(16);
        cryptoProvider.getRandomValues(bytes);
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        const hex = Array.from(bytes, value => value.toString(16).padStart(2, "0"));
        return hex.slice(0, 4).join("") + "-" + hex.slice(4, 6).join("") + "-" +
            hex.slice(6, 8).join("") + "-" + hex.slice(8, 10).join("") + "-" + hex.slice(10, 16).join("");
    }
    async function sha256Hex(data, cryptoProvider) {
        if (!cryptoProvider || !cryptoProvider.subtle || typeof cryptoProvider.subtle.digest !== "function") {
            throw new Error("Web Crypto SHA-256 is not available in this browser context.");
        }
        let bytes;
        if (typeof data === "string") bytes = new TextEncoder().encode(data);
        else if (data instanceof ArrayBuffer) bytes = data;
        else if (ArrayBuffer.isView(data)) bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        else throw new Error("Provide text or file bytes to calculate a SHA-256 hash.");
        const digest = await cryptoProvider.subtle.digest("SHA-256", bytes);
        return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
    }
    function formatXml(source, parseAndSerialize) {
        const text = String(source == null ? "" : source).trim();
        if (!text) throw new Error("Paste XML content before formatting.");
        if (typeof parseAndSerialize !== "function") throw new Error("The browser XML parser is not available.");
        const serialized = String(parseAndSerialize(text) || "").trim();
        if (!serialized) throw new Error("The XML document is empty.");

        // Tokenize markup while respecting quoted attributes and DOCTYPE internal subsets.
        // A plain /<...>/ expression can split valid XML when an attribute or entity contains ">".
        const tokens = [];
        let cursor = 0;
        function findMarkupEnd(start, trackSubset) {
            let quote = "";
            let subsetDepth = 0;
            for (let index = start + 1; index < serialized.length; index += 1) {
                const character = serialized[index];
                if (quote) {
                    if (character === quote) quote = "";
                    continue;
                }
                if (character === '"' || character === "'") {
                    quote = character;
                } else if (trackSubset && character === "[") {
                    subsetDepth += 1;
                } else if (trackSubset && character === "]") {
                    subsetDepth = Math.max(0, subsetDepth - 1);
                } else if (character === ">" && subsetDepth === 0) {
                    return index + 1;
                }
            }
            return -1;
        }

        while (cursor < serialized.length) {
            if (serialized[cursor] !== "<") {
                const nextTag = serialized.indexOf("<", cursor);
                const end = nextTag < 0 ? serialized.length : nextTag;
                tokens.push({ type: "text", value: serialized.slice(cursor, end) });
                cursor = end;
                continue;
            }

            let end = -1;
            let type = "tag";
            if (serialized.startsWith("<!--", cursor)) {
                end = serialized.indexOf("-->", cursor + 4);
                if (end >= 0) { end += 3; type = "misc"; }
            } else if (serialized.startsWith("<![CDATA[", cursor)) {
                end = serialized.indexOf("]]>", cursor + 9);
                if (end >= 0) { end += 3; type = "cdata"; }
            } else if (serialized.startsWith("<?", cursor)) {
                end = serialized.indexOf("?>", cursor + 2);
                if (end >= 0) { end += 2; type = "misc"; }
            } else {
                const isDoctype = /^<!DOCTYPE\b/i.test(serialized.slice(cursor));
                end = findMarkupEnd(cursor, isDoctype);
                if (end >= 0 && serialized.startsWith("<!", cursor)) type = "misc";
            }

            if (end < 0) throw new Error("The XML markup could not be formatted safely.");
            tokens.push({ type, value: serialized.slice(cursor, end) });
            cursor = end;
        }

        const documentNode = { type: "document", children: [] };
        const stack = [documentNode];
        tokens.forEach(token => {
            const parent = stack[stack.length - 1];
            if (token.type !== "tag") {
                parent.children.push(token);
                return;
            }

            const closing = token.value.match(/^<\/\s*([^\s>]+)\s*>$/);
            if (closing) {
                if (stack.length === 1) throw new Error("The XML closing tag has no matching opening tag.");
                const current = stack[stack.length - 1];
                if (current.name !== closing[1]) throw new Error("The XML element nesting is inconsistent.");
                current.closeTag = token.value;
                stack.pop();
                return;
            }

            const opening = token.value.match(/^<\s*([^\s/>]+)/);
            if (!opening) {
                parent.children.push({ type: "misc", value: token.value });
                return;
            }
            const selfClosing = /\/\s*>$/.test(token.value);
            const element = {
                type: "element",
                name: opening[1],
                openTag: token.value,
                closeTag: selfClosing ? "" : "",
                selfClosing,
                children: []
            };
            parent.children.push(element);
            if (!selfClosing) stack.push(element);
        });

        if (stack.length !== 1) throw new Error("The XML document contains an unclosed element.");
        if (!documentNode.children.some(node => node.type === "element")) {
            throw new Error("No XML element was found.");
        }

        function renderInline(node) {
            if (node.type !== "element") return node.value || "";
            if (node.selfClosing) return node.openTag;
            return node.openTag + node.children.map(renderInline).join("") + node.closeTag;
        }

        function renderElement(node, depth, inheritedPreserve) {
            const padding = "  ".repeat(depth);
            const preserveSpace = inheritedPreserve ||
                /\bxml:space\s*=\s*(["'])preserve\1/i.test(node.openTag);
            const hasSignificantText = node.children.some(child =>
                (child.type === "text" && child.value.trim() !== "") || child.type === "cdata");
            const hasElementChildren = node.children.some(child => child.type === "element");

            // Mixed-content XML must stay inline. Adding indentation or trimming text nodes
            // can change the actual value (for example, "Hello <b>World</b> again").
            if (node.selfClosing || preserveSpace || hasSignificantText || !hasElementChildren) {
                return padding + renderInline(node);
            }

            const visibleChildren = node.children.filter(child =>
                child.type !== "text" || child.value.trim() !== "");
            if (!visibleChildren.length) return padding + renderInline(node);

            return padding + node.openTag + "\n" +
                visibleChildren.map(child => child.type === "element"
                    ? renderElement(child, depth + 1, preserveSpace)
                    : "  ".repeat(depth + 1) + (child.value || "")).join("\n") +
                "\n" + padding + node.closeTag;
        }

        return documentNode.children
            .filter(node => node.type !== "text" || node.value.trim() !== "")
            .map(node => node.type === "element" ? renderElement(node, 0, false) : (node.value || ""))
            .join("\n");
    }

    function stripYamlComment(value) {
        let quote = "", escaped = false;
        for (let index = 0; index < value.length; index += 1) {
            const character = value[index];
            if (quote === '"') {
                if (escaped) escaped = false;
                else if (character === "\\") escaped = true;
                else if (character === '"') quote = "";
            } else if (quote === "'") {
                if (character === "'" && value[index + 1] === "'") index += 1;
                else if (character === "'") quote = "";
            } else if (character === '"' || character === "'") quote = character;
            else if (character === "#" && (index === 0 || /\s/.test(value[index - 1]))) return value.slice(0, index).trimEnd();
        }
        return value.trimEnd();
    }
    function findYamlColon(value) {
        let quote = "", escaped = false, depth = 0;
        for (let index = 0; index < value.length; index += 1) {
            const character = value[index];
            if (quote === '"') {
                if (escaped) escaped = false;
                else if (character === "\\") escaped = true;
                else if (character === '"') quote = "";
            } else if (quote === "'") {
                if (character === "'" && value[index + 1] === "'") index += 1;
                else if (character === "'") quote = "";
            } else if (character === '"' || character === "'") quote = character;
            else if (character === "[" || character === "{") depth += 1;
            else if (character === "]" || character === "}") depth -= 1;
            else if (character === ":" && depth === 0 && (index === value.length - 1 || /\s/.test(value[index + 1]))) return index;
        }
        return -1;
    }
    function parseYamlScalar(value) {
        const text = String(value).trim();
        if (!text) return null;
        if (text.startsWith('"')) {
            try { return JSON.parse(text); }
            catch (_) { throw new Error("A double-quoted YAML value is not valid JSON-style quoted text."); }
        }
        if (text.startsWith("'")) {
            if (!text.endsWith("'") || text.length < 2) throw new Error("A single-quoted YAML value is not closed.");
            return text.slice(1, -1).replace(/''/g, "'");
        }
        if (text.startsWith("[") || text.startsWith("{")) {
            try { return JSON.parse(text); }
            catch (_) { throw new Error("Inline YAML arrays and objects must use valid JSON-style syntax."); }
        }
        if (/^(?:true|false)$/i.test(text)) return text.toLowerCase() === "true";
        if (/^(?:null|~)$/i.test(text)) return null;
        if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(text)) {
            const number = Number(text);
            if (Number.isFinite(number)) return number;
        }
        if (/^(?:[&*!|>])/.test(text)) throw new Error("YAML anchors, tags and block scalars are not supported by this lightweight converter.");
        return text;
    }
    function parseYaml(source) {
        const yamlSource = String(source == null ? "" : source).replace(/^\uFEFF/, "");
        if (yamlSource.length > 500000) throw new Error("YAML input is larger than the 500 KB safety limit.");
        const rawLines = yamlSource.split(/\r\n?|\n/);
        if (rawLines.length > 20000) throw new Error("YAML input contains too many lines to process safely.");
        const lines = [];
        rawLines.forEach((raw, index) => {
            if (/^\s*\t/.test(raw)) throw new Error("Use spaces, not tabs, for YAML indentation (line " + (index + 1) + ").");
            const clean = stripYamlComment(raw);
            if (!clean.trim() || /^(?:---|\.\.\.)$/.test(clean.trim())) return;
            const indent = (clean.match(/^ */) || [""])[0].length;
            lines.push({ indent, content: clean.trim(), line: index + 1 });
        });
        if (!lines.length) return null;
        function parseBlock(start, indent, depth = 0) {
            if (depth > 50) throw new Error("YAML nesting is deeper than the 50-level safety limit.");
            const first = lines[start];
            if (!first || first.indent !== indent) throw new Error("Unexpected YAML indentation.");
            const sequence = first.content === "-" || first.content.startsWith("- ");
            const output = sequence ? [] : Object.create(null);
            let index = start;
            while (index < lines.length && lines[index].indent === indent) {
                const line = lines[index];
                if (sequence) {
                    if (!(line.content === "-" || line.content.startsWith("- "))) throw new Error("Do not mix list items and mapping keys at line " + line.line + ".");
                    const rest = line.content.slice(1).trim();
                    index += 1;
                    if (!rest) {
                        if (index < lines.length && lines[index].indent > indent) {
                            const child = parseBlock(index, lines[index].indent, depth + 1); output.push(child.value); index = child.next;
                        } else output.push(null);
                        continue;
                    }
                    const colon = findYamlColon(rest);
                    if (colon >= 0) {
                        const key = String(parseYamlScalar(rest.slice(0, colon).trim()));
                        const valueText = rest.slice(colon + 1).trim();
                        const item = Object.create(null);
                        if (valueText) item[key] = parseYamlScalar(valueText);
                        else if (index < lines.length && lines[index].indent > indent + 1) {
                            const child = parseBlock(index, lines[index].indent, depth + 1); item[key] = child.value; index = child.next;
                        } else item[key] = null;
                        if (index < lines.length && lines[index].indent > indent) {
                            const child = parseBlock(index, lines[index].indent, depth + 1);
                            if (!child.value || Array.isArray(child.value) || typeof child.value !== "object") throw new Error("A list item's continued fields must be a mapping.");
                            Object.keys(child.value).forEach(childKey => {
                                if (Object.prototype.hasOwnProperty.call(item, childKey)) throw new Error("Duplicate YAML key: " + childKey);
                                item[childKey] = child.value[childKey];
                            });
                            index = child.next;
                        }
                        output.push(item);
                    } else {
                        output.push(parseYamlScalar(rest));
                        if (index < lines.length && lines[index].indent > indent) throw new Error("Unexpected nested content after a scalar list item at line " + lines[index].line + ".");
                    }
                } else {
                    if (line.content === "-" || line.content.startsWith("- ")) throw new Error("Do not mix mapping keys and list items at line " + line.line + ".");
                    const colon = findYamlColon(line.content);
                    if (colon < 1) throw new Error("Expected a key followed by a colon at line " + line.line + ".");
                    const key = String(parseYamlScalar(line.content.slice(0, colon).trim()));
                    if (Object.prototype.hasOwnProperty.call(output, key)) throw new Error("Duplicate YAML key: " + key);
                    const valueText = line.content.slice(colon + 1).trim();
                    index += 1;
                    if (valueText) output[key] = parseYamlScalar(valueText);
                    else if (index < lines.length && lines[index].indent > indent) {
                        const child = parseBlock(index, lines[index].indent, depth + 1); output[key] = child.value; index = child.next;
                    } else output[key] = null;
                }
                if (index < lines.length && lines[index].indent > indent) throw new Error("Unexpected indentation at line " + lines[index].line + ".");
            }
            return { value: output, next: index };
        }
        const parsed = parseBlock(0, lines[0].indent);
        if (parsed.next < lines.length) throw new Error("Unexpected YAML content at line " + lines[parsed.next].line + ".");
        return parsed.value;
    }
    function quoteYamlString(value) {
        const text = String(value);
        if (!text || /^\s|\s$/.test(text) || /^(?:true|false|null|~|[-+]?\d+(?:\.\d+)?)$/i.test(text) ||
            /^[-?:,\[\]{}#&*!|>'"%@]/.test(text) || /:\s|\s+#|[\r\n]/.test(text)) return JSON.stringify(text);
        return text;
    }
    function stringifyYaml(value) {
        function scalar(item) {
            if (item === null || item === undefined) return "null";
            if (typeof item === "string") return quoteYamlString(item);
            if (typeof item === "boolean") return String(item);
            if (typeof item === "number") {
                if (!Number.isFinite(item)) throw new Error("YAML output cannot contain non-finite numbers.");
                return String(item);
            }
            throw new Error("Unsupported YAML value.");
        }
        function write(item, indent, depth = 0) {
            if (depth > 50) throw new Error("YAML output is deeper than the 50-level safety limit.");
            const pad = " ".repeat(indent);
            if (Array.isArray(item)) {
                if (!item.length) return [pad + "[]"];
                const lines = [];
                item.forEach(entry => {
                    if (entry && typeof entry === "object") { lines.push(pad + "-"); lines.push(...write(entry, indent + 2, depth + 1)); }
                    else lines.push(pad + "- " + scalar(entry));
                });
                return lines;
            }
            if (item && typeof item === "object") {
                const entries = Object.entries(item);
                if (!entries.length) return [pad + "{}"];
                const lines = [];
                entries.forEach(([key, entry]) => {
                    const safeKey = /^[A-Za-z_][A-Za-z0-9_-]*$/.test(key) ? key : JSON.stringify(key);
                    if (entry && typeof entry === "object") {
                        if (Array.isArray(entry) && !entry.length) lines.push(pad + safeKey + ": []");
                        else if (!Array.isArray(entry) && !Object.keys(entry).length) lines.push(pad + safeKey + ": {}");
                        else { lines.push(pad + safeKey + ":"); lines.push(...write(entry, indent + 2, depth + 1)); }
                    } else lines.push(pad + safeKey + ": " + scalar(entry));
                });
                return lines;
            }
            return [pad + scalar(item)];
        }
        const output = write(value, 0).join("\n");
        if (output.length > 500000) throw new Error("YAML output is larger than the 500 KB safety limit.");
        return output;
    }
    const HTML_ENTITIES = Object.freeze({
        amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", copy: "\u00a9",
        reg: "\u00ae", trade: "\u2122", euro: "\u20ac", pound: "\u00a3", yen: "\u00a5",
        cent: "\u00a2", mdash: "\u2014", ndash: "\u2013", hellip: "\u2026", bull: "\u2022",
        laquo: "\u00ab", raquo: "\u00bb", times: "\u00d7", divide: "\u00f7", plusmn: "\u00b1"
    });
    function encodeHtmlEntities(input, encodeNonAscii) {
        const text = String(input == null ? "" : input);
        const basics = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
        return Array.from(text).map(character => {
            if (Object.prototype.hasOwnProperty.call(basics, character)) return basics[character];
            const code = character.codePointAt(0);
            return encodeNonAscii && code > 127 ? "&#" + code + ";" : character;
        }).join("");
    }
    function decodeHtmlEntities(input) {
        return String(input == null ? "" : input).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
            if (entity.charAt(0) === "#") {
                const hexadecimal = entity.charAt(1).toLowerCase() === "x";
                const value = Number.parseInt(entity.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
                if (!Number.isFinite(value) || value < 0 || value > 0x10ffff || (value >= 0xd800 && value <= 0xdfff)) return "\ufffd";
                return String.fromCodePoint(value);
            }
            const key = entity.toLowerCase();
            return Object.prototype.hasOwnProperty.call(HTML_ENTITIES, key) ? HTML_ENTITIES[key] : match;
        });
    }
    function normalizeHexColor(value) {
        const color = String(value || "").trim();
        if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) throw new Error("Choose a valid HEX color.");
        return color.length === 4 ? "#" + color.slice(1).split("").map(part => part + part).join("") : color.toLowerCase();
    }
    function buildCssGradient(colorA, colorB, angle, type) {
        const first = normalizeHexColor(colorA), second = normalizeHexColor(colorB), degree = Number(angle);
        if (!Number.isFinite(degree) || degree < 0 || degree > 360) throw new Error("Gradient angle must be between 0 and 360 degrees.");
        return type === "radial"
            ? "background: radial-gradient(circle, " + first + " 0%, " + second + " 100%);"
            : "background: linear-gradient(" + degree + "deg, " + first + " 0%, " + second + " 100%);";
    }
    function buildCssBoxShadow(options) {
        const input = options || {};
        const x = Number(input.x), y = Number(input.y), blur = Number(input.blur), spread = Number(input.spread), opacity = Number(input.opacity);
        if (![x, y, blur, spread, opacity].every(Number.isFinite) || Math.abs(x) > 300 || Math.abs(y) > 300 ||
            blur < 0 || blur > 400 || Math.abs(spread) > 200 || opacity < 0 || opacity > 1) {
            throw new Error("Shadow values are outside the supported range.");
        }
        const hex = normalizeHexColor(input.color || "#000000").slice(1);
        const rgb = hex.match(/.{2}/g).map(part => parseInt(part, 16));
        return (input.inset ? "inset " : "") + x + "px " + y + "px " + blur + "px " + spread +
            "px rgba(" + rgb.join(", ") + ", " + opacity + ")";
    }
    root.WorthItExtendedTools = Object.freeze({
        ean13CheckDigit, upcACheckDigit, generateEanBarcode, generateUuid, sha256Hex, formatXml,
        parseYaml, stringifyYaml, encodeHtmlEntities, decodeHtmlEntities, buildCssGradient, buildCssBoxShadow
    });
})(window);
