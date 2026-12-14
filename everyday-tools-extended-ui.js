/* UI bindings for the ten additional browser-only tools. */
(function () {
    "use strict";
    const TOOLS = window.WorthItExtendedTools;
    if (!TOOLS || !document.getElementById("barcodeGeneratorSection")) return;
    const $ = id => document.getElementById(id);
    const text = (id, value) => { const node = $(id); if (node) node.textContent = String(value); };
    const setDisabled = (id, value) => { const node = $(id); if (node) node.disabled = Boolean(value); };

    async function copyValue(value, statusId) {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(value);
            else {
                const field = document.createElement("textarea");
                field.value = value; field.style.position = "fixed"; field.style.opacity = "0";
                document.body.appendChild(field); field.select();
                const copied = document.execCommand("copy");
                field.remove();
                if (!copied) throw new Error("Clipboard access is unavailable.");
            }
            text(statusId, "Copied to clipboard.");
        } catch (_) {
            text(statusId, "Copy is unavailable here. Select the output and copy it manually.");
        }
    }

    function saveBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url; link.download = filename; link.hidden = true;
        document.body.appendChild(link); link.click(); link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    }

    function bindBarcodeGenerator() {
        const format = $("etBarcodeFormat"), input = $("etBarcodeValue");
        const image = $("etBarcodePreview"), button = $("etBarcodeGenerate");
        let currentSvg = "";
        function generate() {
            try {
                const result = TOOLS.generateEanBarcode(input.value, format.value);
                currentSvg = result.svg;
                const url = URL.createObjectURL(new Blob([currentSvg], { type: "image/svg+xml;charset=utf-8" }));
                const previous = image.dataset.objectUrl;
                image.src = url; image.hidden = false; image.dataset.objectUrl = url;
                if (previous) URL.revokeObjectURL(previous);
                text("etBarcodeStatus", result.format.toUpperCase() + " barcode ready · " + result.digits);
                setDisabled("etBarcodeDownload", false);
            } catch (error) {
                currentSvg = ""; image.hidden = true; image.removeAttribute("src");
                text("etBarcodeStatus", error.message || "Enter a valid barcode number.");
                setDisabled("etBarcodeDownload", true);
            }
        }
        button?.addEventListener("click", generate);
        input?.addEventListener("keydown", event => { if (event.key === "Enter") generate(); });
        $("etBarcodeDownload")?.addEventListener("click", () => {
            if (currentSvg) saveBlob(new Blob([currentSvg], { type: "image/svg+xml;charset=utf-8" }), "worth-it-barcode.svg");
        });
    }

    function bindUuidGenerator() {
        const count = $("etUuidCount"), output = $("etUuidOutput");
        $("etUuidGenerate")?.addEventListener("click", () => {
            try {
                const quantity = Math.max(1, Math.min(100, Math.floor(Number(count.value) || 1)));
                output.value = Array.from({ length: quantity }, () => TOOLS.generateUuid(window.crypto)).join("\n");
                text("etUuidStatus", quantity + " secure UUID" + (quantity === 1 ? "" : "s") + " generated locally.");
            } catch (error) { text("etUuidStatus", error.message); }
        });
        $("etUuidCopy")?.addEventListener("click", () => copyValue(output.value, "etUuidStatus"));
    }

    function bindSha256() {
        const input = $("etShaInput"), file = $("etShaFile"), result = $("etShaResult");
        async function hashBytes(bytes, description) {
            text("etShaStatus", "Calculating SHA-256 locally…");
            setDisabled("etShaTextButton", true); setDisabled("etShaFileButton", true);
            try {
                result.value = await TOOLS.sha256Hex(bytes, window.crypto);
                text("etShaStatus", description + " · SHA-256 calculated in this browser.");
                setDisabled("etShaCopy", false);
            } catch (error) {
                result.value = ""; text("etShaStatus", error.message || "Unable to calculate SHA-256.");
                setDisabled("etShaCopy", true);
            } finally {
                setDisabled("etShaTextButton", false); setDisabled("etShaFileButton", false);
            }
        }
        $("etShaTextButton")?.addEventListener("click", () => hashBytes(new TextEncoder().encode(input.value), "Text"));
        $("etShaFileButton")?.addEventListener("click", async () => {
            const selected = file.files && file.files[0];
            if (!selected) { text("etShaStatus", "Choose a file first."); return; }
            if (selected.size > 20 * 1024 * 1024) { text("etShaStatus", "For memory safety, choose a file up to 20 MB."); return; }
            try { await hashBytes(new Uint8Array(await selected.arrayBuffer()), selected.name); }
            catch (_) { text("etShaStatus", "The selected file could not be read."); }
        });
        $("etShaCopy")?.addEventListener("click", () => copyValue(result.value, "etShaStatus"));
    }

    function bindXmlFormatter() {
        const input = $("etXmlInput"), output = $("etXmlOutput");
        $("etXmlFormat")?.addEventListener("click", () => {
            try {
                const formatted = TOOLS.formatXml(input.value, source => {
                    const parser = new DOMParser();
                    const documentXml = parser.parseFromString(source, "application/xml");
                    const errors = documentXml.getElementsByTagName("parsererror");
                    if (errors.length || (documentXml.documentElement && documentXml.documentElement.nodeName === "parsererror")) {
                        throw new Error("The XML is not valid. Check the tags, quotes and nesting.");
                    }
                    return new XMLSerializer().serializeToString(documentXml);
                });
                output.value = formatted;
                text("etXmlStatus", "XML is valid and formatted.");
            } catch (error) { output.value = ""; text("etXmlStatus", error.message || "Could not parse this XML."); }
        });
        $("etXmlCopy")?.addEventListener("click", () => copyValue(output.value, "etXmlStatus"));
    }

    function bindYamlJson() {
        const input = $("etYamlInput"), output = $("etYamlOutput"), mode = $("etYamlMode");
        $("etYamlConvert")?.addEventListener("click", () => {
            try {
                if (mode.value === "yaml-to-json") {
                    output.value = JSON.stringify(TOOLS.parseYaml(input.value), null, 2);
                    text("etYamlStatus", "YAML converted to formatted JSON.");
                } else {
                    output.value = TOOLS.stringifyYaml(JSON.parse(input.value));
                    text("etYamlStatus", "JSON converted to YAML.");
                }
            } catch (error) { output.value = ""; text("etYamlStatus", error.message || "Could not convert this input."); }
        });
        $("etYamlCopy")?.addEventListener("click", () => copyValue(output.value, "etYamlStatus"));
    }

    function bindHtmlEntities() {
        const input = $("etEntityInput"), output = $("etEntityOutput"), mode = $("etEntityMode"), nonAscii = $("etEntityNonAscii");
        function convert() {
            try {
                output.value = mode.value === "encode"
                    ? TOOLS.encodeHtmlEntities(input.value, nonAscii.checked)
                    : TOOLS.decodeHtmlEntities(input.value);
                text("etEntityStatus", mode.value === "encode" ? "HTML entities encoded." : "Supported HTML entities decoded.");
            } catch (error) { output.value = ""; text("etEntityStatus", error.message); }
        }
        input?.addEventListener("input", convert); mode?.addEventListener("change", convert); nonAscii?.addEventListener("change", convert);
        $("etEntityConvert")?.addEventListener("click", convert);
        $("etEntityCopy")?.addEventListener("click", () => copyValue(output.value, "etEntityStatus"));
        convert();
    }

    function bindGradientGenerator() {
        const first = $("etGradientColorA"), second = $("etGradientColorB"), angle = $("etGradientAngle");
        const type = $("etGradientType"), preview = $("etGradientPreview"), output = $("etGradientOutput");
        function update() {
            try {
                const css = TOOLS.buildCssGradient(first.value, second.value, angle.value, type.value);
                output.value = css; preview.style.background = css.replace(/^background:\s*/, "").replace(/;\s*$/, "");
                text("etGradientAngleValue", angle.value + "°"); text("etGradientStatus", "CSS gradient ready.");
            } catch (error) { output.value = ""; preview.style.background = "var(--et-soft)"; text("etGradientStatus", error.message); }
        }
        [first, second, angle, type].forEach(node => node?.addEventListener("input", update));
        $("etGradientCopy")?.addEventListener("click", () => copyValue(output.value, "etGradientStatus"));
        update();
    }

    function bindShadowGenerator() {
        const preview = $("etShadowPreview"), output = $("etShadowOutput");
        const ids = ["etShadowX", "etShadowY", "etShadowBlur", "etShadowSpread", "etShadowColor", "etShadowOpacity", "etShadowInset"];
        function update() {
            try {
                const shadow = TOOLS.buildCssBoxShadow({
                    x: $("etShadowX").value, y: $("etShadowY").value, blur: $("etShadowBlur").value,
                    spread: $("etShadowSpread").value, color: $("etShadowColor").value,
                    opacity: $("etShadowOpacity").value, inset: $("etShadowInset").checked
                });
                output.value = "box-shadow: " + shadow + ";";
                preview.style.boxShadow = shadow; text("etShadowStatus", "CSS box shadow ready.");
            } catch (error) { output.value = ""; preview.style.boxShadow = "none"; text("etShadowStatus", error.message); }
        }
        ids.forEach(id => { $(id)?.addEventListener("input", update); $(id)?.addEventListener("change", update); });
        $("etShadowCopy")?.addEventListener("click", () => copyValue(output.value, "etShadowStatus"));
        update();
    }

    function bindBarcodeScanner() {
        const video = $("etScannerVideo"), file = $("etScannerFile"), results = $("etScannerResults");
        let stream = null, frame = 0, detector = null;
        function stop() {
            if (frame) cancelAnimationFrame(frame);
            frame = 0;
            if (stream) stream.getTracks().forEach(track => track.stop());
            stream = null;
            if (video) { video.pause(); video.srcObject = null; video.hidden = true; }
            setDisabled("etScannerStop", true);
            setDisabled("etScannerStart", false);
        }
        function showDetections(items) {
            if (!items || !items.length) return false;
            results.replaceChildren();
            items.forEach(item => {
                const row = document.createElement("div");
                row.className = "et-scanner-result";
                const strong = document.createElement("strong");
                strong.textContent = String(item.format || "Barcode").replace(/_/g, " ").toUpperCase();
                const value = document.createElement("code");
                value.textContent = item.rawValue || "";
                row.append(strong, value); results.appendChild(row);
            });
            text("etScannerStatus", items.length + " code" + (items.length === 1 ? "" : "s") + " detected. The camera has been stopped.");
            stop();
            return true;
        }
        async function getDetector() {
            if (typeof window.BarcodeDetector !== "function") {
                throw new Error("This browser does not include BarcodeDetector. Try a supported Chromium-based browser.");
            }
            let formats = ["qr_code", "ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "codabar", "itf", "data_matrix", "pdf417", "aztec"];
            if (typeof window.BarcodeDetector.getSupportedFormats === "function") {
                const supported = await window.BarcodeDetector.getSupportedFormats();
                formats = formats.filter(format => supported.includes(format));
            }
            if (!formats.length) throw new Error("No supported barcode formats are available in this browser.");
            return new window.BarcodeDetector({ formats });
        }
        $("etScannerStart")?.addEventListener("click", async () => {
            try {
                detector = await getDetector();
                if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                    throw new Error("Camera access is not available. Use the image upload option instead.");
                }
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
                video.srcObject = stream; video.hidden = false;
                await video.play();
                setDisabled("etScannerStart", true); setDisabled("etScannerStop", false);
                text("etScannerStatus", "Camera active. Point it at a QR code or barcode.");
                const scan = async () => {
                    if (!stream || !video || video.readyState < 2) { frame = requestAnimationFrame(scan); return; }
                    try {
                        const found = await detector.detect(video);
                        if (showDetections(found)) return;
                    } catch (_) {}
                    if (stream) frame = requestAnimationFrame(scan);
                };
                frame = requestAnimationFrame(scan);
            } catch (error) { stop(); text("etScannerStatus", error.message || "Could not start the scanner."); }
        });
        $("etScannerStop")?.addEventListener("click", () => { stop(); text("etScannerStatus", "Camera stopped."); });
        file?.addEventListener("change", async () => {
            const selected = file.files && file.files[0];
            if (!selected) return;
            const acceptedImage = /^image\\/(png|jpeg|webp|gif)$/i.test(selected.type) ||
                /\\.(png|jpe?g|webp|gif)$/i.test(selected.name);
            if (!acceptedImage) {
                file.value = "";
                text("etScannerStatus", "Choose a PNG, JPG, WebP or GIF image to scan.");
                return;
            }
            if (!selected.size || selected.size > 20 * 1024 * 1024) {
                file.value = "";
                text("etScannerStatus", "Choose an image larger than 0 bytes and no larger than 20 MB.");
                return;
            }
            try {
                detector = await getDetector();
                if (typeof createImageBitmap !== "function") throw new Error("Image scanning is not supported in this browser.");
                const bitmap = await createImageBitmap(selected);
                try {
                    if (bitmap.width * bitmap.height > 40000000) {
                        throw new Error("This image is too large to scan safely. Resize it to 40 megapixels or less.");
                    }
                    const found = await detector.detect(bitmap);
                    if (!showDetections(found)) text("etScannerStatus", "No supported code was found in this image.");
                } finally { bitmap.close(); }
            } catch (error) { text("etScannerStatus", error.message || "Could not scan this image."); }
        });
        window.addEventListener("pagehide", stop, { once: true });
        setDisabled("etScannerStop", true);
    }

    function drawFavicon(canvas, size, label, background, foreground) {
        canvas.width = size; canvas.height = size;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas is unavailable in this browser.");
        const radius = size * 0.2;
        context.clearRect(0, 0, size, size);
        context.beginPath();
        context.moveTo(radius, 0); context.lineTo(size - radius, 0);
        context.arcTo(size, 0, size, radius, radius);
        context.lineTo(size, size - radius); context.arcTo(size, size, size - radius, size, radius);
        context.lineTo(radius, size); context.arcTo(0, size, 0, size - radius, radius);
        context.lineTo(0, radius); context.arcTo(0, 0, radius, 0, radius);
        context.closePath(); context.fillStyle = background; context.fill();
        context.fillStyle = foreground; context.textAlign = "center"; context.textBaseline = "middle";
        context.font = "750 " + Math.round(size * 0.53) + "px system-ui, sans-serif";
        context.fillText(label, size / 2, size * 0.53, size * 0.82);
    }

    function bindFaviconGenerator() {
        const canvas = $("etFaviconPreview"), label = $("etFaviconText");
        const background = $("etFaviconBackground"), foreground = $("etFaviconForeground");
        const downloads = $("etFaviconDownloads"), sizes = [16, 32, 48, 180, 192, 512];
        function updatePreview() {
            const value = (label.value || "W").slice(0, 3);
            try { drawFavicon(canvas, 128, value, background.value, foreground.value); }
            catch (error) { text("etFaviconStatus", error.message); }
        }
        [label, background, foreground].forEach(node => node?.addEventListener("input", updatePreview));
        $("etFaviconGenerate")?.addEventListener("click", () => {
            downloads.replaceChildren();
            const value = (label.value || "W").slice(0, 3);
            try {
                sizes.forEach(size => {
                    const iconCanvas = document.createElement("canvas");
                    drawFavicon(iconCanvas, size, value, background.value, foreground.value);
                    const link = document.createElement("a");
                    link.className = "et-button";
                    link.href = iconCanvas.toDataURL("image/png");
                    link.download = "worth-it-icon-" + size + "x" + size + ".png";
                    link.textContent = "Download " + size + "×" + size;
                    downloads.appendChild(link);
                });
                text("etFaviconStatus", "Six PNG icon sizes are ready to download.");
            } catch (error) { text("etFaviconStatus", error.message || "Could not create the icons."); }
        });
        updatePreview();
    }

    bindBarcodeGenerator();
    bindUuidGenerator();
    bindSha256();
    bindXmlFormatter();
    bindYamlJson();
    bindHtmlEntities();
    bindGradientGenerator();
    bindShadowGenerator();
    bindBarcodeScanner();
    bindFaviconGenerator();
})();
