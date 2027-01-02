import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const app = read("app.js");
const shopCss = read("web-shop.css");
const ugcCss = read("ugc-calculators.css");
const economy = read("calc-economy.js");
const sql = read("supabase/calc-economy.sql");
const themeGate = read("supabase/worth-it-community-theme-premium-gate.sql");
const navTheme = read("site-theme-system.css");
const economyFollowup = read("supabase/calc-economy-followup.sql");
const creatorEarnings = read("supabase/worth-it-ugc-creator-earnings.sql");
const creatorPriceCap = read("supabase/worth-it-ugc-creator-earnings-price-cap.sql");
const ugc = read("ugc-calculators.js");
const aiMaker = read("functions/api/ugc-maker.js");
const aiChatApi = read("functions/api/ai-chat.js");
const aiChatUi = read("ai-ui.js");
const aiUgcDisable = read("supabase/worth-it-ugc-ai-creator-disable.sql");
const mediaApi = read("functions/api/chat-media.js");
const chat = read("chat-ui.js");
const profile = read("profile-ui.js");
const admin = read("admin-panel.js");
const routes = read("routing.js");

test("Web Shop and CALC balance stay grouped beside the logo while Explore is a separate sidebar", () => {
    const headerStart = html.indexOf('<nav class="nav">');
    const headerEnd = html.indexOf("</nav>", headerStart);
    const header = html.slice(headerStart, headerEnd);
    const menu = html.indexOf('id="navLinks"');
    const logo = header.indexOf('class="logo"');
    const webShop = header.indexOf('id="worthItWebShopButton"');
    const balance = header.indexOf('id="worthItCalcWalletButton"');
    const wip = header.indexOf('id="worthItWipWalletButton"');
    assert.ok(headerStart >= 0 && logo >= 0 && logo < webShop && webShop < balance && balance < wip);
    assert.ok(menu >= 0 && menu < headerStart, "Explore is outside and before the header in the sidebar");
    assert.ok(!header.includes('id="navLinks"'), "the header no longer owns an independent drawer");
    assert.match(html, /id="worthItCalcWalletUnit">CALC/);
    assert.match(html, /id="worthItWipWalletButton"[^>]*onclick="openWebShop\('subscriptions'\)"/);
    const economyNav = html.match(/<div[^>]*class="calc-economy-nav"[^>]*>/)?.[0] || "";
    const wipButton = html.match(/<button[^>]*id="worthItWipWalletButton"[^>]*>/)?.[0] || "";
    assert.match(economyNav, /\shidden(?:\s|>)/, "the complete wallet group starts hidden until auth resolves");
    assert.match(wipButton, /\shidden(?:\s|>)/, "WIP stays hidden until signed-in wallet state is confirmed");
    assert.match(html, /class="calc-wip-use">Premium Lite/);
    assert.match(html, /id="webShopSection"/);
    assert.match(routes, /"\/shop": "openDiscounts"/);
    assert.match(economy, /"shipTrackingSection","profileSection","discountsSection","worthItProfileDescriptionSection"/);
    assert.match(html, /data-webshop-category="currency"/);
    assert.match(html, /data-webshop-category="subscriptions"/);
    assert.match(routes, /"\/web-shop": "openWebShop"/);
    assert.match(html, /Buying is completely optional/);
    assert.match(html, /Free users receive 1 CALC and 1 WIP daily/);
    assert.match(html, /50 <small>WIP \/ 15 days<\/small>/);
    assert.match(html, /Every signed-in account earns 1 WIP per UTC day/);
    assert.match(economy, /state\.is_guest \? "CALC Lite" : "CALC"/);
    assert.match(economy, /const guestView = state \? state\.is_guest === true : !signedInAccount/);
    assert.match(economy, /const hideShopForGuest = !authResolved || guestView;[\s\S]*?shopButton\.hidden = hideShopForGuest/);
    assert.match(economy, /shopButton\.style\.display = hideShopForGuest \? "none" : ""/);
    assert.match(economy, /signedInAccount \? "CALC" : "CALC Lite"/);
    assert.match(economy, /Your Guest Lite CALC Lite balance is temporarily unavailable/);
    assert.match(economy, /wipButton\.hidden = !showWip/);
    assert.match(economy, /WIP rewards and balances are waiting for the CALC economy SQL migration/);
    assert.match(economy, /Wallet unavailable · calculation disabled/);
    assert.match(economy, /button\.disabled = !state/);
    assert.match(economy, /CALC account billing is not available in this Preview database yet/);
    assert.match(economy, /No calculation was run and no currency was charged/);
    assert.match(economy, /Pay 0\.1 " \+ currency \+ " to calculate/);
    assert.match(html, /0\.5 CALC Lite per UTC day/);
    assert.match(html, /WIP is the only currency used to activate Premium Lite/);
    assert.match(html, /CALC is never deducted for Premium Lite/);
});

test("the Web Shop has its own persistent dark and light themes", () => {
    assert.match(shopCss, /#webShopSection\s*\{/);
    assert.match(shopCss, /#webShopSection\[data-ws-theme="light"\]/);
    assert.match(economy, /worthItWebShopTheme/);
    assert.match(economy, /window\.toggleWebShopTheme/);
});

test("daily rewards, guest non-stacking and calculator costs use exact milli-CALC units", () => {
    const guestApi = read("functions/api/guest-calc.js");
    assert.match(guestApi, /DAILY_MILLI = 500/);
    assert.match(guestApi, /currency:"CALC_LITE"/);
    assert.match(economy, /CALCULATOR_COST_MILLI = 100/);
    assert.match(economy, /guestRpc\("balance"\)/);
    assert.match(economy, /guestRpc\("reserve",requestId,calculatorType\)/);
    assert.match(economy, /isBillableCalculator/);
    assert.doesNotMatch(economy, /worthItGuestCalcWalletV1|function guestWallet\(/);
    assert.match(guestApi, /balance_milli=500/);
    assert.match(guestApi, /status='reserved'/);
    assert.match(sql, /when 'premium_lite' then 1500/);
    assert.match(sql, /when 'premium' then 3000/);
    assert.match(sql, /v_wip_reward := 1000/);
    assert.match(sql, /wip_balance_milli = wip_balance_milli \+ v_wip_added/);
    assert.match(sql, /currency text not null default 'CALC'/);
    assert.match(sql, /else 1000/);
    assert.match(sql, /v_added := v_reward/);
    assert.match(sql, /interval '15 days'/);
    assert.match(sql, /v_cost integer := 50000/);
    assert.match(sql, /'INSUFFICIENT_WIP'/);
    assert.match(sql, /'WIP', -v_cost, v_wallet\.wip_balance_milli/);
    assert.match(economy, /50 WIP to activate Premium Lite/);
    assert.match(sql, /Automatic refund for an abandoned operation/);
});


test("UGC creators receive an idempotent 50% share with a 0.10 CALC minimum", () => {
    assert.ok(creatorEarnings.includes("'ugc_creator_earning'"));
    assert.ok(creatorEarnings.includes("greatest(100, v_charged_milli / 2)"));
    assert.ok(creatorEarnings.includes("t.status = 'completed'"));
    assert.ok(creatorEarnings.includes("t.amount_milli < 0"));
    assert.ok(creatorEarnings.includes("on conflict (source_transaction_id) do nothing"));
    assert.ok(creatorEarnings.includes("v_creator_user_id = v_payer_user_id"));
    assert.ok(creatorEarnings.includes("worth_it_record_ugc_creator_earning"));
    assert.ok(creatorEarnings.includes("$backfill_ugc_creator_earnings$"));
    assert.ok(creatorEarnings.includes("private.worth_it_calculator_uses"));
    assert.ok(creatorEarnings.includes("alter table private.worth_it_ugc_creator_earnings enable row level security"));
    assert.ok(creatorEarnings.includes("revoke all on private.worth_it_ugc_creator_earnings from public, anon, authenticated, service_role"));
    assert.ok(creatorEarnings.includes("grant execute on function public.calc_wallet_settle(uuid) to authenticated"));
    assert.ok(economy.includes('ugc_creator_earning:"UGC calculator earnings"'));
    assert.ok(economy.includes("function formatCalcBalance(value)"));
    assert.ok(economy.includes("formatCalcBalance(state.balance || 0)"));
    assert.ok(economy.includes('value.textContent = state ? (state.is_owner ? "∞" : formatCalcBalance(state.balance || 0)) : "—";'));
    assert.ok(economy.includes("maximumFractionDigits:3"));
    const smoke = read("tests/fixtures/ugc-badges-postgres-smoke.sql");
    assert.ok(smoke.includes("Historical 0.60 CALC spend should backfill exactly 0.30 CALC"));
    assert.ok(smoke.includes("A 0.10 CALC use must credit exactly 0.10 once"));
    assert.ok(smoke.includes("Two 0.30 CALC uses must credit a total of 0.30 CALC"));
    assert.ok(smoke.includes("Creators must not earn from their own calculator use"));
});

test("UGC creator earnings respect the owner-selected 0.10–0.50 CALC price range", () => {
    assert.ok(creatorPriceCap.includes("v_charged_milli not between 100 and 500"));
    assert.ok(creatorPriceCap.includes("(v_charged_milli % 10) <> 0"));
    assert.ok(creatorPriceCap.includes("greatest(100, v_charged_milli / 2)"));
    assert.ok(ugc.includes("value>0.5"));
    assert.ok(ugc.includes("priceMilli%10!==0"));
    assert.ok(ugc.includes("Choose a price from 0.10 to 0.50 CALC in 0.01 increments."));
    assert.ok(ugc.includes("p_price_milli:priceMilli"));
    const smoke = read("tests/fixtures/ugc-badges-postgres-smoke.sql");
    assert.ok(smoke.includes("set_worth_it_ugc_usage_price"));
    assert.ok(smoke.includes("usage_price_milli')::integer<>500"));
    assert.ok(smoke.includes("A 0.50 CALC maximum-price use must pay its creator exactly 0.25 CALC"));
    assert.ok(smoke.includes("A maximum 0.50 CALC use must credit exactly 0.25 once; earned %, records %, creator balance %."));
});

test("the ordinary Basic/Advanced/Scientific calculator stays free", () => {
    assert.match(economy, /window\.calculateGeneric/);
    assert.match(economy, /window\.calculateCars/);
    assert.doesNotMatch(economy, /window\.calculateExpression\s*=/);
    assert.match(html, /setCalculatorMode\('basic'\)/);
    assert.match(html, /setCalculatorMode\('advanced'\)/);
    assert.match(html, /setCalculatorMode\('scientific'\)/);
});

test("the wallet uses private RLS-protected tables and authenticated, owner-checked RPCs", () => {
    assert.match(sql, /alter table private\.worth_it_calc_wallets enable row level security/);
    assert.match(sql, /alter table private\.worth_it_calc_transactions enable row level security/);
    assert.match(sql, /revoke all on private\.worth_it_calc_wallets from public, anon, authenticated/);
    assert.match(sql, /grant execute on function public\.calc_wallet_reserve\(uuid,text\) to authenticated/);
    assert.match(sql, /create or replace function public\.calc_admin_overview\(\)/);
    assert.match(sql, /Administrator authorization required/);
    assert.match(sql, /create unique index if not exists worth_it_calc_transactions_request_uidx/);
    assert.match(sql, /'wip_balance_total'/);
    assert.match(admin, /Outstanding WIP/);
    assert.match(admin, /item\.currency === 'WIP'/);
});

test("Custom Theme persistence is restricted to active Premium Lite/Premium at the database layer", () => {
    assert.ok(themeGate.includes("create or replace function private.worth_it_can_save_custom_theme()"));
    assert.ok(themeGate.includes("security definer"));
    assert.ok(themeGate.includes("set search_path = ''"));
    assert.ok(themeGate.includes("premium_plan in ('premium_lite', 'premium')"));
    assert.ok(themeGate.includes("premium_expires_at > pg_catalog.now()"));
    assert.ok(themeGate.includes("auth.uid()"));
    assert.ok(themeGate.includes("grant execute on function private.worth_it_can_save_custom_theme() to authenticated"));
    assert.ok(themeGate.includes("for insert"));
    assert.ok(themeGate.includes("for update"));
    assert.ok(themeGate.includes("with check"));
    assert.ok(!themeGate.includes("function public.worth_it_can_save_custom_theme()"));
    const smoke = read("tests/fixtures/calc-economy-postgres-smoke.sql");
    assert.ok(smoke.includes("Free accounts must not insert a custom theme"));
    assert.ok(smoke.includes("Free accounts must not update an existing custom theme"));
    assert.ok(smoke.includes("Active Premium must be able to update its saved theme"));
    assert.ok(smoke.includes("Active Premium Lite must be able to update its saved theme"));
    assert.ok(smoke.includes("Expired Premium Lite must not save Custom Themes"));
    assert.ok(smoke.includes("owner bypass"));
    const setup = read("tests/fixtures/calc-economy-postgres-setup.sql");
    assert.ok(setup.includes("create table if not exists public.worth_it_user_themes"));
    assert.ok(setup.includes("enable row level security"));
});

test("AI Chat is restored independently while user-facing AI UGC creation and billing are disabled", () => {
    assert.match(aiChatApi, /export async function onRequestPost\(context\)/);
    assert.match(aiChatApi, /isAllowedAIChatOrigin\(origin\)/);
    assert.match(aiChatApi, /Please sign in to use CalcaInfo AI/);
    assert.match(aiChatApi, /You are CalcaInfo AI/);
    assert.doesNotMatch(aiChatApi, /\bWorth It\b/i);
    assert.match(aiChatApi, /streamGemini/);
    assert.match(aiChatApi, /streamGroq/);
    assert.match(aiChatUi, /\/api\/ai-chat/);
    assert.match(aiChatUi, /function openAIChat/);
    assert.match(html, /id="aiChatNavBtn"/);
    assert.match(html, /id="aiChatOverlay"/);

    assert.match(aiMaker, /AI_UGC_CREATOR_DISABLED/);
    assert.match(aiMaker, /AI generation and AI improvement for community calculators have been removed/);
    assert.match(aiUgcDisable, /revoke all on function public\.reserve_worth_it_ugc_ai_operation/);
    assert.match(aiUgcDisable, /revoke all on function public\.reserve_worth_it_ugc_maker_generation_v2/);
    assert.doesNotMatch(ugc, /generateWithAI|switchManualDraftToAI|Improve with AI/);
    assert.match(ugc, /p_source:"manual"/);
    assert.match(ugc, /p_ai_request_id:null/);
});

test("chat media limits are enforced server-side and dynamically validated in the composer", () => {
    assert.match(mediaApi, /calc_chat_media_limits/);
    assert.match(mediaApi, /tierLimits\.image_bytes/);
    assert.match(mediaApi, /tierLimits\.gif_bytes/);
    assert.match(mediaApi, /tierLimits\.video_bytes/);
    assert.match(chat, /getWorthItChatMediaLimits/);
    assert.match(economy, /window\.getWorthItChatMediaLimits/);
    assert.match(sql, /image_bytes',5242880/);
    assert.match(sql, /image_bytes',10485760/);
    assert.match(sql, /image_bytes',26214400/);
});

test("Premium Lite, Premium, owner and member badges are rendered beside profile and chat usernames", () => {
    assert.match(html, /id="worthItProfileNameBadges"/);
    assert.match(profile, /get_worth_it_profile_badges/);
    assert.match(profile, /set_worth_it_profile_badge_equipped/);
    assert.match(profile, /loadWorthItProfileBadges/);
    assert.match(chat, /worth-it-chat-message-author-line/);
    assert.match(chat, /worth-it-chat-member-badges/);
    assert.match(chat, /loadWorthItPublicBadges/);
    assert.match(shopCss, /\.worth-it-premium-badge\[hidden\]\{display:none!important\}/);
    assert.match(ugcCss, /data-badge="premium"/);
    assert.match(ugcCss, /data-badge="premium_lite"/);
    assert.match(ugcCss, /data-badge="owner"/);
});

test("transaction reporting is exposed only through the existing owner-verified Admin Panel", () => {
    assert.match(admin, /data-admin-section="economy"/);
    assert.match(admin, /if\(!\(await isAdmin\(\)\)\)/);
    assert.match(admin, /calc_admin_overview/);
    assert.match(sql, /if auth\.uid\(\) is null or v_email <>/);
});


test("guest wallet privacy JavaScript updates are cache-busted in the page shell", () => {
    assert.match(html, /app\.js\?[^"]*guest-wallet-privacy=20270102b/);
    assert.match(html, /calc-economy\.js\?[^"]*guest-wallet-privacy=20270102b/);
    assert.match(html, /web-shop\.css\?[^"]*guest-wallet-mobile-hidden=20270102a/);
});

test("wallet chips use the common header grid and have no separate mobile offsets", () => {
    assert.match(navTheme, /\.nav-inner > \.calc-economy-nav\s*\{[\s\S]*?display: flex !important/);
    assert.match(navTheme, /\.nav-inner > \.calc-economy-nav\[hidden\][\s\S]*?display: none !important/);
    assert.doesNotMatch(shopCss, /Mobile-only positioning for the requested controls/);
    assert.doesNotMatch(shopCss, /translate\(-27px,-4px\)|translateY\(-10px\)|translateX\(-10px\)/);
});

test("guest header shows CALC Lite after auth resolves while keeping Web Shop and WIP private", () => {
    assert.match(html.match(/<button[^>]*id="worthItWebShopButton"[^>]*>/)?.[0] || "", /\shidden(?:\s|>)/);
    const economyNav = html.match(/<div[^>]*class="calc-economy-nav"[^>]*>/)?.[0] || "";
    const wipButton = html.match(/<button[^>]*id="worthItWipWalletButton"[^>]*>/)?.[0] || "";
    assert.match(economyNav, /\shidden(?:\s|>)/, "wallet group starts hidden until auth resolves");
    assert.match(wipButton, /\shidden(?:\s|>)/, "WIP starts hidden");
    assert.match(economy, /const showEconomy = Boolean\(authResolved\)/);
    assert.match(economy, /button\.hidden = !showEconomy;[\s\S]*?button\.style\.display = showEconomy \? "" : "none"/);
    assert.match(economy, /const currency = state\.is_guest \? "CALC Lite" : "CALC"/);
    assert.match(economy, /const hideShopForGuest = !authResolved \|\| guestView/);
    assert.match(economy, /const showWip = state \? !state\.is_guest : Boolean\(authResolved && signedInAccount\)/);
});

test("guest auth keeps account-only WIP hidden but allows the separate CALC Lite wallet", () => {
    const authGuard = app.slice(app.indexOf("function syncHamburgerNavAccess"), app.indexOf("function syncSignedInHeaderAccess"));
    assert.doesNotMatch(authGuard, /economyNav\.hidden = true|economyNav\.style\.display = "none"/);
    assert.match(authGuard, /wipWallet\.hidden = guestMode;[\s\S]*?wipWallet\.setAttribute\("aria-hidden", String\(guestMode\)\)/);
    assert.match(economy, /const showEconomy = Boolean\(authResolved\)/);
    assert.match(economy, /economyNav\.hidden = !showEconomy;[\s\S]*?economyNav\.style\.display = showEconomy \? "" : "none";/);
    assert.match(economy, /const currency = state\.is_guest \? "CALC Lite" : "CALC"/);
    assert.match(economy, /const showWip = state \? !state\.is_guest : Boolean\(authResolved && signedInAccount\)/);
});

test("large CALC and WIP balances use compact plus notation without rounding down falsely", () => {
    assert.match(economy, /if\(safe >= 1000000\) return Math\.floor\(safe \/ 1000000\)[\s\S]*?"M\+"/);
    assert.match(economy, /if\(safe >= 1000\) return Math\.floor\(safe \/ 1000\)[\s\S]*?"k\+"/);
    assert.match(economy, /function formatWipBalance\(value\)[\s\S]*?return safe\.toFixed\(1\)/);
    assert.match(economy, /formatWipBalance\(state\.wip_balance \|\| 0\)/);
});

test("Web Shop transaction history is account-scoped in the database and UI", () => {
    const historySql = read("supabase/calc-wallet-history.sql");
    assert.match(html, /id="webShopHistory"/);
    assert.match(html, /Only transactions belonging to your signed-in CalcaInfo account/);
    assert.match(economy, /rpc\("calc_wallet_history",\{p_limit:100\}\)/);
    assert.match(historySql, /v_user_id uuid := auth\.uid\(\)/);
    assert.match(historySql, /where user_id = v_user_id/);
    assert.doesNotMatch(historySql, /p_user_id|p_worth_it_id/);
    assert.match(historySql, /revoke all on function public\.calc_wallet_history\(integer\) from public, anon/);
    assert.match(historySql, /grant execute on function public\.calc_wallet_history\(integer\) to authenticated/);
    assert.match(economyFollowup,/hidden_at is null/);
    assert.match(economyFollowup,/create or replace function public\.calc_wallet_hide_transaction\(p_transaction_id bigint\)/);
    assert.match(economyFollowup,/where id = p_transaction_id[\s\S]*?and user_id = v_user_id/);
    assert.match(economyFollowup,/revoke all on function public\.calc_wallet_hide_transaction\(bigint\) from public,anon/);
    assert.match(economyFollowup,/grant execute on function public\.calc_wallet_hide_transaction\(bigint\) to authenticated/);
    assert.match(economy,/historyFilter === "purchases"/);
    assert.match(economy,/isPurchaseTransaction/);
    assert.match(economy,/calc_wallet_hide_transaction/);
    assert.match(economy,/financial record and account balance were not deleted or changed/i);
    assert.match(html,/option value="purchases">Your purchases/);
    assert.match(html,/id="buyPremiumLiteButton"/);
    assert.match(html,/Activate Premium Lite · 50 WIP/);
    assert.match(html,/50 <small>WIP \/ 15 days<\/small>/);
    assert.match(read("tests/fixtures/calc-economy-postgres-smoke.sql"), /history-hidden-other-user-marker/);
});

test("Basic calculator toolbar has no broken Favourites toggle and keeps normal filters", () => {
    assert.doesNotMatch(html, /id="favoriteCalculatorsToggle"/);
    assert.doesNotMatch(html, /class="calculator-favourites-toggle"/);
    assert.match(html, /id="calculatorSearch"/);
    assert.match(html, /id="categoryFilter"/);
    assert.match(html, /id="clearCalculatorFilters"/);
});

test("mobile economy controls stay in the header grid without forced offsets", () => {
    assert.match(navTheme, /@media \(max-width: 760px\)[\s\S]*?\.nav-inner > \.calc-economy-nav\s*\{[\s\S]*?grid-column:\s*1 \/ 4[\s\S]*?grid-row:\s*2/);
    assert.match(navTheme, /\.nav-inner > \.logo\s*\{[\s\S]*?position:\s*static[\s\S]*?transform:\s*none/);
    assert.match(navTheme, /\.nav-inner > \.menu-btn\s*\{[\s\S]*?transform:\s*none/);
    assert.doesNotMatch(shopCss, /translate\(-27px,-4px\)|translateY\(-10px\)|translateX\(-10px\)/);
    assert.match(html, /nav-shell-refactor=20270102c/);
});
 
test("a direct Web Shop refresh does not get hidden by the later wallet initialiser", () => {
    const start = economy.indexOf("function init()");
    const end = economy.indexOf('if(document.readyState === "loading")', start);
    const init = economy.slice(start, end);
    assert.ok(start >= 0 && end > start);
    assert.ok(init.includes('const isDirectWebShopRoute = initialPath === "/web-shop"'));
    assert.ok(init.includes('if(!isDirectWebShopRoute) section.style.display = "none"'));
});

test("phone Web Shop eyebrow and title clear the fixed Home rail without shifting the copy below", () => {
    const latest = shopCss.slice(shopCss.lastIndexOf("2026-12-14: keep the Web Shop copy"));
    assert.ok(latest.includes("padding-left: 0;"));
    assert.ok(latest.includes("margin-left: calc(var(--worth-it-home-rail-compact, 72px) + 38px);"));
    assert.ok(latest.includes("#webShopSection .web-shop-eyebrow,"));
    assert.ok(latest.includes("#webShopSection .web-shop-title"));
    assert.match(html, /mobile-heading-title-offset=20261214d/);
});

test("phone catalogue and Favorites card spacing and desktop attribution use the latest requested offsets", () => {
    const latest = ugcCss.slice(ugcCss.lastIndexOf("2026-12-14: final card rhythm adjustments"));
    assert.ok(latest.includes("top: -4px !important"));
    assert.ok(latest.includes("margin-top: 3px !important"));
    assert.ok(latest.includes("margin-top: 0 !important"));

    const phoneOverrides = ugcCss.slice(ugcCss.lastIndexOf("2026-12-14: phone-only spacing after the next handset review"));
    assert.ok(phoneOverrides.includes("margin-top: 8px !important"));
    assert.ok(phoneOverrides.includes("margin-top: -7px !important"));
    assert.ok(phoneOverrides.includes("margin-top: 0 !important"));
    assert.match(html, /phone-card-spacing=20261214c/);
});

test("initial wallet refresh waits for shared auth hydration to avoid signed-in header flicker", () => {
    const start = economy.indexOf("function init()");
    const end = economy.indexOf('if(document.readyState === "loading")', start);
    const init = economy.slice(start, end);
    assert.ok(start >= 0 && end > start);
    assert.match(init, /Promise\.resolve\(window\.worthItAuthReady\)/);
    assert.match(init, /if\(window\.worthItAuthStateResolved\) applyWalletSession\(\{ user: window\.worthItCurrentAuthUser \}\)/);
    assert.match(init, /if\(event === "INITIAL_SESSION" && !window\.worthItAuthStateResolved\)/);
    assert.match(init, /if\(!document\.hidden && window\.worthItAuthStateResolved\) void refreshWallet\(true\)/);
});

test("account wallet and history responses cannot repopulate the guest view after sign-out", async () => {
    const start = economy.indexOf("async function loadTransactionHistory()");
    const end = economy.indexOf("function setCalcShopCategory(", start);
    assert.ok(start >= 0 && end > start);
    const user = { id: "former-user" };
    let session = { user };
    let finishWallet, finishHistory, walletStarted, historyStarted;
    const walletRequest = new Promise(resolve => { finishWallet = resolve; });
    const historyRequest = new Promise(resolve => { finishHistory = resolve; });
    const started = [
        new Promise(resolve => { walletStarted = resolve; }),
        new Promise(resolve => { historyStarted = resolve; })
    ];
    const historySection = { hidden: true };
    let displayedBalance = null;
    const sandbox = {
        window: {},
        walletAccountId: null,
        walletAuthRevision: 0,
        walletReadSequence: 0,
        walletReadPending: null,
        walletReadAt: 0,
        walletHistory: [],
        walletState: null,
        pendingHideTransactionId: null,
        authResolved: false,
        signedInAccount: false,
        $: id => id === "webShopHistory" ? historySection : null,
        getSession: async () => session,
        setHeaderBalance: state => { displayedBalance = state; },
        setShopBalance() {},
        setHistoryStatus() {},
        renderTransactionHistory() {},
        rpc: () => { walletStarted(); return walletRequest; },
        client: () => ({ rpc: () => { historyStarted(); return historyRequest; } }),
        guestRpc: async () => ({ ok: true, balance: 0.5, balance_milli: 500 })
    };
    vm.runInNewContext(economy.slice(start, end), sandbox);
    sandbox.applyWalletSession(session);
    const pendingWallet = sandbox.refreshWallet();
    const pendingHistory = sandbox.loadTransactionHistory();
    await Promise.all(started);
    assert.equal(historySection.hidden, false);

    session = null;
    sandbox.applyWalletSession(session);
    assert.equal(historySection.hidden, true);
    assert.equal(displayedBalance, null);
    await sandbox.refreshWallet();
    finishWallet({ ok: true, balance: 20, wip_balance: 12 });
    finishHistory({ data: [{ id: "previous-account-transaction" }] });
    assert.equal(await pendingWallet, null);
    await pendingHistory;
    assert.equal(displayedBalance.is_guest, true);
    assert.equal(displayedBalance.balance, 0.5);
    assert.equal(sandbox.walletHistory.length, 0);
    assert.equal(historySection.hidden, true);
});

test("foreground wallet events share the guest read and keep a verified balance visible", async () => {
    const start = economy.indexOf("async function readWallet(");
    const end = economy.indexOf("    window.refreshWorthItCalcWallet = refreshWallet;", start);
    assert.ok(start >= 0 && end > start);
    let clock = 100000;
    let requests = 0;
    const paints = [];
    let finish;
    const sandbox = {
        walletAuthRevision: 0,
        walletReadSequence: 0,
        walletReadPending: null,
        walletReadAt: 0,
        walletState: null,
        WALLET_PASSIVE_REFRESH_MS: 15000,
        authResolved: true,
        signedInAccount: false,
        Date: { now: () => clock },
        setHeaderBalance: (state, loading) => paints.push({ balance: state?.balance, loading }),
        setShopBalance() {},
        guestRpc: () => {
            requests += 1;
            return new Promise(resolve => { finish = resolve; });
        }
    };
    vm.runInNewContext(economy.slice(start, end), sandbox);
    const first = sandbox.refreshWallet(true);
    const visibility = sandbox.refreshWallet(true);
    assert.equal(first, visibility);
    assert.equal(requests, 1);
    assert.deepEqual(paints, [{ balance: undefined, loading: true }]);
    finish({ ok: true, balance: 0.5, balance_milli: 500 });
    await first;
    await sandbox.refreshWallet(true);
    assert.equal(requests, 1);
    assert.equal(paints.at(-1).balance, 0.5);

    clock += 15001;
    const warm = sandbox.refreshWallet(true);
    assert.equal(requests, 2);
    assert.equal(paints.at(-1).balance, 0.5);
    finish({ ok: true, balance: 0.4, balance_milli: 400 });
    await warm;
    assert.equal(paints.at(-1).balance, 0.4);
});


test("desktop Explore shares one six-slot dock across viewport sizes", () => {
    assert.doesNotMatch(html, /id="primaryNavigationRail"/);
    assert.match(html, /id="primaryNavigationDock"/);
    assert.match(html, /id="appSidebar"/);
    assert.match(navTheme, /\.app-sidebar\s*\{[\s\S]*?position:\s*fixed/);
    assert.match(navTheme, /@media \(min-width: 761px\)[\s\S]*?body:has\(#navLinks\.open\) \.primary-navigation-chrome/);
    assert.match(navTheme, /\.primary-navigation-dock\s*\{[\s\S]*?position:\s*fixed/);
    assert.match(navTheme, /grid-template-columns:\s*repeat\(6,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(navTheme, /\.primary-navigation-dock\.is-hidden:not\(:focus-within\)\s*\{[\s\S]*?translate3d\(0,110%,0\)/);
    assert.match(app, /initPrimaryNavigationDock/);
    assert.match(app, /delta\s*>\s*7/);
    assert.match(app, /delta\s*<\s*-6/);
});

test("the responsive header respects hidden on individual wallet and Web Shop controls", () => {
    assert.match(navTheme, /\.nav-inner > \.calc-economy-nav > button\[hidden\],[^{]*\{\s*display:\s*none !important/);
    assert.match(navTheme, /\.nav-inner > \.calc-economy-nav > button:not\(\[hidden\]\)\s*\{\s*display:\s*inline-flex !important/);
});

test("guests can see account-only navigation but clicks are gated to the sign-in modal", () => {
    const navAccessStart = app.indexOf("function syncHamburgerNavAccess(user)");
    const navAccessEnd = app.indexOf("function syncSignedInHeaderAccess(user)", navAccessStart);
    const navAccess = app.slice(navAccessStart, navAccessEnd);
    assert.ok(navAccessStart >= 0 && navAccessEnd > navAccessStart);
    assert.match(navAccess, /document\.querySelectorAll\("\[data-nav-account-required\]"\)/);
    assert.match(navAccess, /item\.hidden\s*=\s*false/);
    assert.match(navAccess, /item\.removeAttribute\("inert"\)/);
    assert.match(navAccess, /item\.setAttribute\("data-nav-auth-gate",\s*""\)/);
    assert.match(app, /function handleRestrictedNavigationClick\(event\)[\s\S]*?stopImmediatePropagation\(\)[\s\S]*?openAuthModal\("signin"\)/);
    assert.match(html, /class="primary-navigation-item" data-nav-account-required hidden/);
});

test("one Settings button is available to guests with account sections gated separately", () => {
    const buttons = [...html.matchAll(/<button[^>]*primary-settings-nav-item[^>]*>/g)];
    assert.equal(buttons.length, 1);
    assert.doesNotMatch(buttons[0][0], /\bhidden\b|data-nav-account-required/);
    assert.match(buttons[0][0], /onclick="openFullSettings\(\)"/);
});

test("the obsolete floating Home button and its collapse toggle are removed from markup", () => {
    assert.doesNotMatch(html, /id="navHomeButton"/);
    assert.doesNotMatch(html, /id="navHomeRailToggle"/);
    const theme = read("site-theme-system.css");
    assert.ok(theme.includes("#navHomeButton") || !html.includes('id="navHomeButton"'));
    assert.ok(!html.includes('id="navHomeRailToggle"'));
});


test("mobile dock keeps Leaderboard in the header and six everyday destinations below", () => {
    const mobileStart = html.indexOf('<nav class="primary-navigation-dock"');
    const mobileEnd = html.indexOf('</nav>', mobileStart);
    const mobileNav = html.slice(mobileStart, mobileEnd);
    assert.match(html, /header-leaderboard-btn/);
    assert.match(mobileNav, /aria-label="Home"/);
    assert.match(mobileNav, /aria-label="Calculators"/);
    assert.match(mobileNav, /aria-label="Create"/);
    assert.match(mobileNav, /aria-label="Chat"/);
    assert.match(mobileNav, /aria-label="Profile"/);
    assert.match(mobileNav, /aria-label="Settings"/);
    assert.doesNotMatch(mobileNav, /aria-label="Leaderboard"/);
    assert.match(read("site-theme-system.css"), /repeat\(6,\s*minmax\(0,\s*1fr\)\)/);
});
