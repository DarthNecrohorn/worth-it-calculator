import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import test from "node:test";
import vm from "node:vm";

const affiliateSource=readFileSync("shop-affiliates.js","utf8");
const importerSource=readFileSync("scripts/import-awin-standard-feeds.mjs","utf8");
const workflowSource=readFileSync(".github/workflows/awin-standard-feed-import.yml","utf8");
const indexSource=readFileSync("index.html","utf8");
const shopSource=readFileSync("shop.js","utf8");
const apiSource=readFileSync("functions/api/shop-products.js","utf8");
const shippingProfiles=JSON.parse(readFileSync("data/shop-shipping-profiles.json","utf8"));
const affiliateConfig=vm.runInNewContext(
 affiliateSource+"\n;({SHOP_CATEGORIES,SHOP_PARTNERS,SHOP_HIDDEN_SOURCE_IDS})"
);

test("Cloud of Goods is a visible, connected Travel & Mobility partner",()=>{
 const category=affiliateConfig.SHOP_CATEGORIES.find(item=>item.id==="travel-mobility");
 const partner=affiliateConfig.SHOP_PARTNERS.find(item=>item.id==="cloud-of-goods");
 assert.equal(category?.label,"Travel & Mobility");
 assert.ok(partner);
 assert.ok(partner.categoryIds.includes("travel-mobility"));
 assert.equal(partner.status,"products-connected");
 assert.equal(affiliateConfig.SHOP_HIDDEN_SOURCE_IDS.has("cloud-of-goods"),false);
});

test("Cloud of Goods profile contains its published 17-country/territory destination list",()=>{
 const profile=shippingProfiles.profiles?.["cloud-of-goods"];
 assert.equal(profile?.type,"regional");
 assert.equal(profile?.countries?.length,17);
 assert.equal(new Set(profile.countries).size,17);
 assert.equal(profile?.sourceLabel,"Cloud of Goods official destination directory");
 assert.match(profile?.sourceUrl||"",/^https:\/\//);
 assert.match(profile?.note||"",/availability depends on the city, product, rental dates and partner/i);
});

test("Awin importer keeps all validated products and produces a gzip snapshot",()=>{
 assert.match(importerSource,/gzipSync/);
 assert.match(importerSource,/data\/shop-products-awin\.json\.gz/);
 assert.match(importerSource,/const finalProducts\s*=\s*dedupe\(products\)/);
 assert.doesNotMatch(importerSource,/MAX_PRODUCTS_PER_CATEGORY|slice\(\s*0\s*,\s*200\s*\)/);
 assert.doesNotMatch(importerSource,/type:\s*"service"/);
 assert.match(importerSource,/Cloudflare Pages 25 MiB asset limit/);
});

test("GitHub Actions reads Cloud of Goods feed URL only from the repository secret",()=>{
 assert.match(workflowSource,/AWIN_CLOUD_OF_GOODS_FEED_URL:\s*\$\{\{\s*secrets\.AWIN_CLOUD_OF_GOODS_FEED_URL\s*\}\}/);
 assert.match(workflowSource,/data\/shop-products-awin\.json\.gz/);
});

test("Shop releases raw Awin feed records after normalizing the cards",()=>{
 const start=shopSource.indexOf("function getAutomaticShopItems(){");
 const end=shopSource.indexOf("async function getShopAccessToken(){",start);
 assert.ok(start>=0&&end>start,"automatic product normalizer exists");
 const normalizer=shopSource.slice(start,end);
 assert.ok(normalizer.includes("const normalizedProducts = automaticShopProducts"));
 assert.ok(normalizer.includes("automaticShopProducts = [];"));
 assert.ok(normalizer.includes("return normalizedProducts;"));
});

test("Shop has 50-product pagination, page input, arrows and an affiliate filter",()=>{
 assert.match(shopSource,/const SHOP_PAGE_SIZE = 50/);
 assert.match(shopSource,/id="shopPagination"/);
 assert.match(shopSource,/id="shopPagePrevious"/);
 assert.match(shopSource,/id="shopPageNext"/);
 assert.match(shopSource,/id="shopPageInput"/);
 assert.match(shopSource,/id="shopPartnerSelect"/);
 assert.ok(shopSource.includes("filteredItems.slice(pageStart,pageStart+SHOP_PAGE_SIZE)"));
 assert.doesNotMatch(shopSource,/MAX_SHOP_PRODUCTS_PER_CATEGORY/);
});

test("Shop maps Cloud of Goods' regional shipping profile to the standard product availability UI",()=>{
 const start=shopSource.indexOf("function getEffectiveShippingProfile(");
 const end=shopSource.indexOf("function getPartner(deal)",start);
 assert.ok(start>=0&&end>start,"shared shipping profile resolver exists");
 const resolver=shopSource.slice(start,end);

 assert.ok(resolver.includes("shopShippingProfiles[product.partnerId]"));
 assert.match(resolver,/coverageType:\s*profile\.type/);
 assert.match(resolver,/countries:\s*Array\.isArray\(profile\.countries\)/);
 assert.match(shopSource,/await loadShopShippingProfiles\(\);/);
 assert.match(shopSource,/getEffectiveShippingProfile\(\s*product,\s*shippingCountries\s*\)/);
 assert.match(shopSource,/type:\s*"shipping"[\s\S]*?coverageType:[\s\S]*?countries:/);
 assert.match(shopSource,/availability:\s*availability/);
 assert.match(shopSource,/normalizeCountries\(deal\)/);
});

const shopApiHandlerSource = apiSource
 .replace('import { recordAdminApiUsage } from "../lib/admin-usage.js";',"const recordAdminApiUsage=()=>{};")
 .replaceAll("export async function ","async function ")
 + "\n;({onRequestGet,onRequestOptions})";
const shopApiHandler = vm.runInNewContext(shopApiHandlerSource,{
 Request,Response,Headers,URL,DecompressionStream
});

test("Shop API debug response reads compact metadata without decompressing the product catalogue",async()=>{
 const metadata={ok:true,configured:true,source:"github-standard-feed-import",generatedAt:"2026-12-07T00:00:00.000Z",totalProducts:41646,feeds:[
  {partnerId:"stylevana",status:"loaded",products:23876},
  {partnerId:"cloud-of-goods",status:"loaded",products:432}
 ]};
 const calls=[];
 const context={
  request:new Request("https://worth-it.test/api/shop-products?debug=1"),
  env:{ASSETS:{fetch:async url=>{
   const path=new URL(url).pathname;
   calls.push(path);
   if(path.endsWith("shop-products-awin.json.gz"))return new Response(gzipSync(Buffer.from(JSON.stringify({...metadata,products:[{id:"must-not-be-read"}]}))));
   if(path.endsWith("shop-products-awin-meta.json"))return new Response(JSON.stringify(metadata),{headers:{"Content-Type":"application/json"}});
   return new Response("not found",{status:404});
  }}}
 };
 const response=await shopApiHandler.onRequestGet(context);
 assert.equal(response.status,200);
 const payload=await response.json();
 assert.equal(payload.debug.productCount,41646);
 assert.equal(payload.debug.loadedFeedCount,2);
 assert.equal(payload.debug.metadataAvailable,true);
 assert.ok(calls.includes("/data/shop-products-awin-meta.json"));
});

test("Shop API streams the gzip catalogue without requiring the Cache API",async()=>{
 const snapshot={ok:true,configured:true,totalProducts:1,feeds:[],products:[{id:"awin-test-1",title:"Test product"}]};
 const compressed=gzipSync(Buffer.from(JSON.stringify(snapshot)));
 const context={
  request:new Request("https://worth-it.test/api/shop-products"),
  env:{ASSETS:{fetch:async url=>new URL(url).pathname.endsWith(".json.gz")
   ?new Response(compressed,{headers:{"Content-Type":"application/gzip"}})
   :new Response("not found",{status:404})}}
 };
 const response=await shopApiHandler.onRequestGet(context);
 assert.equal(response.status,200);
 assert.equal(response.headers.get("Content-Encoding"),"gzip");
 const decoded=JSON.parse(gunzipSync(Buffer.from(await response.arrayBuffer())).toString("utf8"));
 assert.equal(decoded.totalProducts,1);
 assert.equal(decoded.products[0].id,"awin-test-1");
});

test("Shop API diagnostics use the small feed metadata sidecar instead of decompressing the full catalogue",()=>{
 assert.ok(apiSource.includes("/data/shop-products-awin-meta.json"));
 assert.ok(apiSource.includes('typeof caches!=="undefined"?caches.default:null'));
 assert.ok(apiSource.includes("if(!debugMode && responseCache)"));
 assert.ok(apiSource.includes("metadataAvailable:true"));
 assert.ok(!apiSource.includes('new DecompressionStream("gzip")'));
 assert.ok(importerSource.includes("data/shop-products-awin-meta.json"));
 assert.ok(workflowSource.includes("data/shop-products-awin-meta.json"));
});

test("Shop API serves the gzip catalogue without a product cap",()=>{
 assert.ok(apiSource.includes("/data/shop-products-awin.json.gz"));
 assert.ok(apiSource.includes('headers.set("Content-Encoding","gzip")'));
 assert.doesNotMatch(apiSource,/MAX_PRODUCTS_PER_CATEGORY/);
 assert.doesNotMatch(apiSource,/limitProductsPerCategory/);
});

test("Shop assets have refreshed cache keys",()=>{
 assert.match(indexSource,/shop-pagination-50-per-page-20261207b/);
 assert.match(indexSource,/shop-cloud-of-goods-destinations-20261207c/);
 assert.match(indexSource,/shop-pagination-50-20261207a/);
});

test("Partner descriptions and importer documentation no longer promise a 200-product cap",()=>{
 assert.doesNotMatch(affiliateSource,/\\b200\\b/);
 assert.doesNotMatch(importerSource,/keeps at most 200 products/i);
});

test("The 50-product pagination is applied after the selected partner and other filters",()=>{
 const filterStart=shopSource.indexOf("function getFilteredShopItems(allItems){");
 const filterEnd=shopSource.indexOf("function getAvailabilityHTML",filterStart);
 const filters=shopSource.slice(filterStart,filterEnd);
 assert.ok(filterStart>=0&&filterEnd>filterStart);
 assert.ok(filters.includes('if(shopViewState.partner !== "all" && deal.partnerId !== shopViewState.partner)return false;'));
 const renderStart=shopSource.indexOf("function renderShopGrid(){");
 const renderEnd=shopSource.indexOf("function goToShopPage",renderStart);
 const render=shopSource.slice(renderStart,renderEnd);
 assert.ok(renderStart>=0&&renderEnd>renderStart);
 assert.ok(render.indexOf("getFilteredShopItems(getAllShopItems())")<render.indexOf("filteredItems.slice(pageStart,pageStart+SHOP_PAGE_SIZE)"));
 assert.ok(shopSource.includes("requested>shopPaginationTotalPages"));
});

test("Mixed Shop products use destination-neutral wording and Cloud of Goods rental wording",()=>{
 assert.ok(shopSource.includes("destinations represented"));
 assert.ok(!shopSource.includes("shipping destinations represented"));
 assert.ok(shopSource.includes('deal.partnerId==="cloud-of-goods"?"📍 Rental destinations":"🌍 Ships to"'));
 assert.ok(shopSource.includes("Rental prices, item availability, rental dates and delivery options can change when booking."));
});

const compressedPath="data/shop-products-awin.json.gz";
const legacyPath="data/shop-products-awin.json";
const hasCompressed=existsSync(compressedPath);
const hasLegacy=existsSync(legacyPath);
const snapshot=hasCompressed
 ? JSON.parse(gunzipSync(readFileSync(compressedPath)).toString("utf8"))
 : hasLegacy ? JSON.parse(readFileSync(legacyPath,"utf8")) : null;

test("Every loaded affiliate programme retains all validated feed products",t=>{
 if(!snapshot){t.skip("Awin feed snapshot is not present in this checkout.");return;}
 assert.equal(snapshot.totalProducts,snapshot.products.length);
 assert.ok(snapshot.totalProducts>200);
 for(const feed of snapshot.feeds.filter(item=>item.status==="loaded")){
  const retained=snapshot.products.filter(product=>product.partnerId===feed.partnerId);
  assert.equal(retained.length,feed.products,feed.partnerId+" products were truncated or omitted");
 }
});

test("Cloud of Goods Awin products are retained and validated",t=>{
 if(!snapshot){t.skip("Awin feed snapshot is not present in this checkout.");return;}
 const feed=snapshot.feeds.find(item=>item.partnerId==="cloud-of-goods");
 const products=snapshot.products.filter(item=>item.partnerId==="cloud-of-goods");
 assert.equal(feed?.status,"loaded");
 assert.ok(feed.rows>0);
 assert.ok(feed.products>=products.length);
 assert.ok(products.length>0);
 if(hasCompressed){
  assert.equal(products.length,feed.products);
  assert.ok(products.length>200,"Cloud of Goods products must no longer be capped at 200");
 }else if(products.length<feed.products){
  t.skip("The current legacy snapshot is waiting for the new full gzip import.");
  return;
 }
 for(const product of products){
  assert.equal(product.category,"travel-mobility");
  assert.ok(product.title);
  assert.ok(Number.isFinite(product.price)&&product.price>0);
  assert.equal(new URL(product.image).protocol,"https:");
  assert.equal(new URL(product.affiliateUrl).hostname,"www.awin1.com");
  assert.equal(new URL(product.merchantUrl).hostname,"www.cloudofgoods.com");
  if(hasCompressed){
   assert.equal(product.shippingCoverageType,"regional");
   assert.equal(product.shippingCountries.length,17);
  }else{
   assert.equal(product.availability,undefined);
   assert.equal(product.shippingCoverageType,undefined);
  }
 }
});
