import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const affiliateSource = readFileSync("shop-affiliates.js", "utf8");
const importerSource = readFileSync("scripts/import-awin-standard-feeds.mjs", "utf8");
const workflowSource = readFileSync(".github/workflows/awin-standard-feed-import.yml", "utf8");
const indexSource = readFileSync("index.html", "utf8");

const affiliateConfig = vm.runInNewContext(
  affiliateSource + "\n;({ SHOP_CATEGORIES, SHOP_PARTNERS, SHOP_HIDDEN_SOURCE_IDS })"
);

test("Cloud of Goods appears as a visible Travel & Mobility partner", () => {
  const category = affiliateConfig.SHOP_CATEGORIES.find(
    item => item.id === "travel-mobility"
  );
  const partner = affiliateConfig.SHOP_PARTNERS.find(
    item => item.id === "cloud-of-goods"
  );

  assert.equal(category?.label, "Travel & Mobility");
  assert.ok(partner, "Cloud of Goods partner must be configured");
  assert.ok(partner.categoryIds.includes("travel-mobility"));
  assert.equal(affiliateConfig.SHOP_HIDDEN_SOURCE_IDS.has("cloud-of-goods"), false);
  assert.match(partner.coverage, /United States/);
});

test("Awin importer maps Cloud of Goods to the dedicated category and service availability", () => {
  assert.match(
    importerSource,
    /partnerId:\s*"cloud-of-goods"[\s\S]*?category:\s*"travel-mobility"[\s\S]*?env:\s*"AWIN_CLOUD_OF_GOODS_FEED_URL"/
  );
  assert.match(
    importerSource,
    /feed\.partnerId === "cloud-of-goods"[\s\S]*?type:\s*"service"/
  );
});

test("GitHub Actions reads the Cloud of Goods feed URL only from a repository secret", () => {
  assert.match(
    workflowSource,
    /AWIN_CLOUD_OF_GOODS_FEED_URL:\s*\$\{\{\s*secrets\.AWIN_CLOUD_OF_GOODS_FEED_URL\s*\}\}/
  );
});

test("Shop affiliate data cache key is refreshed", () => {
  assert.match(indexSource, /shop-affiliates\.js\?v=shop-cloud-of-goods-20261207a/);
});

const snapshot = JSON.parse(
  readFileSync("data/shop-products-awin.json", "utf8")
);

test("Cloud of Goods Awin snapshot includes validated, linked rental products", () => {
  const feed = snapshot.feeds.find(
    item => item.partnerId === "cloud-of-goods"
  );
  const products = snapshot.products.filter(
    item => item.partnerId === "cloud-of-goods"
  );

  assert.equal(feed?.status, "loaded");
  assert.ok(feed.rows > 0);
  assert.ok(feed.products >= products.length);
  assert.ok(products.length > 0);
  assert.ok(products.length <= 200, "Shop applies its existing per-category product cap");

  for (const product of products) {
    assert.equal(product.category, "travel-mobility");
    assert.ok(product.title);
    assert.ok(Number.isFinite(product.price) && product.price > 0);
    assert.ok(new URL(product.image).protocol === "https:");
    assert.equal(new URL(product.affiliateUrl).hostname, "www.awin1.com");
    assert.equal(new URL(product.merchantUrl).hostname, "www.cloudofgoods.com");
    assert.equal(product.availability?.type, "service");
  }
});
