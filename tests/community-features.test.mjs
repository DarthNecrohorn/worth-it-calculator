import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html=read("index.html").replace(/\r\n/g,"\n"), js=read("community-features.js"), css=read("community-features.css");
const admin=read("admin-panel.js"), sql=read("supabase/worth-it-community-extras.sql");
const adminCss=read("feedback-admin-overlays.css");
const moderationDurationMigration=read("supabase/worth-it-community-moderation-warning-duration.sql");
const profileUi=read("profile-ui.js");
const settings=read("settings.js"), routing=read("routing.js");
const themeHoverMigration=read("supabase/worth-it-community-theme-hover.sql");
const themeHeaderMigration=read("supabase/worth-it-community-theme-header.sql");
const themeDesignMigration=read("supabase/worth-it-community-theme-design-system.sql");
const themeSaveMigration=read("supabase/worth-it-community-theme-z-save-rpc.sql");
const siteCss=read("style.css");
const themeSystemCss=read("site-theme-system.css");
const webShopCss=read("web-shop.css");
const ugcCss=read("ugc-calculators.css");
const ugcJs=read("ugc-calculators.js");
const setup=read("tests/fixtures/community-features-postgres-setup.sql");
const smoke=read("tests/fixtures/community-features-postgres-smoke.sql");
const actions=read("supabase/worth-it-chat-message-actions.sql");

test("profile and chat reports reuse the protected submission RPC",()=>{
 assert.ok(html.includes('id="worthItProfileReportButton"'));
 assert.ok(js.includes('submit_worth_it_user_report'));
 assert.ok(js.includes('email_confirmed_at'));
 assert.ok(js.includes('worthItReportReason'));
 assert.ok(js.includes('window.openWorthItUserReport=function(worthItId,displayName,username,returnFocus)'));
 assert.ok(js.includes('pendingReportTargetId'));
 assert.ok(js.includes('submitPreviewReport(targetId,reason,details,session,targetInfo)'));
});

test("chat report dialog sits above chat and returns focus to its opener when closed",()=>{
 assert.match(css,/\.worth-it-report-overlay\{position:fixed;inset:0;z-index:60020 !important/);
 assert.ok(js.includes("function closeReportDialog()"));
 assert.ok(js.includes("let pendingReportReturnFocus = null;"));
 assert.ok(js.includes("pendingReportReturnFocus=returnFocus?.isConnected?returnFocus:null;"));
 assert.ok(js.includes("returnFocus.focus({preventScroll:true})"));
 assert.ok(js.includes('const close=()=>closeReportDialog();'));
 assert.ok(js.includes("closeReportDialog();"));
});
test("owner-only report moderation has a database-side identity check",()=>{
 assert.ok(admin.includes('data-admin-section="reports"'));
 assert.ok(admin.includes("admin_update_worth_it_user_report"));
 assert.ok(sql.includes("auth.jwt()->>'email'"));
 assert.ok(sql.includes("revoke all on function public.admin_update_worth_it_user_report"));
 assert.ok(sql.includes("grant execute on function public.admin_update_worth_it_user_report"));
});

test("moderation warnings have no duration and custom durations are validated",()=>{
 assert.ok(admin.includes('class="admin-moderation-duration-label" hidden'));
 assert.ok(admin.includes('class="admin-moderation-type" onchange="updateWorthItModerationControls(this)"'));
 assert.ok(admin.includes('value="custom">Custom duration</option>'));
 assert.ok(admin.includes("durationLabel.hidden=isWarning"));
 assert.ok(admin.includes("durationSelect.disabled=isWarning"));
 assert.ok(admin.includes("customDuration.hidden=isWarning||durationSelect?.value!=='custom'"));
 assert.ok(admin.includes("window.updateWorthItModerationControls = updateWorthItModerationControls"));
 assert.ok(admin.includes("p_duration_seconds:durationConfig.durationSeconds"));
 assert.ok(admin.includes("p_is_permanent:durationConfig.isPermanent"));
 assert.ok(admin.includes("Custom duration must be between 1 minute and 10 years."));
 assert.ok(adminCss.includes(".admin-moderation-controls [hidden]{display:none !important;}"));
 assert.ok(adminCss.includes(".admin-moderation-custom-duration"));
 assert.ok(moderationDurationMigration.includes("(duration_seconds is null and expires_at is null)"));
 assert.ok(moderationDurationMigration.includes("a.expires_at is null or a.expires_at > now()"));
 assert.ok(moderationDurationMigration.includes("p_duration_seconds < 60"));
 assert.ok(moderationDurationMigration.includes("p_duration_seconds > 315360000"));

 const helperStart=admin.indexOf("    function getWorthItModerationDuration(");
 const helperEnd=admin.indexOf("\n    async function applyWorthItModeration",helperStart);
 assert.ok(helperStart>=0&&helperEnd>helperStart,"custom-duration resolver must be present");
 const getDuration=runInNewContext(admin.slice(helperStart,helperEnd)+"\ngetWorthItModerationDuration");
 const warning=getDuration({querySelector(){return null;}},"warning");
 assert.equal(warning.durationSeconds,null,"warnings must not carry a duration");
 assert.equal(warning.isPermanent,false);

 const customCard={
  querySelector(selector){
   if(selector===".admin-moderation-duration")return {value:"custom"};
   if(selector===".admin-moderation-custom-value")return {value:"2"};
   if(selector===".admin-moderation-custom-unit")return {value:"3600",selectedOptions:[{textContent:"Hours"}]};
   return null;
  }
 };
 const custom=getDuration(customCard,"mute");
 assert.equal(custom.durationSeconds,7200);
 assert.equal(custom.label,"2 hours");

 const permanentCard={querySelector(selector){
  if(selector===".admin-moderation-duration")return {value:"permanent"};
  return null;
 }};
 assert.equal(getDuration(permanentCard,"ban").isPermanent,true);
 assert.throws(()=>getDuration(permanentCard,"mute"),/Only account bans can be permanent/);

 const tooLongCard={querySelector(selector){
  if(selector===".admin-moderation-duration")return {value:"custom"};
  if(selector===".admin-moderation-custom-value")return {value:"11"};
  if(selector===".admin-moderation-custom-unit")return {value:"31536000",selectedOptions:[{textContent:"Years"}]};
  return null;
 }};
 assert.throws(()=>getDuration(tooLongCard,"ban"),/between 1 minute and 10 years/);
});
test("calculator favourites are stored per account with row-level ownership policies",()=>{
 assert.ok(js.includes("function ugcCalculatorId"));
 assert.ok(js.includes("function isUGCCalculatorCard"));
 assert.ok(js.includes('if(!favouritesUserId||!isUGCCalculatorCard(card))'));
 assert.ok(js.includes('return id?"ugc:"+id:""'));
 assert.ok(js.includes('if(!favouritesUserId){toast("Sign in to save a user-created calculator.")'));

 assert.ok(!html.includes('id="favoriteCalculatorsToggle"'),"The broken built-in calculator Favourites filter stays out of the toolbar.");
 assert.ok(js.includes("worth_it_calculator_favorites"));
 assert.ok(sql.includes("Users can view their own calculator favourites"));
 assert.ok(sql.includes("Users can save their own calculator favourites"));
 assert.ok(sql.includes("Users can remove their own calculator favourites"));
 assert.ok(js.includes('card.dataset.calculatorOrigin!=="ugc"'));
 assert.ok(js.includes('window.canInteractWithWorthItUGCCalculator'));
 assert.ok(js.includes('const allowed=["favorite","like","dislike","report"]'));
 assert.ok(js.includes('if(!favouritesUserId||!isUGCCalculatorCard(card))'));
 assert.ok(js.includes("window.applyCalculatorFilters?.__worthItFavouriteOriginal"));
 assert.ok(js.includes('.like("calculator_key","ugc:%")'));
 assert.ok(sql.includes("^ugc:[a-z0-9][a-z0-9_-]{0,62}$"));
 assert.ok(sql.includes("worth_it_calculator_favorites_ugc_key_check"));
});
test("Custom Themes expose full-site colours, typography and button/card styles",()=>{
 assert.ok(html.includes('id="worthItThemePrimary"'));
 assert.ok(html.includes('id="worthItThemeSecondary"'));
 assert.ok(html.includes('id="worthItThemeHover"'));
 assert.ok(html.includes('id="worthItThemeHeader"'));
 assert.ok(html.includes("Web Shop &amp; wallet background"));
 ["worthItThemeBackground","worthItThemeSurface","worthItThemeSurfaceAlt","worthItThemeText","worthItThemeHeading","worthItThemeMuted","worthItThemeLink","worthItThemeBorder"].forEach(id=>assert.ok(html.includes('id="'+id+'"')));
 ["worthItThemeFontFamily","worthItThemeHeadingStyle","worthItThemeBodyStyle","worthItThemeCorners","worthItThemeButtonStyle","worthItThemeCardStyle"].forEach(id=>assert.ok(html.includes('id="'+id+'"')));
 assert.ok(html.includes("PERSONAL WORKSPACE"));
 assert.ok(html.includes("Primary button"));
 assert.ok(html.includes("Example link"));
 assert.ok(js.includes("const THEME_COLOR_FIELDS"));
 assert.ok(js.includes("const THEME_SELECT_FIELDS"));
 assert.ok(js.includes('rpc("save_worth_it_custom_theme",{p_theme:theme})'));
 assert.ok(js.includes('select("theme_name,primary_color,secondary_color,hover_color,header_color,theme_config,updated_at")'));
 assert.ok(js.includes("--worth-it-theme-heading-font-family"));
 assert.ok(js.includes("--worth-it-theme-body-line-height"));
 assert.ok(js.includes("--worth-it-theme-link-color"));
 assert.ok(js.includes('root.dataset.worthItButtonStyle=theme.buttonStyle'));
 assert.ok(css.includes("data-worth-it-button-style=\"solid\""));
 assert.ok(css.includes(".worth-it-theme-preview-card"));
 assert.ok(css.includes("var(--worth-it-theme-heading-color)"));
 assert.ok(sql.includes("theme_config jsonb not null"));
 assert.ok(themeDesignMigration.includes("add column if not exists theme_config"));
 assert.ok(themeDesignMigration.includes("jsonb_typeof(theme_config) = 'object'"));
 assert.ok(smoke.includes("theme_config->>'fontFamily'='georgia'"));
 assert.ok(smoke.includes("non-object design token configuration"));
 assert.ok(js.includes("function validHex"));
 assert.ok(js.includes("function isCustomTheme"));
 assert.ok(html.includes('id="worthItThemePresetGrid"'));
 assert.ok(html.includes('id="worthItThemePreviewSwitcher"'));
 assert.ok(html.includes('id="worthItThemeUndoButton"'));
 assert.ok(html.includes('id="worthItThemeContrastAudit"'));
 assert.ok(html.includes('data-theme-reset-group="colours"'));
 ["worthItThemeFontSize","worthItThemeHeadingScale","worthItThemeLineHeight","worthItThemeButtonAnimation","worthItThemeHoverEffect","worthItThemeShadowIntensity","worthItThemeBorderThickness","worthItThemeFocusAppearance"].forEach(id=>assert.ok(html.includes('id="'+id+'"')));
 ["fontSize","headingScale","lineHeight","buttonAnimation","hoverEffect","shadowIntensity","borderThickness","focusAppearance"].forEach(key=>assert.ok(js.includes('"'+key+'"')));
 assert.ok(js.includes("const THEME_PRESETS"));
 assert.ok(js.includes("function renderThemeContrastAudit"));
 assert.ok(js.includes("function decorateThemeColourFields"));
 assert.ok(js.includes("function rememberRecentThemeColour"));
 assert.ok(js.includes("function undoThemeChanges"));
 assert.ok(css.includes(".worth-it-theme-preset-grid"));
 assert.ok(css.includes(".worth-it-theme-preview-switcher"));
 assert.ok(css.includes(".worth-it-theme-contrast-audit"));
 assert.ok(css.includes('data-worth-it-hover-effect="glow"'));

 assert.ok(html.includes('id="worthItThemePresetGrid"'));
 assert.ok(html.includes('id="worthItThemePreviewSwitcher"'));
 assert.ok(html.includes('id="worthItThemeUndoButton"'));
 assert.ok(html.includes('id="worthItThemeContrastAudit"'));
 assert.ok(html.includes('data-theme-reset-group="colours"'));
 ["worthItThemeFontSize","worthItThemeHeadingScale","worthItThemeLineHeight","worthItThemeButtonAnimation","worthItThemeHoverEffect","worthItThemeShadowIntensity","worthItThemeBorderThickness","worthItThemeFocusAppearance"].forEach(id=>assert.ok(html.includes('id="'+id+'"')));
 ["fontSize","headingScale","lineHeight","buttonAnimation","hoverEffect","shadowIntensity","borderThickness","focusAppearance"].forEach(key=>assert.ok(js.includes('"'+key+'"')));
 assert.ok(js.includes("const THEME_PRESETS"));
 assert.ok(js.includes("function renderThemeContrastAudit"));
 assert.ok(js.includes("function decorateThemeColourFields"));
 assert.ok(js.includes("function rememberRecentThemeColour"));
 assert.ok(js.includes("function undoThemeChanges"));
 assert.ok(css.includes(".worth-it-theme-preset-grid"));
 assert.ok(css.includes(".worth-it-theme-preview-switcher"));
 assert.ok(css.includes(".worth-it-theme-contrast-audit"));
 assert.ok(css.includes('data-worth-it-hover-effect="glow"'));

 assert.ok(js.includes("--worth-it-hover-glow"));
 assert.ok(themeSaveMigration.includes("p_theme ->> 'hover'"));
 assert.ok(themeSaveMigration.includes("hover_color = excluded.hover_color"));
 assert.ok(js.includes("window.resetWorthItCustomTheme=resetCustomTheme"));
 assert.ok(sql.includes("primary_color"));
 assert.ok(sql.includes("secondary_color"));
 assert.ok(themeHoverMigration.includes("add column if not exists hover_color"));
 assert.ok(themeHoverMigration.includes("worth_it_user_themes_hover_color_check"));
 assert.ok(themeHeaderMigration.includes("add column if not exists header_color"));
 assert.ok(themeHeaderMigration.includes("worth_it_user_themes_header_color_check"));
 assert.ok(themeSaveMigration.includes("p_theme ->> 'header'"));
 assert.ok(themeSaveMigration.includes("header_color = excluded.header_color"));
 assert.ok(js.includes("--worth-it-header-background"));
 assert.ok(smoke.includes("hover_color"));
 assert.ok(smoke.includes("header_color"));
 assert.ok(smoke.includes("#18243A"));
 assert.ok(smoke.includes("#FF8C42"));
 assert.ok(smoke.includes("invalid hover colour"));
 assert.ok(siteCss.includes("html[data-worth-it-custom-theme]{"));
 assert.ok(webShopCss.includes(".calc-economy-nav"));
 assert.ok(webShopCss.includes("--worth-it-header-foreground"));
 assert.ok(webShopCss.includes(".calc-wip-nav"));

 assert.ok(siteCss.includes(".worth-it-settings-kicker"));
 assert.ok(siteCss.includes("#profileNavBtn .auth-avatar"));
 assert.ok(siteCss.includes("#settingsPanel"));
 assert.ok(css.includes(".worth-it-theme-preview-card"));
 assert.ok(css.includes(".worth-it-theme-preview-secondary"));
 assert.ok(css.includes("html[data-worth-it-custom-theme] #marketsSection"));
 assert.ok(css.includes("--wt-section-card:linear-gradient"));
 assert.ok(css.includes("--wt-section-control:color-mix"));
 assert.ok(css.includes("html[data-worth-it-custom-theme] button:hover:not(:disabled)"));
 assert.ok(js.includes("removeLocal(scopedKey(THEME_KEY,userId))"));
 assert.ok(js.includes("return false;"));

});
test("everyone can preview Custom Themes in Settings, but only Premium can save them",()=>{
 assert.ok(html.includes('id="worthItThemeEditor">'));
 assert.ok(html.includes('id="settingsCustomThemePromo" role="note" hidden'));
 assert.ok(html.includes("Try every colour, font and style for free"));
 assert.ok(html.includes("Your preview lasts while Settings is open"));
 assert.ok(html.includes("Save it and keep it active across the whole website"));
 assert.ok(js.includes("if(editor)editor.hidden=false"));
 assert.ok(js.includes("if(locked)locked.hidden=themeEntitled"));
 assert.ok(js.includes("if(miniPromo)miniPromo.hidden=themeEntitled"));
 assert.ok(js.includes("Free live preview. Try colours, fonts, heading styles, buttons and corners."));
 assert.ok(js.includes("if(!themeEntitlementResolved||!themeEntitled)"));
 assert.ok(js.includes("window.openWorthItThemeUpgrade?.()"));
 assert.ok(js.includes("let savedTheme = DEFAULT_THEME"));
 assert.ok(js.includes("let themePreviewActive = false"));
 assert.ok(js.includes("window.setWorthItCustomThemeSettingsOpen=function(isOpen)"));
 assert.ok(js.includes("applyTheme(savedTheme)"));
 assert.ok(settings.includes("window.setWorthItCustomThemeSettingsOpen(true)"));
 assert.ok(settings.includes("window.refreshWorthItCustomTheme"));
 assert.ok(routing.includes("window.setWorthItCustomThemeSettingsOpen(false)"));
 assert.ok(js.includes("async function clearThemeAfterExpiry(userId,request)"));
 assert.ok(js.includes("await clearThemeAfterExpiry(userId,request)"));
 assert.ok(js.includes("scheduleThemeExpiry(wallet,userId)"));
 assert.ok(js.includes("premium_expires_at"));
 assert.ok(js.includes("Your Premium subscription is no longer active. Your saved Custom Theme was reset to the default."));
 assert.ok(js.includes("if(!walletResolved)"));
 assert.ok(js.includes("no saved theme has been changed"));
 assert.ok(js.includes("window.addEventListener(\"focus\",refreshThemeOnReturn)"));
});
test("custom themes stay active on public profile routes and after leaving",()=>{
 assert.ok(html.includes('root.classList.add("worth-it-profile-theme-isolated")'));
 assert.ok(js.includes("let activeTheme = DEFAULT_THEME"));
 assert.ok(js.includes("const theme=selectedTheme"));
 assert.ok(js.includes('root.classList.remove("worth-it-profile-theme-isolated")'));
 assert.ok(js.includes("window.setWorthItProfileThemeIsolation=function()"));
 assert.ok(js.includes("applyTheme(activeTheme)"));
 assert.ok(profileUi.includes("window.setWorthItProfileThemeIsolation(true)"));
 assert.ok(profileUi.includes("window.setWorthItProfileThemeIsolation(false)"));
});
test("existing chat soft-delete keeps tombstones and per-user history behaviour",()=>{
 assert.ok(actions.includes("deleted_at = now()"));
 assert.ok(actions.includes("set body = ''"));
 assert.ok(actions.includes("'is_deleted', m.deleted_at is not null"));
});
test("Community data keeps safe local fallbacks while Custom Theme account saves require verified RPC persistence",()=>{
 assert.ok(js.includes("isMissingCommunitySchema"));
 assert.ok(js.includes("favouritesRemoteAvailable===false"));
 assert.ok(js.includes("themeRemoteAvailable=false"));
 assert.ok(js.includes("scopedKey(FAVOURITES_KEY,userId)"));
 assert.ok(js.includes("scopedKey(THEME_KEY,userId)"));
 const saveStart=js.indexOf("async function saveCustomTheme()");
 const resetStart=js.indexOf("async function resetCustomTheme()",saveStart);
 const save=js.slice(saveStart,resetStart);
 assert.ok(save.includes('rpc("save_worth_it_custom_theme",{p_theme:theme})'));
 assert.ok(!save.includes("saved on this device only"));
});
test("Admin report list stays read-only when new moderation columns are absent",()=>{
 assert.ok(admin.includes("isCommunityReportMigrationMissing"));
 assert.ok(admin.includes("Live database reports are read-only in this Preview."));
 assert.ok(admin.includes("reviewed_at"));
 assert.ok(css.includes(".admin-user-report-readonly-note"));
});
test("Preview profile reports use local-only storage and can be moderated by the owner without DB writes",()=>{
 assert.ok(js.includes("COMMUNITY_PREVIEW_MODE"));
 assert.ok(js.includes("Preview test report saved locally"));
 assert.ok(js.includes("worthItPreviewReports:v1"));
 assert.ok(js.includes('session.user.email||"").trim().toLowerCase()!=="pedjasebez3545@gmail.com'));
 assert.ok(admin.includes("getWorthItPreviewReports"));
 assert.ok(admin.includes("moderateWorthItPreviewReport"));
 assert.ok(admin.includes("Live database reports are read-only in this Preview."));
});
test("community migration is designed for repeat execution and has postgres smoke coverage",()=>{
 assert.ok(sql.includes("add column if not exists admin_note"));
 assert.ok(setup.includes("create table if not exists public.worth_it_user_reports"));
 assert.ok(smoke.includes("unauthorised attempt"));
 assert.ok(smoke.includes("admin_update_worth_it_user_report"));
 assert.ok(smoke.includes("ordinary built-in calculator was allowed"));
 assert.ok(sql.includes("drop constraint if exists worth_it_calculator_favorites_ugc_key_check"));
});
test("Community data keeps safe local fallbacks while Custom Theme account saves require verified RPC persistence",()=>{
 assert.ok(js.includes("isMissingCommunitySchema"));
 assert.ok(js.includes("favouritesRemoteAvailable===false"));
 assert.ok(js.includes("themeRemoteAvailable=false"));
 assert.ok(js.includes("scopedKey(FAVOURITES_KEY,userId)"));
 assert.ok(js.includes("scopedKey(THEME_KEY,userId)"));
 const saveStart=js.indexOf("async function saveCustomTheme()");
 const resetStart=js.indexOf("async function resetCustomTheme()",saveStart);
 const save=js.slice(saveStart,resetStart);
 assert.ok(save.includes('rpc("save_worth_it_custom_theme",{p_theme:theme})'));
 assert.ok(!save.includes("saved on this device only"));
});
test("Admin report list stays read-only when new moderation columns are absent",()=>{
 assert.ok(admin.includes("isCommunityReportMigrationMissing"));
 assert.ok(admin.includes("Live database reports are read-only in this Preview."));
 assert.ok(admin.includes("reviewed_at"));
 assert.ok(css.includes(".admin-user-report-readonly-note"));
});
test("Preview profile reports use local-only storage and can be moderated by the owner without DB writes",()=>{
 assert.ok(js.includes("COMMUNITY_PREVIEW_MODE"));
 assert.ok(js.includes("Preview test report saved locally"));
 assert.ok(js.includes("worthItPreviewReports:v1"));
 assert.ok(js.includes('session.user.email||"").trim().toLowerCase()!=="pedjasebez3545@gmail.com'));
 assert.ok(admin.includes("getWorthItPreviewReports"));
 assert.ok(admin.includes("moderateWorthItPreviewReport"));
 assert.ok(admin.includes("Live database reports are read-only in this Preview."));
});
test("community migration is designed for repeat execution and has postgres smoke coverage",()=>{
 assert.ok(sql.includes("add column if not exists admin_note"));
 assert.ok(setup.includes("create table if not exists public.worth_it_user_reports"));
 assert.ok(smoke.includes("unauthorised attempt"));
 assert.ok(smoke.includes("admin_update_worth_it_user_report"));
 assert.ok(smoke.includes("ordinary built-in calculator was allowed"));
 assert.ok(sql.includes("drop constraint if exists worth_it_calculator_favorites_ugc_key_check"));
});


test("community slide and calculator pagination surfaces stay opaque and clearly paginated",()=>{
 assert.ok(html.includes("Each page shows 6 calculators on phones and 12 on computers."));
 assert.ok(ugcCss.includes("#ugcCommunitySection.calculator-explore-panel"));
 assert.ok(ugcCss.includes("background-color:var(--bg)"));
 assert.match(ugcJs,/community calculators · .* per page\. Use the page controls to browse more/);
});


test("Custom Theme includes 24 distinct extra presets with an accessible expandable collection",()=>{
 const extraIds=[
  "graphite","lavender-mist","terracotta","matcha","champagne","berry","arctic","retro","royal","mocha","sakura","neon-pulse",
  "cobalt-night","copper-dusk","glacier-blue","citrus-grove","plum-noir","coral-reef","sand-dune","cyberpunk","alpine-meadow","ruby-velvet","indigo-ink","pastel-pop"
 ];
 const extraNames=[
  "Graphite","Lavender Mist","Terracotta","Matcha","Champagne","Berry","Arctic","Retro","Royal","Mocha","Sakura","Neon Pulse",
  "Cobalt Night","Copper Dusk","Glacier Blue","Citrus Grove","Plum Noir","Coral Reef","Sand Dune","Cyberpunk","Alpine Meadow","Ruby Velvet","Indigo Ink","Pastel Pop"
 ];
 extraIds.forEach(id=>assert.ok(html.includes('data-theme-preset="'+id+'"'),"missing preset "+id));
 extraNames.forEach(name=>assert.ok(html.includes("<strong>"+name+"</strong>"),"missing preset label "+name));
 assert.equal((js.match(/group:"more"/g)||[]).length,24,"there must be exactly 24 additional theme definitions");
 assert.ok(html.includes("24 additional looks with their own colours, fonts and effects."));
 assert.ok(html.includes('id="worthItThemePresetMoreToggle"'));
 assert.ok(html.includes('id="worthItThemePresetMoreGrid"'));
 assert.ok(html.includes('aria-controls="worthItThemePresetMoreGrid"'));
 assert.ok(html.includes("View 24 more palette themes"));
 assert.ok(js.includes("function setMoreThemePresetsExpanded"));
 assert.ok(js.includes("View 24 more palette themes"));
 assert.ok(js.includes('THEME_PRESETS.some(preset=>preset.group==="more"'));
 assert.ok(css.includes(".worth-it-theme-preset-extra-grid"));
 assert.ok(css.includes("#worthItThemePresetMoreGrid[hidden]"));
});

test("Custom Theme editor and UGC Creator provide compact mobile controls without removing desktop options",()=>{
 assert.ok(js.includes("function setupMobileThemeAccordions"));
 assert.ok(js.includes('window.matchMedia?.("(max-width:700px)")'));
 assert.ok(js.includes("worth-it-theme-mobile-accordion-toggle"));
 assert.ok(css.includes(".worth-it-theme-mobile-accordion-content[hidden]"));
 assert.ok(css.includes(".worth-it-theme-preset-extra-grid{grid-template-columns:repeat(3"));
 assert.ok(ugcCss.includes(".ugc-maker-head{"));
 assert.ok(ugcCss.includes("position:sticky;top:-11px"));
 assert.ok(ugcCss.includes(".ugc-maker-card .ugc-maker-actions{"));
 assert.ok(ugcCss.includes("grid-template-columns:repeat(2,minmax(0,1fr))"));
});


test("Custom Theme is resolved before page content becomes visible",()=>{
 assert.ok(html.includes("worthItCustomTheme:v1:"));
 assert.ok(html.includes("sb-[a-z0-9]+-auth-token"));
 assert.ok(html.includes("worth_it_auth_remember_until_v1"));
 assert.ok(html.includes("worth-it-boot-background"));
 assert.ok(html.includes("html.worth-it-initial-paint body {\n    visibility: hidden !important;"));
 assert.ok(js.includes("let initialThemeHydrationPending"));
 assert.ok(js.includes("await window.worthItAuthReady"));
 assert.ok(js.includes("await loadThemeForSession()"));
 assert.ok(js.includes('classList.remove("worth-it-initial-paint")'));
 assert.ok(js.includes("themeRequest+=1"));
 assert.ok(js.includes("if(initialThemeHydrationPending||document.hidden)return;"));
});

test("Custom Theme text and controls use surface-specific accessible foregrounds",()=>{
 [
  "--worth-it-theme-page-text","--worth-it-theme-page-muted","--worth-it-theme-page-heading",
  "--worth-it-theme-page-link","--worth-it-theme-card-text","--worth-it-theme-card-muted",
  "--worth-it-theme-card-heading","--worth-it-theme-card-link","--worth-it-theme-surface-text",
  "--worth-it-theme-surface-muted","--worth-it-theme-soft-text","--worth-it-theme-soft-muted"
 ].forEach(token=>assert.ok(js.includes('setProperty("'+token+'"'),"missing computed theme token "+token));
 assert.ok(js.includes("accessibleThemeText(theme.text,[theme.background])"));
 assert.ok(js.includes("accessibleThemeText(theme.text,[cardSurface])"));
 assert.ok(js.includes("accessibleThemeText(theme.text,[theme.surface])"));
 assert.ok(themeSystemCss.includes("var(--worth-it-theme-page-text"));
 assert.ok(themeSystemCss.includes("var(--worth-it-theme-card-text"));
 assert.ok(themeSystemCss.includes("var(--worth-it-theme-surface-text"));
 assert.ok(themeSystemCss.includes("var(--worth-it-theme-soft-text"));
 assert.ok(themeSystemCss.includes("background: var(--card-solid) !important;"));
 assert.ok(themeSystemCss.includes("color: #FFFFFF !important;"));
 assert.ok(js.includes('"--worth-it-theme-card-text"'));
});

test("Custom Theme contrast fallback maintains WCAG AA text and gradient-button contrast",()=>{
 const extract=name=>{
  const start=js.indexOf("function "+name+"(");
  assert.ok(start>=0,"missing production helper "+name);
  const end=js.indexOf("\n}",start);
  assert.ok(end>start,"could not isolate production helper "+name);
  return js.slice(start,end+2);
 };
 const helpers=runInNewContext([
  "function validHex(value){return /^#[0-9a-f]{6}$/i.test(String(value||\"\"));}",
  extract("hexRgb"),extract("relativeLuminance"),extract("contrastRatio"),
  extract("accessibleThemeText"),extract("mixHex"),
  extract("accessibleButtonBackground"),extract("gradientForeground"),extract("contrastForeground"),
  "({accessibleThemeText,contrastRatio,accessibleButtonBackground,gradientForeground,contrastForeground,mixHex})"
 ].join("\n"));
 const surfaces=[
  "#FFFFFF","#F4F6FA","#E9EEF5","#080B18","#141A31","#1D1028",
  "#777777","#A7B3C6","#10B981","#F97316","#3157D5"
 ];
 for(const surface of surfaces){
  const foreground=helpers.accessibleThemeText("#AAB4D0",[surface]);
  assert.ok(helpers.contrastRatio(foreground,surface)>=4.5,
   "text contrast should pass on "+surface+" with "+foreground);
 }
 const gradients=[
  ["#8B5CF6","#38BDF8"],["#F97316","#EC4899"],["#10B981","#A3E635"],
  ["#777777","#999999"],["#F4F6FA","#FFFFFF"],["#101010","#202020"]
 ];
 const presetStart=js.indexOf("const THEME_PRESETS=[");
 const presetEnd=js.indexOf("\n];",presetStart);
 assert.ok(presetStart>=0&&presetEnd>presetStart,"the built-in Custom Theme palettes must be discoverable");
 const presets=runInNewContext(js.slice(presetStart,presetEnd+3)+"\nTHEME_PRESETS");
 assert.ok(presets.length>=18,"all built-in palettes should receive a contrast test");
 for(const preset of presets){
  const theme=preset.theme;
  const pageText=helpers.accessibleThemeText(theme.text,[theme.background]);
  const pageHeading=helpers.accessibleThemeText(theme.heading,[theme.background]);
  const pageLink=helpers.accessibleThemeText(theme.link,[theme.background]);
  assert.ok(helpers.contrastRatio(pageText,theme.background)>=4.5,preset.name+" page text");
  assert.ok(helpers.contrastRatio(pageHeading,theme.background)>=4.5,preset.name+" page heading");
  assert.ok(helpers.contrastRatio(pageLink,theme.background)>=4.5,preset.name+" page link");
  const cardStyle=theme.cardStyle||"glass";
  const cardAlpha=cardStyle==="flat"?0.68:cardStyle==="glass"?0.82:1;
  const cardBackground=helpers.mixHex(theme.background,cardStyle==="flat"?theme.surfaceAlt:theme.surface,cardAlpha);
  const cardText=helpers.accessibleThemeText(theme.text,[cardBackground]);
  const cardHeading=helpers.accessibleThemeText(theme.heading,[cardBackground]);
  assert.ok(helpers.contrastRatio(cardText,cardBackground)>=4.5,preset.name+" card text");
  assert.ok(helpers.contrastRatio(cardHeading,cardBackground)>=4.5,preset.name+" card heading");
  const inputText=helpers.accessibleThemeText(theme.text,[theme.surface]);
  assert.ok(helpers.contrastRatio(inputText,theme.surface)>=4.5,preset.name+" input text");
  const activeBackground=helpers.mixHex(theme.surface,theme.primary,0.18);
  const activeText=helpers.accessibleThemeText(theme.text,[activeBackground]);
  assert.ok(helpers.contrastRatio(activeText,activeBackground)>=4.5,preset.name+" active button");
  const solidForeground=helpers.contrastForeground(theme.primary);
  const solidBackground=helpers.accessibleButtonBackground(theme.primary,solidForeground);
  assert.ok(helpers.contrastRatio(solidForeground,solidBackground)>=4.5,preset.name+" solid button");
  const primaryText=helpers.gradientForeground(theme.primary,theme.secondary);
  const stops=[theme.primary,theme.secondary].map(colour=>helpers.accessibleButtonBackground(colour,primaryText));
  for(let step=0;step<=20;step+=1){
   const sample=helpers.mixHex(stops[0],stops[1],step/20);
   assert.ok(helpers.contrastRatio(primaryText,sample)>=4.5,preset.name+" gradient button step "+step);
  }
 }
 for(const [primary,secondary] of gradients){
  const foreground=helpers.gradientForeground(primary,secondary);
  const safeStops=[primary,secondary].map(endpoint=>helpers.accessibleButtonBackground(endpoint,foreground));
  for(let step=0;step<=20;step+=1){
   const sample=helpers.mixHex(safeStops[0],safeStops[1],step/20);
   assert.ok(helpers.contrastRatio(foreground,sample)>=4.5,
    "gradient button foreground must pass at step "+step+" on "+sample);
  }
 }
});
