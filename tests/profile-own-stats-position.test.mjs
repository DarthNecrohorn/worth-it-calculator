import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const profileUi = read("profile-ui.js");
const style = read("style.css").replace(/\r\n/g, "\n");
const html = read("index.html");

test("only the current owner's profile receives the dedicated profile state", () => {
    assert.match(profileUi, /profileSection\.classList\.toggle\("own-profile-view",Boolean\(isOwn\)\)/);
    assert.match(profileUi, /profileSection\.classList\.toggle\("signed-in-other-profile-view",Boolean\(currentUser\)&&!isOwn\)/);
    assert.match(profileUi, /profileSection\.classList\.toggle\("signed-out-profile-view",!currentUser\)/);
});

test("owner profile statistics move left 100px and down 40px only on desktop", () => {
    assert.match(style, /@media \(min-width: 1051px\)\s*\{[\s\S]*?#profileSection\.own-profile-view \.worth-it-profile-social-column \.worth-it-profile-stats\s*\{\s*transform: translate\(-130px, -100px\)/);
    assert.match(style, /@media\(max-width:1050px\)[\s\S]*?\.worth-it-profile-social-column \.worth-it-profile-stats\{transform:none\}/);
});

test("owner display-name edit control stays 10px lower without hover movement or scaling", () => {
    for (const state of ["", ":hover", ":focus-visible", ":active"]) {
        assert.ok(style.includes(`#profileSection.own-profile-view #worthItProfileDisplayNameEdit${state}`));
    }
    assert.ok(style.includes(`#profileSection.own-profile-view #worthItProfileDisplayNameEdit,
    #profileSection.own-profile-view #worthItProfileDisplayNameEdit:hover,
    #profileSection.own-profile-view #worthItProfileDisplayNameEdit:focus-visible,
    #profileSection.own-profile-view #worthItProfileDisplayNameEdit:active {
        transform: translateY(10px) !important;
    }`));
});

test("every equipped badge on the owner's desktop profile stays 10px lower without hover movement or scaling", () => {
    for (const state of ["", ":hover", ":focus-visible", ":active"]) {
        assert.ok(style.includes(`#profileSection.own-profile-view .worth-it-profile-name-badges .worth-it-profile-badge-trigger${state}`));
    }
    assert.ok(style.includes(`#profileSection.own-profile-view .worth-it-profile-name-badges .worth-it-profile-badge-trigger,
    #profileSection.own-profile-view .worth-it-profile-name-badges .worth-it-profile-badge-trigger:hover,
    #profileSection.own-profile-view .worth-it-profile-name-badges .worth-it-profile-badge-trigger:focus-visible,
    #profileSection.own-profile-view .worth-it-profile-name-badges .worth-it-profile-badge-trigger:active {
        transform: translateY(10px) !important;
    }`));
});

test("guest stat positioning stays intact and signed-in visitors get a proper right profile column", () => {
    assert.match(style, /#profileSection\.signed-out-profile-view \.worth-it-profile-social-column \.worth-it-profile-stats\{transform:translate\(10px,10px\)\}/);
    assert.match(style, /#profileSection\.signed-in-other-profile-view \.worth-it-profile-header\{[\s\S]*?grid-template-columns:minmax\(88px,104px\) minmax\(0,1fr\) minmax\(310px,410px\) !important/);
    assert.match(style, /#profileSection\.signed-in-other-profile-view \.worth-it-profile-social-column\{[\s\S]*?top:18px !important;[\s\S]*?justify-self:end !important/);
    assert.match(style, /#profileSection\.signed-in-other-profile-view \.worth-it-profile-social-column \.worth-it-profile-stats\{[\s\S]*?transform:none !important/);
    assert.match(style, /#profileSection\.signed-in-other-profile-view \.worth-it-profile-social-actions\{[\s\S]*?transform:none !important/);
    assert.doesNotMatch(style, /#profileSection\.signed-in-other-profile-view \.worth-it-profile-social-column \.worth-it-profile-stats\{transform:translate\(170px,0px\)\}/);
});

test("profile content uses equal desktop margins and keeps a compact centered mobile width", () => {
    assert.match(style, /\.worth-it-profile-container\{[\s\S]*?width:min\(calc\(100% - 64px\),1680px\) !important;[\s\S]*?margin-inline:auto !important/);
    assert.match(style, /@media\(max-width:1050px\)[\s\S]*?\.worth-it-profile-container\{[\s\S]*?width:min\(calc\(100% - 32px\),900px\) !important/);
    assert.match(style, /@media\(max-width:600px\)[\s\S]*?\.worth-it-profile-container\{[\s\S]*?width:calc\(100% - 24px\) !important/);
});

test("profile and stylesheet revisions are refreshed for all clients", () => {
    assert.match(html, /own-profile-position-state=20261127a/);
    assert.match(html, /own-profile-stats-ac-flag=20261127a/);
});
