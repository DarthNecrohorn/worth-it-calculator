import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const settings = readFileSync(new URL("../settings.js", import.meta.url), "utf8");
const profileUi = readFileSync(new URL("../profile-ui.js", import.meta.url), "utf8");
const community = readFileSync(new URL("../community-features.js", import.meta.url), "utf8");
const themeCss = readFileSync(new URL("../site-theme-system.css", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const ugcCss = readFileSync(new URL("../ugc-calculators.css", import.meta.url), "utf8");

test("Settings tries the scoped own-profile RPC first and only falls back for an unapplied migration", () => {
    const rpcIndex = settings.indexOf('client.rpc("get_worth_it_own_profile")');
    const legacyIndex = settings.indexOf('client.from("worth_it_profiles")');
    assert.ok(rpcIndex >= 0, "Settings should use the own-profile RPC");
    assert.ok(legacyIndex > rpcIndex, "legacy table read must only be a fallback");
    assert.match(settings, /PGRST202/);
});

test("profile IDs are displayed and copied profile links always use the active site origin", () => {
    assert.match(profileUi, /const BASE_URL=window\.location\.origin;/);
    assert.match(profileUi, /setText\("worthItProfileId","ID #"\+id\)/);
    assert.match(html, /id="worthItProfileId"/);
    assert.doesNotMatch(profileUi, /https:\/\/worth-it-calculator\.pages\.dev/);
    assert.doesNotMatch(html, /https:\/\/worth-it-calculator\.pages\.dev\/profile/);
});

test("profile pages remain compatible before the one-time presence migration is applied", () => {
    assert.match(profileUi, /function isMissingWorthItPresenceColumn\(error\)/);
    assert.match(profileUi, /publicResult\.error&&isMissingWorthItPresenceColumn\(publicResult\.error\)/);
    assert.match(profileUi, /\.select\("worth_it_id,username,display_name,avatar_url,banner_url,created_at,last_seen_at"\)/);
    assert.match(profileUi, /publicResult\.data\.show_online_status=true/);
});

test("opening any profile clears the external SEO intro and hides every standalone tool page", () => {
    const showStart = profileUi.indexOf("function showProfileSection()");
    const showEnd = profileUi.indexOf("\nwindow.hideWorthItProfileSection", showStart);
    assert.ok(showStart >= 0 && showEnd > showStart, "profile section switch should be testable");
    const showProfile = profileUi.slice(showStart, showEnd);
    assert.match(showProfile, /const routeIntro=\$\("seoRouteContent"\);\s*if\(routeIntro\)\{routeIntro\.hidden=true;routeIntro\.replaceChildren\(\);\}/);
    assert.match(showProfile, /document\.querySelectorAll\("#app > \.et-tool-page"\)\.forEach\(section=>\{section\.style\.display="none";\}\)/);
    const seoIntroPosition = html.indexOf('id="seoRouteContent"');
    const appPosition = html.indexOf('<main id="app">');
    assert.ok(seoIntroPosition >= 0 && appPosition > seoIntroPosition,
        "the SEO route introduction sits outside #app and needs independent cleanup");
    assert.match(html, /<main id="app">[\s\S]*?<section class="section et-tool-page" id="pdfToolkitSection"/);
    assert.match(html, /id="profileSection"/);
});

test("profile UI uses the own-profile RPC first and public-profile view for other users", () => {
    const rpcIndex = profileUi.indexOf('sb.rpc("get_worth_it_own_profile")');
    const legacyIndex = profileUi.indexOf('sb.from("worth_it_profiles")');
    assert.ok(rpcIndex >= 0, "profile UI should use the own-profile RPC");
    assert.ok(legacyIndex > rpcIndex, "legacy table read must only be a fallback");
    assert.match(profileUi, /from\("worth_it_public_profiles"\)/);
    assert.match(profileUi, /PGRST202/);
});

test("navigation dots apply presence privacy before using a heartbeat timestamp", () => {
    const start = profileUi.indexOf("function getWorthItPresenceInfo(");
    const end = profileUi.indexOf("function appendWorthItPresenceIndicator(");
    assert.ok(start >= 0 && end > start);
    const sandbox = {
        currentUser: { id: "member" },
        currentOwnProfile: { profile: { worth_it_id: 17 } },
        presenceLastSeenById: new Map(),
        PRESENCE_ONLINE_WINDOW_MS: 180000
    };
    vm.runInNewContext(profileUi.slice(start, end), sandbox);
    const classes = new Set(["primary-profile-presence-dot"]);
    const dot = {
        dataset: { worthItPresenceId: "17" },
        classList: {
            contains: name => classes.has(name),
            toggle(name, value) {
                if (value) classes.add(name);
                else classes.delete(name);
            }
        },
        setAttribute() {}
    };
    const recent = new Date().toISOString();
    const old = new Date(Date.now() - 600000).toISOString();
    const update = sandbox.updateWorthItPresenceNode;
    update(dot, recent, undefined);
    assert.equal(classes.has("is-hidden"), true);
    update(dot, recent, false);
    assert.equal(classes.has("is-hidden"), true);
    assert.equal(classes.has("is-online"), false);
    update(dot, recent, true);
    assert.equal(classes.has("is-hidden"), false);
    assert.equal(classes.has("is-online"), true);
    update(dot, old, true);
    assert.equal(classes.has("is-online"), false);
    assert.equal(classes.has("is-offline"), true);
});

test("an own-profile response that arrives after sign-out cannot restore the previous avatar", async () => {
    const start = profileUi.indexOf("async function getOwnProfileRow(");
    const end = profileUi.indexOf("async function getCurrentUser(", start);
    assert.ok(start >= 0 && end > start);
    const user = { id: "member" };
    const avatars = [];
    let finishRequest;
    const profileRequest = new Promise(resolve => { finishRequest = resolve; });
    const sandbox = {
        currentUser: user,
        currentOwnProfile: null,
        currentOwnProfileRequest: null,
        client: () => ({ rpc: () => profileRequest }),
        syncHeaderAvatar: profile => avatars.push(profile),
        refreshWorthItPresenceDisplay() {}
    };
    vm.runInNewContext(profileUi.slice(start, end), sandbox);
    const pending = sandbox.getOwnProfileRow(user, false);
    sandbox.currentUser = null;
    sandbox.currentOwnProfileRequest = null;
    finishRequest({ data: { worth_it_id: 17, avatar_url: "https://example.com/avatar.gif" } });
    assert.equal(await pending, null);
    assert.equal(sandbox.currentOwnProfile, null);
    assert.deepEqual(avatars, []);
});

test("member profiles keep the saved Custom Theme while preserving the uploaded banner underneath content", () => {
    assert.match(community, /const theme=selectedTheme/);
    assert.match(community, /setWorthItProfileThemeIsolation=function\(\)/);
    assert.match(community, /root\.classList\.remove\("worth-it-profile-theme-isolated"\)/);
    assert.match(themeCss, /profile-banner-active/);
    assert.match(themeCss, /worth-it-profile-stat/);
    assert.match(themeCss, /backdrop-filter: blur\(13px\)/);
    assert.match(themeCss, /worth-it-profile-cover\.has-banner/);
});

test("profile sections appear in Friends, Badges, Favorite Calculators order", () => {
    const friends = html.indexOf('id="worthItProfileFriendsPreview"');
    const badges = html.indexOf('id="worthItProfileBadgesSection"');
    const favorites = html.indexOf('id="worthItProfileFavouritesSection"');
    assert.ok(friends >= 0 && badges > friends && favorites > badges);
});

test("badge collections show every badge vertically and use an explicit read-only details dialog", () => {
    assert.match(profileUi, /badges\|\|\[\]\)\.filter\(badge=>badge&&badge\.earned===true&&badge\.equipped===true\)\.slice\(0,1\)/);
    assert.match(profileUi, /manage\.hidden=false/);
    assert.match(profileUi, /createWorthItBadgeTrigger\(badge,false\)/);
    assert.match(profileUi, /canEquip:info\.is_own_profile===true/);
    assert.match(profileUi, /badge\.how_to_get/);
    assert.match(profileUi, /badge\.type/);
    assert.match(profileUi, /badge\.duration/);
    assert.match(profileUi, /set_worth_it_profile_badge_equipped/);
    assert.match(profileUi, /worthItBadgeInfoClose/);
    assert.match(profileUi, /worthItBadgeInfoClose.*addEventListener\("click",closeWorthItBadgeInfo\)/);
    assert.match(html, /id="worthItBadgeInfoOverlay"/);
    assert.match(html, /id="worthItBadgeInfoClose"/);
    assert.match(ugcCss, /\.worth-it-profile-badge-row\.is-locked[\s\S]*?opacity:\.34/);
    assert.match(ugcCss, /backdrop-filter:blur\(14px\)/);
    assert.match(ugcCss, /\.worth-it-badge-info-close/);
    assert.doesNotMatch(ugcCss, /\.worth-it-badge-info-overlay[^}]*cursor:\s*pointer/);
});
