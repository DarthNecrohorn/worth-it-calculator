import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readApi = name => readFileSync(new URL("../functions/api/" + name, import.meta.url), "utf8");

test("same-origin API guards accept the active CalcaInfo domain and its Pages preview host", () => {
    const sameOriginApis = [
        "account-username.js",
        "admin-feedback.js",
        "admin-stats.js",
        "auth-username-availability.js",
        "feedback.js",
        "profile-avatar.js",
        "profile-description.js",
        "profile-display-name.js"
    ];

    for (const name of sameOriginApis) {
        const source = readApi(name);
        assert.match(source, /const SITE_ORIGIN = "https:\/\/calcainfo\.com"/, name);
        assert.match(source, /new URL\((?:context\.)?request\.url\)\.origin/, name);
    }
});

test("specialized API origin policies include the CalcaInfo production host", () => {
    const cases = [
        ["admin-platform-usage.js", /hostname === "calcainfo\.com"/],
        ["ai-chat.js", /hostname === "calcainfo\.com"/],
        ["auth-username-login.js", /const SITE_ORIGIN = "https:\/\/calcainfo\.com"/],
        ["chat-call-ice.js", /host === "calcainfo\.com"/],
        ["chat-audio.js", /const SITE_ORIGIN = "https:\/\/calcainfo\.com"/],
        ["chat-media.js", /const SITE_ORIGIN = "https:\/\/calcainfo\.com"/],
        ["guest-calc.js", /const SITE_ORIGIN = "https:\/\/calcainfo\.com"/],
        ["user-data.js", /const SITE_ORIGIN = "https:\/\/calcainfo\.com"/],
        ["ugc-calculator-run.js", /const SITE_ORIGIN = "https:\/\/calcainfo\.com"/],
        ["ugc-maker.js", /const SITE_ORIGIN = "https:\/\/calcainfo\.com"/]
    ];

    for (const [name, pattern] of cases) {
        assert.match(readApi(name), pattern, name);
    }
});

test("preview deployments remain accepted by the existing Pages hostname rules", () => {
    const login = readApi("auth-username-login.js");
    const ai = readApi("ai-chat.js");
    const chatCalls = readApi("chat-call-ice.js");
    assert.match(login, /PREVIEW_ORIGIN_PATTERN/);
    assert.match(ai, /hostname\.endsWith\("\.worth-it-calculator\.pages\.dev"\)/);
    assert.match(chatCalls, /host\.endsWith\("\.worth-it-calculator\.pages\.dev"\)/);
});
