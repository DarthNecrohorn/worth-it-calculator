import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const html = read("index.html");
const js = read("community-features.js");
const css = read("community-features.css");
const migration = read("supabase/worth-it-community-theme-library.sql");

test("Custom Theme Studio gives each design area its own accessible panel", () => {
    for (const tab of ["presets", "colors", "typography", "effects", "accessibility", "library"]) {
        assert.ok(html.includes('data-theme-studio-tab="' + tab + '"'), "missing Studio tab " + tab);
        assert.ok(html.includes('data-theme-studio-panel="' + tab + '"'), "missing Studio panel " + tab);
    }
    assert.ok(html.includes('id="worthItThemeStudioNav"'));
    assert.ok(html.includes('role="tabpanel" aria-labelledby="worthItThemeTabPresets"'));
    assert.ok(html.includes('aria-controls="worthItThemePanelLibrary"'));
    assert.ok(js.includes('event.key==="ArrowRight"'));
    assert.ok(js.includes('event.key==="ArrowLeft"'));
    assert.ok(js.includes('event.key==="Home"'));
    assert.ok(js.includes('event.key==="End"'));
    assert.ok(html.includes('id="worthItThemePreview"'));
    assert.ok(html.includes('id="worthItThemeActiveStatus"'));
    assert.ok(css.includes(".worth-it-theme-studio-nav"));
    assert.ok(css.includes(".worth-it-theme-studio-preview"));
    assert.ok(css.includes("@media(max-width:700px)"));
});

test("the existing complete editor, palette collection and preview modes remain available", () => {
    for (const id of [
        "worthItThemePrimary", "worthItThemeSecondary", "worthItThemeHover", "worthItThemeHeader",
        "worthItThemeBackground", "worthItThemeSurface", "worthItThemeSurfaceAlt",
        "worthItThemeText", "worthItThemeHeading", "worthItThemeMuted", "worthItThemeLink",
        "worthItThemeBorder", "worthItThemeFontFamily", "worthItThemeHeadingStyle",
        "worthItThemeBodyTextStyle", "worthItThemeBodyStyle", "worthItThemeFontSize",
        "worthItThemeHeadingScale", "worthItThemeLineHeight", "worthItThemeCorners",
        "worthItThemeButtonStyle", "worthItThemeCardStyle", "worthItThemeButtonAnimation",
        "worthItThemeHoverEffect", "worthItThemeShadowIntensity", "worthItThemeBorderThickness",
        "worthItThemeFocusAppearance"
    ]) assert.ok(html.includes('id="' + id + '"'), "missing existing control " + id);
    assert.equal((js.match(/group:"more"/g) || []).length, 24);
    for (const mode of ["website", "calculator", "shop", "chat", "cards", "forms"]) {
        assert.ok(html.includes('data-theme-preview-view="' + mode + '"'));
    }
});

test("the palette generator and contrast quality check use the current editor settings", () => {
    assert.ok(html.includes('id="worthItThemeGeneratePalette"'));
    assert.ok(html.includes('id="worthItThemeQualityCheck"'));
    assert.ok(js.includes("function generateMatchingThemePalette"));
    assert.ok(js.includes("function hexToHsl"));
    assert.ok(js.includes("function hslToHex"));
    assert.ok(js.includes("function renderThemeQualityCheck"));
    assert.ok(js.includes("function themeContrastAuditPairs(theme)"));
    assert.ok(js.includes("contrastRatio(fg,bg)>=4.5"));
    assert.ok(js.includes('["Navigation",contrastForeground(theme.header),theme.header]'));
    assert.ok(js.includes('["Primary button",contrastForeground(theme.primary),theme.primary]'));
    assert.ok(html.includes('id="worthItThemeFixContrast"'));
    assert.ok(js.includes("function fixThemeContrast"));
    assert.ok(js.includes("function redoThemeChanges"));
    assert.ok(html.includes('id="worthItThemeRedoButton"'));
    assert.ok(html.includes('id="worthItThemeUnsavedStatus"'));
    assert.ok(js.includes("worth-it-theme-library-swatches"));
    assert.ok(js.includes('setProperty("background-color",value,"important")'));
    assert.ok(js.includes("const seen=new Set()"));
    assert.ok(css.includes(".worth-it-theme-recent-swatches .worth-it-theme-recent-swatch"));
    assert.ok(css.includes("background:var(--worth-it-recent-swatch-color)!important"));
    assert.ok(html.includes("Available to Guests too; generation only changes the temporary live preview"));
    assert.ok(html.includes("Each swatch keeps its own colour."));
    assert.match(js,/primary:theme\.primary/);
});

test("theme library actions require verified active Premium and keep ownership scoped", () => {
    assert.ok(html.includes('id="worthItThemeLibrarySaveButton"'));
    assert.ok(html.includes('id="worthItThemeImportButton"'));
    assert.ok(html.includes('id="worthItThemeImportFile"'));
    assert.ok(html.includes('id="worthItThemeJsonText"'));
    assert.ok(html.includes('id="worthItThemeImportTextButton"'));
    for (const fn of [
        "function loadThemeLibrary", "function saveThemeToLibrary", "function activateThemeLibraryItem",
        "function duplicateThemeLibraryItem", "function exportThemeLibraryItem",
        "function importThemeLibraryFile", "function deleteThemeLibraryItem"
    ]) assert.ok(js.includes(fn), "missing " + fn);
    assert.ok(js.includes('rpc("save_worth_it_theme_library",{p_theme:theme})'));
    assert.ok(js.includes('from("worth_it_user_theme_library")'));
    assert.ok(js.includes("await fetchThemeLibraryRows(importUserId)"));
    assert.ok(js.includes("await saveThemeToLibrary({...imported,name})"));
    assert.ok(js.includes("await fetchThemeLibraryRows(saveUserId)"));
    assert.ok(js.includes("++themeLibraryRequest"));
    assert.match(js,/async function loadThemeLibrary[\s\S]*?return true/);
    assert.ok(js.includes('if(!themeEntitlementResolved||!themeEntitled)'));
    assert.ok(migration.includes("unique (user_id, theme_name)"));
    assert.ok(migration.includes("v_count >= 24"));
    assert.ok(migration.includes("auth.uid()) = user_id"));
    assert.ok(migration.includes("private.worth_it_guard_theme_library_write()"));
    assert.ok(migration.indexOf("drop trigger if exists worth_it_user_theme_library_guard_write") < migration.indexOf("insert into public.worth_it_user_theme_library"));
    assert.ok(migration.includes("drop policy if exists"));
    assert.ok(migration.includes("before insert or update on public.worth_it_user_theme_library"));
    assert.ok(migration.includes("pg_advisory_xact_lock"));
    assert.ok(migration.includes("security invoker"));
    assert.ok(migration.includes("revoke all on function private.worth_it_guard_theme_library_write() from public, anon, authenticated"));
});

test("expired subscriptions remain locked while a valid confirmed appearance can survive a temporary verification failure", () => {
    assert.ok(migration.includes("Active Premium users can view their own saved custom themes"));
    assert.ok(migration.includes("private.worth_it_can_save_custom_theme()"));
    assert.ok(migration.includes("Active Premium users can view their own custom theme"));
    assert.ok(js.includes("My Themes is locked. Saved designs are kept securely"));
    assert.ok(js.includes("My Themes and saved-theme actions stay locked until account access is confirmed"));
    const walletFailure = js.match(/if\(!walletResolved\)\s*\{([\s\S]*?)\n  \}/)?.[1] || "";
    assert.ok(walletFailure.includes("readValidThemeBootSnapshot(userId)"));
    assert.ok(walletFailure.includes("themeEntitled=false"));
    assert.ok(walletFailure.includes("themeEntitlementResolved=false"));
    assert.ok(walletFailure.includes("themeLibraryItems=[];renderThemeLibrary()"));
    const expiry = js.match(/async function clearThemeAfterExpiry\(userId,request\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
    assert.ok(expiry.includes("removeLocal(scopedKey(THEME_KEY,userId))"));
    assert.ok(expiry.includes("removeLocal(scopedKey(THEME_BOOT_KEY,userId))"));
    assert.ok(!expiry.includes('.from("worth_it_user_themes").delete()'));
    assert.ok(js.includes("livePreviewMatchesSavedTheme"));
    assert.ok(js.includes('rpc("delete_worth_it_custom_theme")'));
    assert.ok(migration.includes("create or replace function public.delete_worth_it_custom_theme()"));
    assert.ok(migration.includes("revoke all on function public.delete_worth_it_custom_theme() from public, anon"));
    assert.ok(migration.includes("grant execute on function public.delete_worth_it_custom_theme() to authenticated"));
    assert.ok(js.includes("applyTheme(freePreview||DEFAULT_THEME)"));
});

test("the library migration carries forward existing saved designs without deleting them", () => {
    assert.ok(migration.includes("insert into public.worth_it_user_theme_library"));
    assert.ok(migration.includes("from public.worth_it_user_themes as current_theme"));
    assert.ok(migration.includes("on conflict (user_id, theme_name) do nothing"));
    assert.ok(migration.includes("on delete cascade"));
});

test("Owner access is permanent while subscriptions are required for other plans", () => {
    assert.ok(js.includes("if(wallet.is_owner===true)return true"));
    assert.ok(js.includes('["premium","premium_lite"].includes(plan)'));
    assert.ok(js.includes("expiry>Date.now()"));
    assert.ok(migration.includes("private.worth_it_can_save_custom_theme()"));
});

test("switching accounts clears the previous user's theme library before wallet verification", () => {
    const helper = js.match(/function resetThemeLibraryAccessForAccountSwitch\(nextUserId\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
    assert.ok(helper, "a dedicated account-switch cleanup exists");
    for (const expected of [
        "themeUserId=String(nextUserId||\"\")",
        "++themeLibraryRequest",
        "themeLibraryItems=[]",
        "themeEntitled=false",
        "themeEntitlementResolved=false",
        "themeBootAccess=null",
        "updateThemeAccessUI()",
        "renderThemeLibrary()"
    ]) assert.ok(helper.includes(expected), "account-switch cleanup must include " + expected);

    const start = js.indexOf("async function loadThemeForSession(){");
    const end = js.indexOf("\n}\nfunction releaseInitialThemeCover", start);
    assert.ok(start >= 0 && end > start, "theme session hydration function exists");
    const session = js.slice(start, end);
    const switchAt = session.indexOf("if(previousThemeUserId&&previousThemeUserId!==userId){");
    const walletAt = session.indexOf("wallet=await window.refreshWorthItCalcWallet");
    assert.ok(switchAt >= 0 && walletAt > switchAt, "account change is handled before the new wallet request");
    assert.ok(session.slice(switchAt, walletAt).includes("resetThemeLibraryAccessForAccountSwitch(userId)"));

    const authListener = js.match(/onAuthStateChange\(\(_event,session\)=>\{([\s\S]*?)\n \}\);/)?.[1] || "";
    assert.ok(authListener, "Supabase auth listener receives the next session");
    assert.ok(authListener.indexOf("resetThemeLibraryAccessForAccountSwitch(nextUserId)") < authListener.indexOf("setTimeout("),
        "private rows are cleared synchronously before asynchronous session refresh");
});

test("unverified sessions hide cached library rows and block deletion", () => {
    const session = js.match(/if\(!sessionResolved\)\s*\{([\s\S]*?)\n  \}/)?.[1] || "";
    assert.ok(session, "session-verification failure branch exists");
    assert.ok(session.indexOf("++themeLibraryRequest") < session.indexOf("themeLibraryItems=[]"));
    assert.ok(session.includes("themeEntitlementResolved=false"));
    assert.ok(session.includes("renderThemeLibrary()"));

    const remove = js.match(/async function deleteThemeLibraryItem\(id\)\s*\{([\s\S]*?)\n\}/)?.[1] || "";
    const gate = remove.indexOf("if(!themeEntitlementResolved||!themeEntitled)");
    const deletion = remove.indexOf('.from("worth_it_user_theme_library").delete()');
    assert.ok(gate >= 0 && deletion > gate, "deletion must fail closed before reaching the database");
});

test("the pasted JSON editor is compact, readable and responsive inside My Themes", () => {
    assert.ok(html.includes("Paste your theme JSON"));
    assert.ok(html.includes("No separate file is needed."));
    assert.ok(js.includes("async function importThemeLibraryText()"));
    assert.ok(js.includes("async function importThemeLibraryObject(parsed)"));
    assert.ok(css.includes(".worth-it-theme-json-import"));
    assert.ok(css.includes("font-family:ui-monospace"));
    assert.ok(css.includes("@media(max-width:700px)"));
});
