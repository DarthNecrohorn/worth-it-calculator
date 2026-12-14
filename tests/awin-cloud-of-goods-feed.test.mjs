import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import test from "node:test";
import vm from "node:vm";

const affiliateSource=readFileSync("shop-affiliates.js","utf8");
const importerSource=readFileSync("scripts/import-awin-standard-feeds.mjs","utf8");
const workflowSource=readFileSync(".github/workflows/awin-standard-feed-import.yml","utf8");
const indexSource=readFileSync("index.html","utf8");
const styleSource=readFileSync("style.css","utf8").replace(/\r\n/g,"\n");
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

test("Cloud of Goods rental inventory keeps its configured Travel & Mobility category",()=>{
 const helperStart=importerSource.indexOf("function normalizeText(");
 const helperEnd=importerSource.indexOf("function toProduct(",helperStart);
 assert.ok(helperStart>=0&&helperEnd>helperStart,"Awin category helpers must be present");
 const helpers=vm.runInNewContext(importerSource.slice(helperStart,helperEnd)+"\\n;({categoryFor})");
 assert.equal(
  helpers.categoryFor(
   {partnerId:"cloud-of-goods",category:"travel-mobility"},
   {merchant_category:"Office Furniture",category_name:"Chairs",product_name:"Rental chair"}
  ),
  "travel-mobility"
 );
 assert.equal(
  helpers.categoryFor(
   {partnerId:"dowinx-eu",category:"gaming-office"},
   {merchant_category:"Office Furniture",category_name:"Chairs",product_name:"Office chair"}
  ),
  "gaming-office"
 );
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

test("Shop has responsive 20-product desktop and 10-product phone pagination, page input, arrows and an affiliate filter",()=>{
 assert.match(shopSource,/const SHOP_DESKTOP_PAGE_SIZE = 20/);
 assert.match(shopSource,/const SHOP_MOBILE_PAGE_SIZE = 10/);
 assert.match(shopSource,/window\.matchMedia\("\(max-width: 700px\)"\)/);
 assert.match(shopSource,/pageSize:String\(pageSize\)/);
 assert.match(shopSource,/window\.addEventListener\("orientationchange"/);
 assert.match(apiSource,/const DEFAULT_PAGE_SIZE = 20/);
 assert.match(apiSource,/const MOBILE_PAGE_SIZE = 10/);
 assert.match(shopSource,/id="shopPagination"/);
 assert.match(shopSource,/id="shopPagePrevious"/);
 assert.match(shopSource,/id="shopPageNext"/);
 assert.match(shopSource,/id="shopPageInput"/);
 assert.match(shopSource,/id="shopPartnerSelect"/);
 assert.ok(shopSource.includes("const data=await fetchShopPageProducts();"));
 assert.ok(shopSource.includes("const pageItems=getAllShopItems();"));
 assert.ok(apiSource.includes("selected.push(copyPublicProduct(product))"));
 assert.ok(apiSource.includes("totalCount>=requestedStart&&totalCount<requestedStart+pageSize"));
 assert.doesNotMatch(apiSource,/PAGE_SIZE\s*=\s*50/);
 assert.match(styleSource,/\.shop-grid\s*\{\s*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(styleSource,/\.shop-card-image\s*\{\s*height:112px/);
 assert.match(styleSource,/\.shop-section \.shop-grid\s*\{\s*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)!important/);
 assert.match(styleSource,/@media\s*\(hover:none\)\s*and\s*\(max-width:700px\)/);
 assert.doesNotMatch(styleSource,/\.news-grid,\s*\.shop-grid,\s*\.money-grid/);
 assert.doesNotMatch(styleSource,/\.news-grid,\s*\.shop-grid,\s*\.cars-grid/);
 assert.doesNotMatch(shopSource,/MAX_SHOP_PRODUCTS_PER_CATEGORY/);
});

test("Shop chooses the matching server page size for phone and desktop viewports",()=>{
 const start=shopSource.indexOf("function getShopResponsivePageSize()");
 const end=shopSource.indexOf("function syncShopResponsivePageSize",start);
 assert.ok(start>=0&&end>start,"responsive page-size helper exists");
 const helper=shopSource.slice(start,end);
 const evaluate=matches=>vm.runInNewContext(
  "const SHOP_DESKTOP_PAGE_SIZE=20;const SHOP_MOBILE_PAGE_SIZE=10;\n"+helper+"\ngetShopResponsivePageSize();",
  {window:{matchMedia:()=>({matches}),innerWidth:matches?375:1280}}
 );
 assert.equal(evaluate(true),10);
 assert.equal(evaluate(false),20);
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

test("Shop API returns the requested 20-product desktop and 10-product phone pages after server-side filters and sorting",async()=>{
 const products=Array.from({length:125},(_,sourceIndex)=>{
  const index=124-sourceIndex;
  return ({
  id:"awin-stylevana-"+String(index).padStart(3,"0"),
  title:"Test item "+String(index).padStart(3,"0"),
  price:20+(index%7),
  oldPrice:25+(index%7),
  currency:"USD",
  image:"https://images.example.test/product-"+index+".jpg",
  affiliateUrl:"https://www.awin1.com/cread.php?awinmid=1&awinaffid=2&ued=https%3A%2F%2Fmerchant.example.test%2F"+index,
  store:"Stylevana",
  partnerName:"Stylevana",
  partnerId:"stylevana",
  category:"beauty-skincare",
  productUpdatedAt:"2026-12-07",
  isOnDiscount:true,
  shippingCountries:["US"],
  shippingCoverageType:"exact",
  shippingCoverageLabel:"United States",
  shippingSourceLabel:"Awin product shipping data",
  shippingSourceUrl:"https://merchant.example.test/shipping",
  shippingVerifiedAt:"2026-12-07",
  shippingNote:"Confirm exact delivery at checkout.",
  availability:{type:"shipping",coverageType:"exact",coverageLabel:"United States",countries:["US"],sourceLabel:"Awin product shipping data",sourceUrl:"https://merchant.example.test/shipping",verifiedAt:"2026-12-07",note:"Confirm exact delivery at checkout."}
  });
 });
 const sortOrders={
  az:products.map((_,index)=>products.length-1-index),
  price:products.map((_,index)=>index).sort((a,b)=>products[a].price-products[b].price||a-b)
 };
 const metadata={
  ok:true,configured:true,version:"test-index",generatedAt:"2026-12-07T00:00:00.000Z",
  totalProducts:125,loadedPartnerCount:1,uniqueDestinationCount:1,
  countryCodes:["US"],categoryCounts:{"beauty-skincare":125},
  partnerCounts:{stylevana:125},
  partnerSummaries:{stylevana:{countryCount:1,countryCodes:["US"],regionalLabels:[],digitalLabels:[],coverageLabels:[]}},
  feeds:[{partnerId:"stylevana",name:"Stylevana",status:"loaded",products:125}]
 };
 const filterOrders={az:{categories:{"beauty-skincare":sortOrders.az},partners:{stylevana:sortOrders.az}}};
 const index=gzipSync(Buffer.from(JSON.stringify({version:"test-index",generatedAt:metadata.generatedAt,totalProducts:products.length,sortOrders,filterOrders,products})));
 const calls=[];
 const context={
  request:new Request("https://worth-it.test/api/shop-products?page=2&pageSize=20&partner=stylevana&category=beauty-skincare&country=US&q=item&sort=az"),
  env:{ASSETS:{fetch:async url=>{
   const path=new URL(url).pathname;
   calls.push(path);
   if(path.endsWith("shop-products-awin-index.json.gz"))return new Response(index,{headers:{"Content-Type":"application/gzip"}});
   if(path.endsWith("shop-products-awin-meta.json"))return new Response(JSON.stringify(metadata),{headers:{"Content-Type":"application/json"}});
   return new Response("not found",{status:404});
  }}}
 };
 const response=await shopApiHandler.onRequestGet(context);
 assert.equal(response.status,200);
 assert.equal(response.headers.get("Content-Type"),"application/json; charset=UTF-8");
 const payload=await response.json();
 assert.equal(payload.totalProducts,125);
 assert.equal(payload.totalCount,125);
 assert.equal(payload.page,2);
 assert.equal(payload.pageSize,20);
 assert.equal(payload.totalPages,7);
 assert.equal(payload.products.length,20);
 assert.equal(payload.products[0].title,"Test item 020");
 assert.equal(payload.products[19].title,"Test item 039");
 assert.deepEqual(payload.products[0].shippingCountries,["US"]);
 assert.equal(payload.products[0].shippingCoverageLabel,"United States");
 assert.deepEqual(payload.filters,{partner:"stylevana",category:"beauty-skincare",country:"US",query:"item",sort:"az",pageSize:20});

 context.request=new Request("https://worth-it.test/api/shop-products?page=2&pageSize=10&partner=stylevana&category=beauty-skincare&country=US&q=item&sort=az");
 const phoneResponse=await shopApiHandler.onRequestGet(context);
 assert.equal(phoneResponse.status,200);
 const phonePayload=await phoneResponse.json();
 assert.equal(phonePayload.page,2);
 assert.equal(phonePayload.pageSize,10);
 assert.equal(phonePayload.totalPages,13);
 assert.equal(phonePayload.products.length,10);
 assert.equal(phonePayload.products[0].title,"Test item 010");
 assert.equal(phonePayload.products[9].title,"Test item 019");
 assert.equal(phonePayload.filters.pageSize,10);
 context.request=new Request("https://worth-it.test/api/shop-products?page=2&pageSize=20&partner=all&category=all&country=all&q=&sort=price");
 const allResponse=await shopApiHandler.onRequestGet(context);
 assert.equal(allResponse.status,200);
 const allPayload=await allResponse.json();
 assert.equal(allPayload.totalCount,125);
 assert.equal(allPayload.page,2);
 assert.equal(allPayload.products.length,20);
 assert.ok(allPayload.products.every((product,index,items)=>index===0||items[index-1].price<=product.price));
 assert.ok(calls.includes("/data/shop-products-awin-index.json.gz"));
 assert.ok(!calls.includes("/data/shop-products-awin.json.gz"));
});

test("Shop API reads compact metadata separately from the paginated product index",()=>{
 assert.ok(apiSource.includes("/data/shop-products-awin-meta.json"));
 assert.ok(apiSource.includes("/data/shop-products-awin-index.json.gz"));
 assert.ok(apiSource.includes("const DEFAULT_PAGE_SIZE = 20;"));
 assert.ok(apiSource.includes("const MOBILE_PAGE_SIZE = 10;"));
 assert.ok(apiSource.includes("metadataAvailable:true"));
 assert.ok(importerSource.includes("data/shop-products-awin-meta.json"));
 assert.ok(importerSource.includes("data/shop-products-awin-index.json.gz"));
 assert.ok(workflowSource.includes("data/shop-products-awin-meta.json"));
 assert.ok(workflowSource.includes("data/shop-products-awin-index.json.gz"));
 assert.doesNotMatch(apiSource,/shop-products-awin\.json\.gz/);
});

test("Shop assets have refreshed responsive-pagination cache keys",()=>{
 assert.match(indexSource,/shop-responsive-page-sizes-20261207a/);
 assert.match(indexSource,/shop-responsive-mobile-grid-20261207a/);
 assert.match(indexSource,/shop-cloud-of-goods-destinations-20261207c/);
});

test("Partner descriptions and importer documentation no longer promise a 200-product cap",()=>{
 assert.doesNotMatch(affiliateSource,/\\b200\\b/);
 assert.doesNotMatch(importerSource,/keeps at most 200 products/i);
});

test("The browser requests one responsive 20/10-product page and sends all Shop filters to the API",()=>{
 assert.ok(shopSource.includes("const SHOP_DESKTOP_PAGE_SIZE = 20;"));
 assert.ok(shopSource.includes("const SHOP_MOBILE_PAGE_SIZE = 10;"));
 assert.ok(shopSource.includes("page:String(shopViewState.page||1)"));
 assert.ok(shopSource.includes("pageSize:String(pageSize)"));
 assert.ok(shopSource.includes("shopPageSizeLoaded=responsePageSize;"));
 assert.ok(shopSource.includes("const pageStart=(currentPage-1)*responsePageSize;"));
 assert.ok(shopSource.includes("partner:shopViewState.partner||\"all\""));
 assert.ok(shopSource.includes("category:shopViewState.category||\"all\""));
 assert.ok(shopSource.includes("country:shopViewState.country||\"all\""));
 assert.ok(shopSource.includes("q:shopViewState.query||\"\""));
 assert.ok(shopSource.includes("sort:shopViewState.sort||\"featured\""));
 assert.ok(shopSource.includes("const data=await fetchShopPageProducts();"));
 assert.ok(shopSource.includes("automaticShopProducts=data.products;"));
 assert.doesNotMatch(shopSource,/response\.json\(\)[\s\S]{0,180}data\.products\.length/);
 assert.ok(apiSource.includes("index.sortOrders?.price"));
 assert.ok(apiSource.includes("index.sortOrders?.az"));
 assert.ok(apiSource.includes("productMatchesFilters(product,filters)"));
 assert.ok(apiSource.includes("selected.push(copyPublicProduct(product))"));
 assert.ok(importerSource.includes("const sortOrders={"));
 assert.ok(importerSource.includes("price:indexProducts.map"));
 assert.ok(importerSource.includes("az:indexProducts.map"));
 assert.ok(apiSource.includes("index.filterOrders?.[sortKey]"));
 assert.ok(importerSource.includes("function buildFilterOrders(order)"));
 assert.ok(importerSource.includes("filterOrders,"));
 assert.doesNotMatch(importerSource,/searchText:\[/);
 assert.doesNotMatch(importerSource,/shippingCountries: countries,/);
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

test("Cloud of Goods Awin feed reports upstream outages cleanly and validates loaded products",t=>{
 if(!snapshot){t.skip("Awin feed snapshot is not present in this checkout.");return;}
 const feed=snapshot.feeds.find(item=>item.partnerId==="cloud-of-goods");
 const products=snapshot.products.filter(item=>item.partnerId==="cloud-of-goods");
 assert.ok(feed,"Cloud of Goods must remain represented in the feed metadata");
 if(feed.status!=="loaded"){
  // A partner export can be withdrawn or temporarily unavailable outside the
  // repository. Keep the application-level partner contract strict, but do not
  // fail every PR because the saved snapshot records an upstream HTTP error.
  assert.equal(feed.status,"error","Configured Cloud of Goods feed must report a clear importer error when unavailable");
  assert.equal(products.length,0,"A failed partner import must not leak incomplete Cloud of Goods products");
  assert.match(feed.error||"",/^HTTP [0-9]{3}:/,"The unavailable partner feed must retain its upstream HTTP status");
  assert.doesNotMatch(feed.error||"",/apikey|\/datafeed\/download/i,"Feed errors must not publish the affiliate request path");
  return;
 }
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
  assert.equal(product.category,"travel-mobility","Cloud of Goods rental product must remain in Travel & Mobility: "+product.id);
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

test("Shop hides empty categories and keeps new product categories discoverable",()=>{
 assert.match(shopSource,/const visibleCategories = \[/);
 assert.match(shopSource,/\.filter\(category => Number\(categoryCounts\[category\.id\]\) > 0\)/);
 assert.match(shopSource,/Object\.entries\(categoryCounts\)[\s\S]*?Number\(count\) > 0/);
 assert.match(shopSource,/shopViewState\.category = "all"/);
 assert.match(shopSource,/categoryCounts\?\.\[categoryId\]/);
});

test("Awin feed category assignment reuses the existing taxonomy and creates a stable fallback",()=>{
 assert.match(importerSource,/function categoryFor\(feed, row\)/);
 assert.match(importerSource,/\["travel-mobility"/);
 assert.match(importerSource,/if \(feed\.category\) return feed\.category/);
 assert.match(importerSource,/normalizeKey\(categoryLabel\)\.replace\(\/\\s\+\/g, "-"\)/);
});

test("Awin importer records HTTP status without copying remote error bodies or feed URLs",()=>{
 assert.match(importerSource,/throw new Error\("HTTP " \+ response\.status\)/);
 assert.doesNotMatch(importerSource,/await response\.text\(\)/);
 assert.match(importerSource,/Affiliate feed request failed\./);
});

test("Cloud of Goods directory status reflects its saved Awin feed error",()=>{
 assert.match(shopSource,/function getPartnerFeed\(partnerId\)/);
 assert.match(shopSource,/feed\?\.status === "error"\)return "Feed unavailable"/);
 assert.match(shopSource,/HTTP 404\. Worth It is not currently receiving products from this programme\./);
});




test("Shop shipping headers stay readable on narrow cards and keep the full source label available",()=>{
 assert.ok(shopSource.includes('class="shop-availability-verified" title="${sourceLabel}"'));
 assert.ok(styleSource.includes([".shop-availability-head{","    display:flex;","    flex-wrap:wrap;"].join("\n")));
 assert.ok(styleSource.includes("flex:1 1 125px;"));
 assert.ok(styleSource.includes(["max-width:65%;","    overflow:hidden;"].join("\n")));
 assert.ok(styleSource.includes([".shop-availability-head strong{","    display:block;","    max-width:100%;"].join("\n")));
 assert.ok(styleSource.includes(["white-space:normal;","    overflow-wrap:normal;","    word-break:normal;"].join("\n")));
});

test("the affiliate-source directory opens by default on desktop and is collapsed by default on phones",()=>{
 assert.ok(shopSource.includes('window.matchMedia("(max-width: 700px)").matches'));
 assert.ok(shopSource.includes('partnerDirectoryOpenByDefault ? "open" : ""'));
 assert.ok(shopSource.includes('<summary class="shop-partners-heading">'));
 assert.ok(shopSource.includes('<div class="shop-partners-grid">'));
 assert.ok(indexSource.includes("shop-affiliate-directory-toggle-20261207a"));
});


test("the phone partner directory shows three rows before scrolling",()=>{
 assert.match(styleSource, /@media\(max-width:700px\)\{[\s\S]*?\.shop-partners-grid\{\s*grid-template-columns:1fr;\s*max-height:calc\(\(3 \* var\(--shop-partner-card-height\)\) \+ 18px\);/);
});
