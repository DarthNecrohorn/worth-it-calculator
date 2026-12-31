import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const community = readFileSync(new URL("../community-features.js", import.meta.url), "utf8");
const settings = readFileSync(new URL("../settings.js", import.meta.url), "utf8");
const themePremiumGate = readFileSync(new URL("../supabase/worth-it-community-theme-premium-gate.sql", import.meta.url), "utf8");
const themeLibraryMigration = readFileSync(new URL("../supabase/worth-it-community-theme-library.sql", import.meta.url), "utf8");

test("a returning Premium member's saved theme is applied synchronously before first paint", () => {
    const start = html.indexOf("function applyCachedThemeBootSnapshot");
    const end = html.indexOf("\n    try {", start);
    const boot = html.slice(start, end);
    assert.ok(start >= 0 && end > start, "the synchronous first-paint snapshot reader exists");
    assert.match(boot, /snapshot\.version !== 1/);
    assert.match(boot, /snapshot\.userId !== expectedUserId/);
    assert.match(boot, /cachedTheme = JSON\.parse\(localStorage\.getItem\("worthItCustomTheme:v1:" \+ expectedUserId\)/);
    assert.match(boot, /snapshot\.theme\[key\] !== referenceTheme\[key\]/);
    assert.match(boot, /\["premium", "premium_lite"\]\.includes\(plan\)/);
    assert.match(boot, /expiresAt > Date\.now\(\)/);
    assert.match(boot, /root\.style\.setProperty\(name, value\)/);
    assert.match(boot, /snapshot\.dataset\.worthItCustomTheme/);
    assert.match(html, /worthItCustomThemeBoot:v1:/);
    assert.match(html, /root\.classList\.add\("worth-it-initial-paint"\)/);
});

test("the early snapshot is only an expiring visual cache, not an entitlement grant", () => {
    const persist = community.match(/function persistThemeBootSnapshot\(value\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
    assert.ok(persist, "snapshot persistence function exists");
    assert.match(persist, /!themeEntitlementResolved/);
    assert.match(persist, /!themeEntitled/);
    assert.match(persist, /themePreviewActive/);
    assert.match(persist, /theme:cleanTheme\(value\)/);
    assert.match(persist, /expiresAt<=Date\.now\(\)/);
    assert.match(community, /persistThemeBootSnapshot\(selectedTheme\)/);
});

test("lost Premium access and explicit resets remove the cached theme snapshot", () => {
    const expiry = community.match(/async function clearThemeAfterExpiry\(userId,request\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
    assert.match(expiry, /removeLocal\(scopedKey\(THEME_BOOT_KEY,userId\)\)/);
    const reset = community.match(/async function resetCustomThemeFromSettings\(\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
    assert.match(reset, /clearLocalThemeState\(userId\)/);
    assert.match(reset, /markThemeResetPending\(knownUserId\)/);
});


test("network and timeout fallbacks reuse only a valid, unexpired theme while saved-theme actions remain locked", () => {
    const valid = community.match(/function readValidThemeBootSnapshot\(userId\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
    assert.ok(valid, "a validated Premium snapshot reader exists");
    assert.match(valid, /snapshot\.userId!==userId/);
    assert.match(valid, /expiry>Date\.now\(\)/);
    assert.match(community, /const validBootSnapshot=resetPending\?null:readValidThemeBootSnapshot\(bootstrapUserId\)/);
    assert.match(community, /validBootSnapshot\?readCachedCustomTheme\(/);
    const walletFailure = community.match(/if\(!walletResolved\)\s*\{([\s\S]*?)\n  \}/)?.[1] || "";
    assert.ok(walletFailure, "wallet verification failure branch exists");
    assert.match(walletFailure, /savedTheme=DEFAULT_THEME/);
    assert.match(walletFailure, /themeLibraryItems=\[\]/);
    assert.match(walletFailure, /readValidThemeBootSnapshot\(userId\)/);
    assert.match(walletFailure, /readCachedCustomTheme\(userId\)/);
    assert.match(walletFailure, /applyTheme\(freePreview\|\|bootstrapTheme\|\|DEFAULT_THEME\)/);
    assert.match(walletFailure, /const bootstrapTheme=validBootSnapshot\?readCachedCustomTheme\(userId\):null/);
    assert.match(walletFailure, /themeEntitlementResolved=false/);
});

test("the Custom Theme script cache key changes with the first-paint bootstrap", () => {
    assert.match(html, /theme-boot-snapshot=20261123a/);
});



test("saving a new preset invalidates older theme hydration and prevents concurrent loads", () => {
    assert.match(community, /let themeMutationInProgress = false/);
    assert.match(community, /let themeReloadAfterMutation = false/);
    const loadStart = community.indexOf("async function loadThemeForSession()");
    const loadBody = community.slice(loadStart, loadStart + 280);
    assert.match(loadBody, /themeMutationInProgress/);
    assert.match(loadBody, /themeReloadAfterMutation=true/);
    const saveStart = community.indexOf("async function saveCustomTheme()");
    const resetStart = community.indexOf("async function resetCustomTheme()", saveStart);
    const saveBody = community.slice(saveStart, resetStart);
    assert.match(saveBody, /\+\+themeRequest/);
    assert.match(saveBody, /themeMutationInProgress=true/);
    assert.match(saveBody, /finishThemeMutation\(\)/);
});

test("reset invalidates pending reads, removes both caches, and serializes with saves", () => {
    const resetStart = community.indexOf("async function resetCustomTheme()");
    const accountResetStart = community.indexOf("async function resetCustomThemeFromSettings()", resetStart);
    const resetBody = community.slice(resetStart, accountResetStart);
    assert.ok(resetBody.includes("++themeRequest"));
    assert.ok(resetBody.includes("themeMutationInProgress=true"));
    assert.ok(resetBody.includes("markThemeResetPending(knownUserId)"));
    assert.match(community, /function markThemeResetPending\(userId\)[\s\S]*?clearLocalThemeState\(userId\)/);
    assert.ok(resetBody.includes("finishThemeMutation()"));

    const accountReset = community.slice(accountResetStart, community.indexOf("// UGC cards", accountResetStart));
    assert.ok(accountReset.includes("sb()?.auth?.getSession?.()"));
    assert.ok(accountReset.includes("deleteAndVerifySavedTheme(userId)"));
    assert.ok(accountReset.includes("markThemeResetPending(knownUserId)"));
    assert.ok(accountReset.includes("finishThemeMutation()"));
});

test("theme script cache key is refreshed for the save/reset race fix", () => {
    assert.match(html, /theme-save-race=20261123a/);
});


test("Custom Theme save requires a verified database row and reports unconfirmed writes", () => {
    const saveStart = community.indexOf("async function saveCustomTheme()");
    const resetStart = community.indexOf("async function resetCustomTheme()", saveStart);
    const save = community.slice(saveStart, resetStart);
    assert.match(save, /\.select\("user_id,theme_name,primary_color,secondary_color,hover_color,header_color,theme_config,updated_at"\)/);
    assert.match(save, /\.single\(\)/);
    assert.match(save, /const confirmed=Boolean\(/);
    assert.match(save, /if\(!confirmed\)throw new Error/);
    assert.match(save, /Your latest theme is only a preview\. The account did not confirm that it was saved/);
});

test("Custom Theme reset clears snapshots and restores explicit standard Dark mode without a Premium gate", () => {
    const helperStart = community.indexOf("function applyStandardDarkTheme()");
    const resetStart = community.indexOf("async function resetCustomTheme()");
    const resetEnd = community.indexOf("async function resetCustomThemeFromSettings()", resetStart);
    const helper = community.slice(helperStart, resetStart);
    const reset = community.slice(resetStart, resetEnd);
    assert.match(helper, /applyTheme\(DEFAULT_THEME\)/);
    assert.match(helper, /root\.dataset\.theme="dark"/);
    assert.match(helper, /writeLocal\("worthItTheme","dark"\)/);
    assert.match(reset, /applyStandardDarkTheme\(\)/);
    assert.match(reset, /sb\(\)\?\.auth\?\.getSession\?\.\(\)/);
    assert.match(reset, /deleteAndVerifySavedTheme\(userId\)/);
    assert.doesNotMatch(reset, /if\(!themeEntitled/);
    assert.doesNotMatch(reset, /if\(!themeSettingsOpen/);
    assert.match(reset, /markThemeResetPending\(knownUserId\)/);
    assert.match(reset, /markThemeResetPending\(knownUserId\)/);
});

test("theme script cache key changes for the confirmed-save and unconditional-reset fix", () => {
    assert.match(html, /theme-committed-snapshot=20261123d/);
});


test("first paint does not reveal a cached Custom Theme while its account reset is pending", () => {
    assert.match(html, /const resetPending = localStorage\.getItem\("worthItCustomThemeResetPending:v1:" \+ sessionUserId\) === "1"/);
    assert.match(html, /const snapshot = resetPending \? null/);
    assert.match(html, /const snapshotApplied = !resetPending && applyCachedThemeBootSnapshot\(snapshot, sessionUserId\)/);
    assert.match(html, /root\.dataset\.theme = bootThemeMode/);
    assert.ok(html.indexOf("root.dataset.theme = bootThemeMode") > html.indexOf("applyCachedThemeBootSnapshot"));
});


test("first-paint cache key changes for the durable pending-reset guard", () => {
    assert.match(html, /theme-committed-snapshot=20261123d/);
});


test("pending reset always wins over cached themes when auth hydration fails or times out", () => {
    const unresolvedStart = community.indexOf("if(!sessionResolved)");
    const unresolvedEnd = community.indexOf("if(!userId)", unresolvedStart);
    const unresolved = community.slice(unresolvedStart, unresolvedEnd);
    assert.match(unresolved, /const resetPending=isThemeResetPending\(bootstrapUserId\)/);
    assert.match(unresolved, /resetPending\?DEFAULT_THEME/);
    const hydrateStart = community.indexOf("async function hydrateInitialThemeBeforePaint()");
    const hydrate = community.slice(hydrateStart, community.indexOf("function releaseInitialThemeCover()", hydrateStart));
    assert.match(hydrate, /const resetPending=isThemeResetPending\(bootstrapUserId\)/);
    assert.match(hydrate, /applyTheme\(resetPending\?DEFAULT_THEME/);
});


test("Custom Theme saves use one secure upsert RPC and independently verify the latest stored palette", () => {
    const saveStart = community.indexOf("async function saveCustomTheme()");
    const resetStart = community.indexOf("async function resetCustomTheme()", saveStart);
    const save = community.slice(saveStart, resetStart);
    assert.match(save, /auth\.getSession\(\)/);
    assert.match(save, /currentUserId!==themeUserId/);
    assert.match(save, /rpc\("save_worth_it_custom_theme",\{p_theme:theme\}\)/);
    assert.match(save, /\.select\("user_id,theme_name,primary_color,secondary_color,hover_color,header_color,theme_config,updated_at"\)/);
    assert.match(save, /\.eq\("user_id",themeUserId\)\.single\(\)/);
    assert.match(save, /The account still returned an older or incomplete Custom Theme after saving/);
    assert.doesNotMatch(save, /themeRemoteAvailable===false/);
    assert.doesNotMatch(save, /saved on this device only/);
});

test("secure Custom Theme save migration authorizes Premium and atomically updates existing rows", () => {
    const sql = readFileSync(new URL("../supabase/worth-it-community-theme-z-save-rpc.sql", import.meta.url), "utf8");
    assert.match(sql, /private\.worth_it_can_save_custom_theme\(\)/);
    assert.match(sql, /security invoker/);
    assert.doesNotMatch(sql, /security definer/);
    assert.match(sql, /on conflict \(user_id\) do update set/);
    assert.match(sql, /theme_config = excluded\.theme_config/);
    assert.match(sql, /grant execute on function public\.save_worth_it_custom_theme\(jsonb\) to authenticated/);
    assert.match(sql, /revoke all on function public\.save_worth_it_custom_theme\(jsonb\) from public, anon/);
    assert.match(sql, /notify pgrst, 'reload schema'/);
});


test("a stale remote theme read cannot roll back a newer independently verified save", () => {
    assert.match(community, /const THEME_COMMIT_KEY = "worthItCustomThemeCommit:v1:"/);
    assert.match(community, /function writeThemeCommit\(userId,updatedAt,theme\)/);
    assert.match(community, /writeThemeCommit\(themeUserId,persisted\.updated_at\|\|saved\.data\?\.updated_at,theme\)/);
    assert.match(community, /\.select\("theme_name,primary_color,secondary_color,hover_color,header_color,theme_config,updated_at"\)/);
    assert.match(community, /sameThemeSnapshot\(remoteTheme,commit\.theme\)/);
    assert.match(community, /last independently verified save/);
    assert.match(community, /isRemoteThemeRowNewerThanCommit\(commit,result\.data\.updated_at\)/);
    assert.match(community, /committedAt:Date\.now\(\)/);
    assert.match(community, /writeThemeCommit\(userId,result\.data\.updated_at,remoteTheme\)/);
    const hydrationStart = community.indexOf("async function loadThemeForSession()");
    const hydrationEnd = community.indexOf("function releaseInitialThemeCover()", hydrationStart);
    const hydration = community.slice(hydrationStart, hydrationEnd);
    assert.doesNotMatch(hydration, /removeLocal\(scopedKey\(THEME_COMMIT_KEY,userId\)\)/);
});

test("confirmed Custom Theme saves verify and retain the database update timestamp", () => {
    const saveStart = community.indexOf("async function saveCustomTheme()");
    const resetStart = community.indexOf("async function resetCustomTheme()", saveStart);
    const save = community.slice(saveStart, resetStart);
    assert.match(save, /theme_config,updated_at/);
    assert.match(save, /writeThemeCommit\(themeUserId,persisted\.updated_at\|\|saved\.data\?\.updated_at,theme\)/);
});


test("the last independently verified complete theme snapshot wins over stale or empty reads while accepting newer database rows", () => {
    assert.match(community, /function writeThemeCommit\(userId,updatedAt,theme\)/);
    assert.match(community, /theme:cleanTheme\(theme\)/);
    assert.match(community, /function sameThemeSnapshot\(left,right\)/);
    assert.match(community, /if\(commit\?\.theme\)\s*\{/);
    assert.match(community, /else if\(commit\?\.theme\)\s*\{[\s\S]*?A temporarily empty\/stale read must not turn a confirmed custom theme into Dark/);
    assert.match(community, /writeThemeCommit\(themeUserId,persisted\.updated_at\|\|saved\.data\?\.updated_at,theme\)/);
});

test("reset and expired entitlement clear the committed theme snapshot", () => {
    const clear = community.match(/function clearLocalThemeState\(userId\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
    assert.match(clear, /removeLocal\(scopedKey\(THEME_COMMIT_KEY,userId\)\)/);
    const expiry = community.match(/async function clearThemeAfterExpiry\(userId,request\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
    assert.match(expiry, /THEME_COMMIT_KEY/);
});



test("Custom Theme preview and save trust the visible Appearance editor, not a stale route flag", () => {
    assert.match(community, /function isThemeEditorVisible\(\)/);
    assert.match(community, /const page=\$\(\"settingsPage\"\),panel=\$\(\"appearanceSettingsPanel\"\),editor=\$\(\"worthItThemeEditor\"\)/);
    const saveStart = community.indexOf("async function saveCustomTheme()");
    const resetStart = community.indexOf("async function resetCustomTheme()", saveStart);
    const save = community.slice(saveStart, resetStart);
    assert.match(save, /if\(!isThemeEditorVisible\(\)\)/);
    assert.match(save, /themeSettingsOpen=true/);
    assert.match(community, /if\(!isThemeEditorVisible\(\)\)\{setThemeStatus\(\"Open Settings → Appearance & Accessibility to preview Custom Themes/);
});

test("a newer remote Custom Theme timestamp syncs across browsers, while older or equal reads cannot overwrite the local confirmed save", () => {
    const helper = community.match(/function isRemoteThemeRowNewerThanCommit\(commit,remoteUpdatedAt\)\s*\{[\s\S]*?\n\}/)?.[0] || "";
    assert.ok(helper, "the remote-vs-commit timestamp guard exists");
    const isNewer = vm.runInNewContext(helper + "; isRemoteThemeRowNewerThanCommit;", {});
    const commit = {
        updatedAt: Date.parse("2026-12-07T14:34:44.077Z"),
        theme: { name: "Locally confirmed theme" }
    };
    assert.equal(isNewer(commit, "2026-12-07T15:44:33.385842+00:00"), true);
    assert.equal(isNewer(commit, "2026-12-07T14:34:44.076Z"), false);
    assert.equal(isNewer(commit, "2026-12-07T14:34:44.077Z"), false);
    assert.equal(isNewer({ ...commit, updatedAt: 0 }, "2026-12-07T15:44:33.385842+00:00"), false);
    assert.equal(isNewer(null, "2026-12-07T15:44:33.385842+00:00"), false);
});


test("the paired first-paint snapshot change refreshes the cached Custom Theme script URL", () => {
    assert.match(html, /community-features\.js\?[^"]*ai-theme-prompt=20261224b/);
});


test("the first-paint boot snapshot accepts normalized themes against the last verified commit or legacy cache fields", () => {
    const start = html.indexOf("function applyCachedThemeBootSnapshot");
    const end = html.indexOf("\n    try {", start);
    const boot = html.slice(start, end);
    assert.match(boot, /worthItCustomThemeCommit:v1:/);
    assert.match(boot, /const referenceTheme = committedTheme \|\| cachedTheme \|\| snapshot\.theme/);
    assert.match(boot, /Object\.keys\(referenceTheme\)\.some\(key => snapshot\.theme\[key\] !== referenceTheme\[key\]\)/);
    assert.doesNotMatch(boot, /Object\.keys\(snapshot\.theme\)\.length !== Object\.keys\(cachedTheme\)\.length/);
});

test("legacy local themes are normalized before the new boot snapshot is persisted", () => {
    const start = community.indexOf("const raw=readLocal(scopedKey(THEME_KEY,userId))");
    const end = community.indexOf("applyTheme(livePreview||savedTheme);", start);
    const block = community.slice(start, end);
    assert.match(block, /savedTheme=raw\?cleanTheme\(JSON\.parse\(raw\)\):DEFAULT_THEME/);
    assert.match(block, /writeLocal\(scopedKey\(THEME_KEY,userId\),JSON\.stringify\(savedTheme\)\)/);
});

test("standard Dark/Light settings do not overwrite the theme during initial first-paint hydration", () => {
    const apply = settings.match(/function applySettings\(\)\s*\{([\s\S]*?)\n\s*\}/)?.[1] || "";
    assert.match(apply, /classList\.contains\("worth-it-initial-paint"\)/);
    assert.match(apply, /setTheme\(localStorage\.getItem\(THEME_KEY\)\s*\|\|\s*"dark"\)/);
});

test("My Themes exposes an external-AI prompt builder and a copy action", () => {
    assert.match(html, /id="worthItThemeAiDescription"/);
    assert.match(html, /id="worthItThemeCopyAiPromptButton"/);
    assert.match(html, /Leave this blank and the AI will invent a random, original theme/);
    assert.match(community, /function buildThemeAiPrompt\(description\)/);
    assert.match(community, /async function copyThemeAiPrompt\(\)/);
    assert.match(community, /worthItThemeCopyAiPromptButton.*addEventListener/);
    assert.match(community, /Copying AI theme prompts and importing designs requires active Premium Lite or Premium access/);
    assert.match(community, /Return exactly one complete JSON object and nothing else/);
    assert.match(community, /Return a flat top-level JSON object/);
    assert.match(community, /At least one theme value must differ from the default CalcaInfo theme/);
});


test("a temporary Premium wallet lookup failure keeps the unexpired confirmed theme visible without unlocking saved-theme actions", () => {
    const walletFailure = community.match(/if\(!walletResolved\)\s*\{([\s\S]*?)\n  \}/)?.[1] || "";
    assert.ok(walletFailure, "the wallet verification fallback exists");
    assert.match(walletFailure, /readValidThemeBootSnapshot\(userId\)/);
    assert.match(walletFailure, /readCachedCustomTheme\(userId\)/);
    assert.match(walletFailure, /applyTheme\(freePreview\|\|bootstrapTheme\|\|DEFAULT_THEME\)/);
    assert.match(walletFailure, /themeEntitled=false/);
    assert.match(walletFailure, /themeEntitlementResolved=false/);
    assert.match(walletFailure, /saved-theme actions stay locked/);
});

test("JSON theme import is not cancelled by a superseded library render and waits for the verified save", () => {
    assert.ok(community.includes("async function fetchThemeLibraryRows(userId)"));
    const start = community.indexOf("async function importThemeLibraryObject(parsed)");
    const end = community.indexOf("async function importThemeLibraryText()", start);
    const importer = community.slice(start, end);
    assert.ok(importer.includes("await fetchThemeLibraryRows(importUserId)"));
    assert.ok(importer.includes("await saveThemeToLibrary({...imported,name})"));
    assert.ok(importer.includes("themeEntitlementResolved"));
    assert.ok(importer.includes("themeImportInProgress"));
    assert.doesNotMatch(importer, /!await loadThemeLibrary\(/);
    assert.doesNotMatch(importer, /void saveThemeToLibrary\(/);
});

test("My Themes accepts pasted JSON directly beneath the AI prompt without requiring a file", () => {
    assert.ok(html.includes('id="worthItThemeJsonText"'));
    assert.ok(html.includes('id="worthItThemeImportTextButton"'));
    assert.ok(html.includes("Paste your theme JSON"));
    assert.ok(community.includes("function parseThemeImportPayload(value)"));
    assert.ok(community.includes("async function importThemeLibraryText()"));
    assert.ok(community.includes("importThemeLibraryObject(parsed)"));
    assert.ok(community.includes('worthItThemeImportTextButton")?.addEventListener'));
    assert.ok(community.includes("Paste the complete theme JSON into the field first"));
    assert.ok(community.includes("then paste the returned JSON into the field below and choose Import pasted JSON"));
});


test("a verified theme save refreshes My Themes directly and invalidates stale list reads", () => {
    const start = community.indexOf("async function saveThemeToLibrary(");
    const end = community.indexOf("function getLibraryTheme", start);
    const save = community.slice(start, end);
    assert.match(save, /const saveUserId=String\(themeUserId\|\|""\)/);
    assert.match(save, /\.select\("id,theme_name,theme_data,created_at,updated_at"\)\.eq\("user_id",saveUserId\)/);
    assert.match(save, /await fetchThemeLibraryRows\(saveUserId\)/);
    assert.match(save, /\+\+themeLibraryRequest/);
    assert.match(save, /themeLibraryItems=rows;renderThemeLibrary\(\)/);
    assert.doesNotMatch(save, /await loadThemeLibrary\(themeUserId\)/);
});


test("the refresh fallback prefers the last verified theme commit, then local cache, then the valid boot snapshot", () => {
    const reader = community.match(/function readCachedCustomTheme\(userId\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
    assert.ok(reader, "the cache fallback reader exists");
    assert.match(reader, /readThemeCommit\(userId\)\?\.theme/);
    assert.match(reader, /if\(isCustomTheme\(committed\)\)return cleanTheme\(committed\)/);
    assert.match(reader, /readLocal\(scopedKey\(THEME_KEY,userId\)\)/);
    assert.match(reader, /readValidThemeBootSnapshot\(userId\)/);
    assert.match(reader, /isCustomTheme\(snapshotTheme\)\?snapshotTheme:null/);
    assert.match(html, /const referenceTheme = committedTheme \|\| cachedTheme \|\| snapshot\.theme/);
});

test("the first paint chooses the saved Custom Theme color scheme before assigning data-theme", () => {
    const start = html.indexOf("(function () {");
    const end = html.indexOf("</script>", start);
    const bootstrap = html.slice(start, end);
    assert.ok(bootstrap.includes("function themeModeForBackground(value)"));
    assert.ok(bootstrap.includes("const snapshotApplied = !resetPending && applyCachedThemeBootSnapshot(snapshot, sessionUserId)"));
    assert.ok(bootstrap.includes("const themeForMode = committedTheme || cachedTheme || snapshot?.theme"));
    assert.ok(bootstrap.includes("root.dataset.theme = bootThemeMode"));
    assert.ok(!bootstrap.includes('root.dataset.theme = localStorage.getItem("worthItTheme")'));
    assert.ok(bootstrap.indexOf("root.dataset.theme = bootThemeMode") > bootstrap.indexOf("applyCachedThemeBootSnapshot"));
    assert.ok(html.includes("html.worth-it-initial-paint body *::before"));
    assert.ok(html.includes("animation: none !important"));
});

test("live Custom Theme application sets the CSS base mode from its palette and restores the standard preference", () => {
    const start = community.indexOf("function applyTheme(value){");
    const end = community.indexOf("\nfunction setThemeLibraryStatus", start);
    const apply = community.slice(start, end);
    assert.ok(apply.includes("const customThemeActive=isCustomTheme(theme)"));
    assert.ok(apply.includes("resolveThemeBaseMode(customThemeActive,theme.background,readLocal(\"worthItTheme\"))"));
    assert.ok(community.includes('customThemeActive\n  ?(relativeLuminance(background)>=0.42?"light":"dark")'));
    assert.ok(community.includes(':(String(standardPreference||"")==="light"?"light":"dark")'));
    assert.ok(apply.includes("root.dataset.theme=themeMode"));
});


test("the head bootstrap uses the Custom Theme's palette mode instead of the saved standard preference", () => {
    const scriptStart = html.indexOf("<script>");
    const scriptBodyStart = html.indexOf(">", scriptStart) + 1;
    const scriptEnd = html.indexOf("</script>", scriptBodyStart);
    assert.ok(scriptStart >= 0 && scriptEnd > scriptBodyStart, "the first-paint bootstrap script exists");
    const bootstrap = html.slice(scriptBodyStart, scriptEnd);
    const userId = "11111111-2222-4333-8444-555555555555";
    const customTheme = {
        name: "Amber Observatory",
        primary: "#D97706", secondary: "#0D9488", hover: "#B45309", header: "#1A1614",
        background: "#FBF7F2", surface: "#FFFFFF", surfaceAlt: "#F2EAE1",
        text: "#29221E", heading: "#14100E", muted: "#6B5E54", link: "#B45309",
        border: "#DFD4C8", fontFamily: "palatino", headingStyle: "editorial",
        bodyTextStyle: "humanist", bodyStyle: "comfortable", fontSize: "default",
        headingScale: "balanced", lineHeight: "relaxed", corners: "soft",
        buttonStyle: "solid", cardStyle: "solid", buttonAnimation: "subtle",
        hoverEffect: "lift", shadowIntensity: "soft", borderThickness: "thin",
        focusAppearance: "prominent"
    };
    const snapshot = {
        version: 1, userId, owner: true, plan: "owner",
        expiresAt: null, theme: customTheme, background: customTheme.background,
        properties: { "--bg": customTheme.background, "--text": customTheme.text },
        dataset: { worthItCustomTheme: customTheme.name }
    };
    const storage = initial => {
        const values = new Map(Object.entries(initial || {}));
        return {
            get length() { return values.size; },
            key(index) { return Array.from(values.keys())[index] ?? null; },
            getItem(key) { return values.has(key) ? values.get(key) : null; },
            setItem(key, value) { values.set(key, String(value)); },
            removeItem(key) { values.delete(key); }
        };
    };
    const run = (standardMode, options = {}) => {
        const local = storage({
            worthItTheme: standardMode,
            worth_it_auth_remember_until_v1: "0",
            ["worthItCustomThemeBoot:v1:" + userId]: JSON.stringify(snapshot),
            ["worthItCustomTheme:v1:" + userId]: JSON.stringify(customTheme),
            ...(options.resetPending ? { ["worthItCustomThemeResetPending:v1:" + userId]: "1" } : {})
        });
        const session = storage({
            "sb-test-auth-token": JSON.stringify({ currentSession: { user: { id: userId } } })
        });
        const attributes = new Set();
        const properties = {};
        const dataset = {};
        const root = {
            dataset,
            style: { setProperty(name, value) { properties[name] = value; } },
            classList: {
                add(name) { attributes.add(name); },
                contains(name) { return attributes.has(name); },
                remove(name) { attributes.delete(name); }
            }
        };
        const document = {
            documentElement: root,
            head: { appendChild() {} },
            createElement() { return {}; }
        };
        const window = { location: { pathname: "/" } };
        vm.runInNewContext(bootstrap, {
            document, window, localStorage: local, sessionStorage: session,
            Date, JSON, Math, String, Number, parseInt
        });
        return { dataset, properties, classes: attributes, local, session };
    };

    const lightPalette = run("dark");
    assert.equal(lightPalette.dataset.theme, "light");
    assert.equal(lightPalette.properties["--worth-it-theme-color-scheme"], "light");
    assert.equal(lightPalette.dataset.worthItCustomTheme, "Amber Observatory");
    assert.equal(lightPalette.properties["--worth-it-boot-background"], "#FBF7F2");
    assert.ok(lightPalette.classes.has("worth-it-initial-paint"));

    const darkPalette = {
        ...customTheme, name: "Midnight Observatory", background: "#1A1614"
    };
    const darkSnapshot = {
        ...snapshot, theme: darkPalette, background: darkPalette.background
    };
    const darkRunStorage = {
        worthItTheme: "light",
        worth_it_auth_remember_until_v1: "0",
        ["worthItCustomThemeBoot:v1:" + userId]: JSON.stringify(darkSnapshot),
        ["worthItCustomTheme:v1:" + userId]: JSON.stringify(darkPalette)
    };
    const darkLocal = storage(darkRunStorage);
    const darkSession = storage({ "sb-test-auth-token": JSON.stringify({ currentSession: { user: { id: userId } } }) });
    const darkRootAttrs = new Set();
    const darkRoot = {
        dataset: {},
        style: { setProperty(name, value) { this[name] = value; } },
        classList: { add(name) { darkRootAttrs.add(name); }, contains(name) { return darkRootAttrs.has(name); }, remove(name) { darkRootAttrs.delete(name); } }
    };
    vm.runInNewContext(bootstrap, {
        document: { documentElement: darkRoot, head: { appendChild() {} }, createElement() { return {}; } },
        window: { location: { pathname: "/" } }, localStorage: darkLocal, sessionStorage: darkSession,
        Date, JSON, Math, String, Number, parseInt
    });
    assert.equal(darkRoot.dataset.theme, "dark");
    assert.equal(darkRoot.style["--worth-it-theme-color-scheme"], "dark");
    assert.equal(darkRoot.style["--worth-it-boot-background"], "#1A1614");

    const resetLocal = storage({
        worthItTheme: "light",
        worth_it_auth_remember_until_v1: "0",
        ["worthItCustomThemeBoot:v1:" + userId]: JSON.stringify(snapshot),
        ["worthItCustomTheme:v1:" + userId]: JSON.stringify(customTheme),
        ["worthItCustomThemeResetPending:v1:" + userId]: "1"
    });
    const resetRoot = {
        dataset: {},
        style: { setProperty(name, value) { this[name] = value; } },
        classList: { add() {}, contains() { return false; }, remove() {} }
    };
    vm.runInNewContext(bootstrap, {
        document: { documentElement: resetRoot, head: { appendChild() {} }, createElement() { return {}; } },
        window: { location: { pathname: "/" } }, localStorage: resetLocal, sessionStorage: storage({ "sb-test-auth-token": JSON.stringify({ currentSession: { user: { id: userId } } }) }),
        Date, JSON, Math, String, Number, parseInt
    });
    assert.equal(resetRoot.dataset.theme, "light", "a pending reset must ignore the saved Custom Theme");
    assert.equal(resetRoot.dataset.worthItCustomTheme, undefined);
});

test("the Custom Theme base-mode helper distinguishes palette lightness from the standard preference", () => {
    const extract = name => {
        const match = community.match(new RegExp("function " + name + "\\([^)]*\\)\\s*\\{[\\s\\S]*?\\n\\}"));
        assert.ok(match, name + " exists");
        return match[0];
    };
    const source = [
        extract("hexRgb"), extract("relativeLuminance"), extract("resolveThemeBaseMode"),
        "resolveThemeBaseMode"
    ].join("\n");
    const resolve = vm.runInNewContext(source, {});
    assert.equal(resolve(true, "#FBF7F2", "dark"), "light");
    assert.equal(resolve(true, "#1A1614", "light"), "dark");
    assert.equal(resolve(false, "#FBF7F2", "light"), "light");
    assert.equal(resolve(false, "#070B14", "dark"), "dark");
});


test("theme access permits Owner and only unexpired Premium or Premium Lite subscriptions", () => {
    const start = community.indexOf("function hasPremiumThemeAccess(wallet){");
    const end = community.indexOf("\n}", start);
    assert.ok(start >= 0 && end > start, "the single Premium entitlement helper exists");
    const helper = community.slice(start, end + 2);
    const hasAccess = vm.runInNewContext(helper + "\nhasPremiumThemeAccess", { Date });
    const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const expired = new Date(Date.now() - 1000).toISOString();

    assert.equal(hasAccess({ is_owner: true, premium_plan: "free", premium_expires_at: expired }), true);
    assert.equal(hasAccess({ is_owner: false, premium_plan: "premium", premium_expires_at: future }), true);
    assert.equal(hasAccess({ is_owner: false, premium_plan: "premium_lite", premium_expires_at: future }), true);
    assert.equal(hasAccess({ is_owner: false, premium_plan: "premium", premium_expires_at: expired }), false);
    assert.equal(hasAccess({ is_owner: false, premium_plan: "premium_lite", premium_expires_at: expired }), false);
    assert.equal(hasAccess({ is_owner: false, premium_plan: "free", premium_expires_at: future }), false);
    assert.equal(hasAccess({ is_owner: false, premium_plan: "premium", premium_expires_at: null }), false);
});

test("file and pasted JSON imports share the same active-entitlement gate before any library read or save", () => {
    const sharedStart = community.indexOf("async function importThemeLibraryObject(parsed)");
    const textStart = community.indexOf("async function importThemeLibraryText()", sharedStart);
    const fileStart = community.indexOf("function importThemeLibraryFile(file)", textStart);
    const deleteStart = community.indexOf("async function deleteThemeLibraryItem", fileStart);
    assert.ok(sharedStart >= 0 && textStart > sharedStart && fileStart > textStart && deleteStart > fileStart);

    const shared = community.slice(sharedStart, textStart);
    const textImport = community.slice(textStart, fileStart);
    const fileImport = community.slice(fileStart, deleteStart);
    const gate = shared.indexOf("if(!themeEntitlementResolved||!themeEntitled)");
    const read = shared.indexOf("await fetchThemeLibraryRows(importUserId)");
    const save = shared.indexOf("await saveThemeToLibrary({...imported,name})");
    assert.ok(gate >= 0 && read > gate && save > gate, "Premium entitlement must be confirmed before reading or saving");
    assert.ok(textImport.includes("await importThemeLibraryObject(parsed)"));
    assert.ok(fileImport.includes("await importThemeLibraryObject(parsed)"));
    assert.ok(community.includes("if(wallet.is_owner===true)return true"));
    assert.ok(community.includes("expiry>Date.now()"));
});

test("database RLS, trigger and save RPC enforce active Premium plans while exempting the owner", () => {
    assert.ok(themePremiumGate.includes("wallet.premium_plan in ('premium_lite', 'premium')"));
    assert.ok(themePremiumGate.includes("wallet.premium_expires_at > pg_catalog.now()"));
    assert.ok(themePremiumGate.includes("auth.jwt() ->> 'email'"));
    assert.ok(themePremiumGate.includes("pedjasebez3545@gmail.com"));
    assert.ok(themeLibraryMigration.includes("private.worth_it_can_save_custom_theme()"));
    assert.ok(themeLibraryMigration.includes('create policy "Active Premium users can view their own saved custom themes"'));
    assert.ok(themeLibraryMigration.includes("create trigger worth_it_user_theme_library_guard_write"));
    assert.ok(themeLibraryMigration.includes("create or replace function public.save_worth_it_theme_library(p_theme jsonb)"));
});
