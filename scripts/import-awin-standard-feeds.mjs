import fs from "node:fs/promises";
import { gunzipSync, gzipSync } from "node:zlib";

const OUTPUT =
  "data/shop-products-awin.json.gz";

const META_OUTPUT =
  "data/shop-products-awin-meta.json";

const INDEX_OUTPUT =
  "data/shop-products-awin-index.json.gz";

const LEGACY_OUTPUT =
  "data/shop-products-awin.json";

const OUTPUT_DIR =
  "data/shop-products-awin";

const MAX_FEED_BYTES = 120 * 1024 * 1024;

/*
 * Central merchant shipping profiles.
 *
 * Stylevana's current official "Where do you ship to?" support page lists
 * the destinations below. This is merchant-level verified coverage, not a
 * promise that every individual SKU is eligible for every destination.
 *
 * Source:
 * https://stylevana.zendesk.com/hc/en-us/articles/43813531311897-Where-do-you-ship-to
 */
const SHIPPING_PROFILES_PATH =
  "data/shop-shipping-profiles.json";

const SHIPPING_PROFILE_DATA =
  JSON.parse(
    await fs.readFile(
      SHIPPING_PROFILES_PATH,
      "utf8"
    )
  );

const SHIPPING_PROFILES =
  SHIPPING_PROFILE_DATA?.profiles || {};

const STYLEVANA_SHIPPING_COUNTRIES =
  Array.isArray(
    SHIPPING_PROFILES.stylevana?.countries
  )
    ? SHIPPING_PROFILES.stylevana.countries
    : [];

const ISO_COUNTRY_CODES = new Set([
  "AD","AE","AF","AG","AI","AL","AM","AO","AQ","AR","AS","AT","AU","AW","AX",
  "AZ","BA","BB","BD","BE","BF","BG","BH","BI","BJ","BL","BM","BN","BO","BQ",
  "BR","BS","BT","BV","BW","BY","BZ","CA","CC","CD","CF","CG","CH","CI","CK",
  "CL","CM","CN","CO","CR","CU","CV","CW","CX","CY","CZ","DE","DJ","DK","DM",
  "DO","DZ","EC","EE","EG","EH","ER","ES","ET","FI","FJ","FK","FM","FO","FR",
  "GA","GB","GD","GE","GF","GG","GH","GI","GL","GM","GN","GP","GQ","GR","GS",
  "GT","GU","GW","GY","HK","HM","HN","HR","HT","HU","ID","IE","IL","IM","IN",
  "IO","IQ","IR","IS","IT","JE","JM","JO","JP","KE","KG","KH","KI","KM","KN",
  "KP","KR","KW","KY","KZ","LA","LB","LC","LI","LK","LR","LS","LT","LU","LV",
  "LY","MA","MC","MD","ME","MF","MG","MH","MK","ML","MM","MN","MO","MP","MQ",
  "MR","MS","MT","MU","MV","MW","MX","MY","MZ","NA","NC","NE","NF","NG","NI",
  "NL","NO","NP","NR","NU","NZ","OM","PA","PE","PF","PG","PH","PK","PL","PM",
  "PN","PR","PS","PT","PW","PY","QA","RE","RO","RS","RU","RW","SA","SB","SC",
  "SD","SE","SG","SH","SI","SJ","SK","SL","SM","SN","SO","SR","SS","ST","SV",
  "SX","SY","SZ","TC","TD","TF","TG","TH","TJ","TK","TL","TM","TN","TO","TR",
  "TT","TV","TW","TZ","UA","UG","UM","US","UY","UZ","VA","VC","VE","VG","VI",
  "VN","VU","WF","WS","YE","YT","ZA","ZM","ZW"
]);

function extractCountryCodes(value) {
  if (value === undefined || value === null) return [];

  const codes = [];
  const add = code => {
    const normalized = String(code || "").trim().toUpperCase();
    if (ISO_COUNTRY_CODES.has(normalized)) codes.push(normalized);
  };

  const visit = item => {
    if (item === null || item === undefined) return;

    if (Array.isArray(item)) {
      item.forEach(visit);
      return;
    }

    if (typeof item === "object") {
      for (const key of ["country", "country_code", "countryCode"]) {
        if (item[key]) add(item[key]);
      }
      for (const key of ["shipping", "destinations", "included_destination", "included_country"]) {
        if (item[key]) visit(item[key]);
      }
      return;
    }

    for (const token of String(item).split(/[,;|\s]+/)) {
      const match = token.match(/^[A-Za-z]{2}$/);
      if (match) add(match[0]);
    }
  };

  if (typeof value === "object") {
    visit(value);
    return [...new Set(codes)];
  }

  const text = String(value).trim();
  if (!text) return [];

  try {
    visit(JSON.parse(text));
  } catch {
    visit(text);
  }

  return [...new Set(codes)];
}

function validateShippingProfiles(profiles) {
  if (!profiles || typeof profiles !== "object") {
    throw new Error("Shipping profiles are missing or invalid.");
  }

  for (const [partnerId, profile] of Object.entries(profiles)) {
    const type = String(profile?.type || "");

    if (!["exact", "regional", "digital"].includes(type)) {
      throw new Error(
        `Invalid shipping profile type for ${partnerId}: ${type || "missing"}`
      );
    }

    const countries = Array.isArray(profile?.countries)
      ? profile.countries
      : [];

    const normalized = countries.map(code =>
      String(code || "").trim().toUpperCase()
    );

    if (new Set(normalized).size !== normalized.length) {
      throw new Error(
        `Duplicate shipping countries in profile: ${partnerId}`
      );
    }

    for (const code of normalized) {
      if (!ISO_COUNTRY_CODES.has(code)) {
        throw new Error(
          `Invalid ISO country code in shipping profile ${partnerId}: ${code}`
        );
      }
    }

    if (type === "exact" && !normalized.length) {
      throw new Error(
        `Exact shipping profile has no countries: ${partnerId}`
      );
    }

    if (type === "digital" && normalized.length) {
      throw new Error(
        `Digital availability profile should not contain physical shipping countries: ${partnerId}`
      );
    }

    if (!String(profile?.sourceLabel || "").trim()) {
      throw new Error(
        `Shipping profile has no source label: ${partnerId}`
      );
    }

    if (!String(profile?.note || "").trim()) {
      throw new Error(
        `Shipping profile has no note: ${partnerId}`
      );
    }
  }
}

validateShippingProfiles(SHIPPING_PROFILES);

const SHIPPING_PARSER_SMOKE_TESTS = [
  {
    input: "US, CA|GB",
    expected: ["US", "CA", "GB"]
  },
  {
    input: '{"country":"DE"}',
    expected: ["DE"]
  },
  {
    input: {
      shipping: [
        { country: "FR" },
        { country_code: "RS" }
      ]
    },
    expected: ["FR", "RS"]
  }
];

for (const test of SHIPPING_PARSER_SMOKE_TESTS) {
  const actual = extractCountryCodes(test.input);

  if (
    actual.length !== test.expected.length ||
    actual.some(code => !test.expected.includes(code))
  ) {
    throw new Error(
      "Shipping country parser smoke test failed."
    );
  }
}

function resolveProductShipping(row) {
  /*
   * Awin enhanced Google-format feeds support a product-level shipping
   * object with a required ISO country field. Hosted CSV feeds can also
   * expose advertiser-mapped/custom destination fields.
   *
   * Only positive country evidence is used here. Restriction prose alone
   * cannot safely be converted into a complete destination list.
   */
  const candidateKeys = [
    "shipping",
    "shipping_countries",
    "shipping_country",
    "shipping_destination",
    "shipping_destinations",
    "included_destination",
    "included_country",
    "included_countries"
  ];

  const countries = [
    ...new Set(
      candidateKeys.flatMap(key =>
        extractCountryCodes(row[key])
      )
    )
  ];

  if (!countries.length) return null;

  return {
    type: "exact",
    countries,
    coverageLabel: "",
    sourceLabel: "Awin product shipping data",
    sourceUrl: "",
    verifiedAt: "",
    note:
      "Shipping destinations were taken from product-level data supplied through the Awin feed. Merchant checkout restrictions may still apply."
  };
}

function resolveShipping(feed, row) {
  /*
   * One resolver is used for every Awin product. The strongest available
   * source wins:
   *
   *   1) product-level country data,
   *   2) verified merchant profile,
   *   3) explicitly marked exact merchant configuration,
   *   4) unknown.
   *
   * Legacy programme-region fallbacks are deliberately NOT treated as
   * exact country coverage.
   */
  const productShipping = resolveProductShipping(row);

  if (productShipping) {
    return productShipping;
  }

  const profile = SHIPPING_PROFILES[feed.partnerId];

  if (profile) {
    return {
      type: profile.type || "exact",
      countries: [...new Set(profile.countries || [])],
      coverageLabel: profile.coverageLabel || "",
      sourceLabel: profile.sourceLabel,
      sourceUrl: profile.sourceUrl || "",
      verifiedAt: profile.verifiedAt || "",
      note: profile.note
    };
  }

  if (
    feed.shippingCountries?.length &&
    feed.shippingCountriesAreExact === true
  ) {
    return {
      type: "exact-configured",
      countries: [...new Set(feed.shippingCountries)],
      coverageLabel: "",
      sourceLabel: "Merchant shipping configuration",
      sourceUrl: feed.shippingSourceUrl || "",
      verifiedAt: feed.shippingVerifiedAt || "",
      note:
        "This exact country coverage was explicitly configured for the merchant. Final product and checkout eligibility may still vary."
    };
  }

  return {
    type: "unknown",
    countries: [],
    coverageLabel: "",
    sourceLabel: "No verified shipping destination",
    sourceUrl: "",
    verifiedAt: "",
    note:
      "No reliable country-level or regional shipping coverage is available for this product or merchant."
  };
}

/*
 * Products are not capped by partner or category. The Shop grid renders
 * 50 items per page while the importer retains the complete validated feed.
 * The compressed snapshot is checked against Cloudflare Pages' asset limit.
 */

const FEEDS = [
  {
    partnerId: "stylevana",
    name: "Stylevana",
    category: "beauty-skincare",
    env: "AWIN_STYLEVANA_FEED_URL",
    shippingCountries: STYLEVANA_SHIPPING_COUNTRIES
  },
  {
    partnerId: "fntcase",
    name: "Shenzhen Feinuote Electronic Technology Co., Ltd.",
    category: "phone-accessories",
    env: "AWIN_FNTCASE_FEED_URL",
    shippingCountries: []
  },
  {
    partnerId: "dowinx-eu",
    name: "Dowinx (EU)",
    category: "gaming-office",
    env: "AWIN_DOWINX_EU_FEED_URL",
    shippingCountries: []
  },
  {
    partnerId: "king-koil",
    name: "King Koil",
    category: "sleep-mattresses",
    env: "AWIN_KING_KOIL_FEED_URL",
    shippingCountries: []
  },
  {
    partnerId: "simple-project",
    name: "Shenzhen Cangyu Technology Co., Ltd.",
    category: "bathroom-home",
    env: "AWIN_SIMPLE_PROJECT_FEED_URL",
    shippingCountries: ["US"]
  },
  {
    partnerId: "giftlab",
    name: "Giftlab",
    category: "personalized-gifts",
    env: "AWIN_GIFTLAB_FEED_URL",
    shippingCountries: []
  },
  {
    partnerId: "personalhour",
    name: "PersonalHour",
    category: "fitness-wellness",
    env: "AWIN_PERSONALHOUR_FEED_URL",
    shippingCountries: []
  },
  {
    partnerId: "everblog-us",
    name: "Everblog US",
    category: "family-tech",
    env: "AWIN_EVERBLOG_US_FEED_URL",
    shippingCountries: ["US"]
  },
  {
    partnerId: "getout",
    name: "GetOut",
    category: "family-experiences",
    env: "AWIN_GETOUT_FEED_URL",
    shippingCountries: []
  },
  {
    partnerId: "lunzo-hu",
    name: "Lunzo HU",
    category: "fashion-accessories",
    env: "AWIN_LUNZO_HU_FEED_URL",
    shippingCountries: ["HU"]
  },
  {
    partnerId: "lunzo-pl",
    name: "Lunzo PL",
    category: "fashion-accessories",
    env: "AWIN_LUNZO_PL_FEED_URL",
    shippingCountries: ["PL"]
  },
  {
    partnerId: "alison-us-ca",
    name: "Alison US CA",
    category: "education-online-courses",
    env: "AWIN_ALISON_US_CA_FEED_URL",
    shippingCountries: []
  },
  {
    partnerId: "cloud-of-goods",
    name: "Cloud of Goods",
    category: "travel-mobility",
    env: "AWIN_CLOUD_OF_GOODS_FEED_URL",
    shippingCountries: []
  }
]

function normalizeText(value) {
  return String(value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeKey(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseNumber(value) {
  if (value === undefined || value === null) return null;

  const text = String(value).trim();
  if (!text) return null;

  const normalized =
    /,\d{1,2}$/.test(text) && !/\.\d/.test(text)
      ? text.replace(/\./g, "").replace(",", ".")
      : text.replace(/,(?=\d{3}(?:\D|$))/g, "");

  const number = Number(
    normalized.replace(/[^0-9.+-]/g, "")
  );

  return Number.isFinite(number)
    ? number
    : null;
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
      continue;
    }

    if (char === ",") {
      row.push(field);
      field = "";
      continue;
    }

    if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }

    if (char === "\r") continue;

    field += char;
  }

  row.push(field);

  if (row.some(cell => cell !== "")) {
    rows.push(row);
  }

  if (!rows.length) return [];

  const headers = rows[0].map(header =>
    normalizeText(header).toLowerCase()
  );

  return rows.slice(1).map(values => {
    const object = {};
    headers.forEach((header, index) => {
      object[header] = values[index] ?? "";
    });
    return object;
  });
}

function firstValue(row, keys) {
  for (const key of keys) {
    const value = row[key];
    if (
      value !== undefined &&
      value !== null &&
      String(value).trim() !== ""
    ) {
      return String(value).trim();
    }
  }
  return "";
}

function categoryFor(feed, row) {
  const text = normalizeKey(
    [
      row.merchant_category,
      row.category_name,
      row.product_name
    ].join(" ")
  );
  const categories = [
    ["fashion-accessories", /\b(fashion|clothing|apparel|shoes|bags|accessories)\b/],
    ["beauty-skincare", /\b(beauty|skincare|skin care|cosmetic|makeup|fragrance|haircare)\b/],
    ["phone-accessories", /\b(phone|mobile|smartphone|iphone|case|charger)\b/],
    ["gaming-office", /\b(gaming|office|desk|chair|keyboard|mouse|monitor)\b/],
    ["sleep-mattresses", /\b(sleep|mattress|bedroom|pillow|bedding)\b/],
    ["bathroom-home", /\b(bathroom|home|kitchen|household|furniture|home decor)\b/],
    ["personalized-gifts", /\b(personalized|personalised|custom gift|gift)\b/],
    ["fitness-wellness", /\b(fitness|wellness|pilates|workout|yoga|gym|health)\b/],
    ["family-experiences", /\b(experience|attraction|event|family entertainment)\b/],
    ["travel-mobility", /\b(travel|mobility|rental|wheelchair|stroller|scooter|luggage)\b/],
    ["family-tech", /\b(family tech|calendar|smart home|family organization)\b/],
    ["education-online-courses", /\b(education|course|learning|training|online class)\b/]
  ];
  const matched = categories.find(([, pattern]) => pattern.test(text));
  if (matched) return matched[0];
  if (feed.category) return feed.category;

  const merchantCategory = normalizeText(row.merchant_category || row.category_name || "");
  const categoryLabel = merchantCategory || feed.name || feed.partnerId;
  return normalizeKey(categoryLabel).replace(/\s+/g, "-") || "other";
}

function toProduct(row, feed, importedAt) {
  const title = normalizeText(
    firstValue(row, ["product_name", "title", "name"])
  );

  const affiliateUrl = normalizeText(
    firstValue(row, [
      "aw_deep_link",
      "awin_deep_link",
      "deep_link",
      "purl",
      "link"
    ])
  );

  const image = normalizeText(
    firstValue(row, [
      "merchant_image_url",
      "aw_image_url",
      "large_image",
      "aw_thumb_url",
      "image_url",
      "image_link",
      "imgurl",
      "merchant_thumb",
      "thumburl"
    ])
  );

  const feedPrice = parseNumber(
    firstValue(row, ["search_price", "price"])
  );

  const feedSalePrice = parseNumber(
    firstValue(row, ["sale_price"])
  );

  const storePrice = parseNumber(
    firstValue(row, ["store_price"])
  );

  const rrpPrice = parseNumber(
    firstValue(row, [
      "rrp_price",
      "product_price_old"
    ])
  );

  const isDigitalProduct =
    SHIPPING_PROFILES[feed.partnerId]?.type === "digital";

  const price =
    Number.isFinite(feedSalePrice) &&
    Number.isFinite(feedPrice) &&
    feedSalePrice >= 0 &&
    feedSalePrice < feedPrice
      ? feedSalePrice
      : feedPrice;

  let regularPrice = feedPrice;

  if (
    Number.isFinite(storePrice) &&
    Number.isFinite(price) &&
    storePrice > price
  ) {
    regularPrice = storePrice;
  } else if (
    Number.isFinite(rrpPrice) &&
    Number.isFinite(price) &&
    rrpPrice > price
  ) {
    regularPrice = rrpPrice;
  }

  const onDiscount =
    Number.isFinite(price) &&
    Number.isFinite(regularPrice) &&
    price > 0 &&
    regularPrice > price;

  if (
    !title ||
    !affiliateUrl ||
    !/^https?:\/\//i.test(affiliateUrl) ||
    !image ||
    !Number.isFinite(price) ||
    (!isDigitalProduct && price <= 0) ||
    (isDigitalProduct && price < 0)
  ) {
    return null;
  }

  const oldPrice = onDiscount
    ? regularPrice
    : price;

  const savings =
    onDiscount
      ? oldPrice - price
      : 0;

  const popularityScore =
    onDiscount && oldPrice > 0
      ? ((oldPrice - price) / oldPrice) * 200
      : 0;

  const awProductId = normalizeText(
    firstValue(row, [
      "aw_product_id",
      "merchant_product_id",
      "id"
    ])
  );

  return {
    id:
      awProductId
        ? "awin-" + feed.partnerId + "-" + awProductId
        : "awin-" +
          feed.partnerId +
          "-" +
          encodeURIComponent(affiliateUrl),

    title,
    price: Number(price.toFixed(2)),
    oldPrice: Number(oldPrice.toFixed(2)),
    currency:
      normalizeText(
        firstValue(row, ["currency"])
      ) || "USD",
    image,
    affiliateUrl,
    merchantUrl:
      normalizeText(
        firstValue(row, ["merchant_deep_link"])
      ),
    store: feed.name,
    partnerId: feed.partnerId,
    category: categoryFor(feed, row),
    stockStatus:
      normalizeText(
        firstValue(row, [
          "stock_status",
          "in_stock"
        ])
      ) || "unknown",
    popularityScore,
    productUpdatedAt:
      normalizeText(
        firstValue(row, ["last_updated"])
      ) || importedAt,
    isOnDiscount: onDiscount,
    regularPrice: Number(oldPrice.toFixed(2)),
    salePrice:
      onDiscount
        ? Number(price.toFixed(2))
        : null,
    savings: Number(savings.toFixed(2)),
    savingsPercent:
      onDiscount && oldPrice > 0
        ? Number(
            (savings / oldPrice * 100).toFixed(2)
          )
        : 0,
    salePriceEffectiveDate: null,
    ...(() => {
      const shipping = resolveShipping(feed, row);
      return {
        shippingCountries: shipping.countries,
        shippingCoverageType: shipping.type,
        shippingCoverageLabel: shipping.coverageLabel,
        shippingSourceLabel: shipping.sourceLabel,
        shippingSourceUrl: shipping.sourceUrl,
        shippingVerifiedAt: shipping.verifiedAt,
        shippingNote: shipping.note
      };
    })(),
    awProductId,
    merchantProductId:
      normalizeText(
        firstValue(row, ["merchant_product_id"])
      ),
    brandName:
      normalizeText(
        firstValue(row, [
          "brand_name",
          "brand"
        ])
      )
  };
}

function dedupe(products) {
  const map = new Map();

  for (const product of products) {
    const key =
      normalizeKey(product.affiliateUrl) ||
      normalizeKey(
        [product.partnerId, product.title].join(" ")
      );

    if (!key) continue;

    const existing = map.get(key);

    if (
      !existing ||
      product.popularityScore >
        existing.popularityScore
    ) {
      map.set(key, product);
    }
  }

  return [...map.values()];
}

async function downloadFeed(url) {
  const response = await fetch(url, {
    headers: {
      "Accept":
        "text/csv, text/plain, application/gzip, */*",
      "User-Agent":
        "Worth-It-Shop-Awin-Importer/1.0"
    }
  });

  if (!response.ok) {
    throw new Error("HTTP " + response.status);
  }

  const buffer = Buffer.from(
    await response.arrayBuffer()
  );

  if (buffer.byteLength > MAX_FEED_BYTES) {
    throw new Error(
      "Feed exceeds safe import size."
    );
  }

  if (
    buffer.length >= 2 &&
    buffer[0] === 0x1f &&
    buffer[1] === 0x8b
  ) {
    return gunzipSync(buffer).toString("utf8");
  }

  return buffer.toString("utf8");
}

const importedAt =
  new Date().toISOString();

const products = [];
const feedStatus = [];

for (const feed of FEEDS) {
  const url =
    process.env[feed.env] || "";

  if (!url) {
    feedStatus.push({
      partnerId: feed.partnerId,
      name: feed.name,
      status: "not-configured",
      products: 0
    });
    continue;
  }

  try {
    const csv = await downloadFeed(url);
    const rows = parseCSV(csv);

    const feedProducts = rows
      .map(row =>
        toProduct(
          row,
          feed,
          importedAt
        )
      )
      .filter(Boolean)
      .sort(
        (a, b) =>
          b.popularityScore -
          a.popularityScore
      )
      ;

    products.push(...feedProducts);

    feedStatus.push({
      partnerId: feed.partnerId,
      name: feed.name,
      advertiserId: feed.advertiserId,
      status: "loaded",
      rows: rows.length,
      products: feedProducts.length
    });
  } catch (error) {
    const status = String(error?.message || error).match(/\bHTTP\s+(\d{3})\b/i)?.[1];
    feedStatus.push({
      partnerId: feed.partnerId,
      advertiserId: feed.advertiserId,
      status: "error",
      error: status
        ? "HTTP " + status + ": Affiliate feed request failed."
        : "Affiliate feed request failed.",
      products: 0
    });
  }
}

const finalProducts =
  dedupe(products)
    .sort((a, b) => b.popularityScore - a.popularityScore);

/*
 * Keep every validated product from every connected affiliate programme.
 * The Shop UI paginates at 50 cards per page. Compress the full catalogue
 * so it remains a single Cloudflare Pages asset without a product cap.
 */
await fs.rm(OUTPUT_DIR, { recursive: true, force: true });
await fs.mkdir("data", { recursive: true });
await fs.rm(LEGACY_OUTPUT, { force: true });

const output = {
  ok: true,
  configured:
    feedStatus.some(feed => feed.status === "loaded") ||
    finalProducts.length > 0,
  source: "github-standard-feed-import",
  version: importedAt.replace(/[^0-9]/g, ""),
  generatedAt: importedAt,
  totalProducts: finalProducts.length,
  feeds: feedStatus,
  products: finalProducts
};

const indexProducts = finalProducts.map(product => {
  const countries = Array.isArray(product.shippingCountries)
    ? [...new Set(product.shippingCountries)]
    : [];
  const partner = FEEDS.find(feed => feed.partnerId === product.partnerId);
  const availability = {
    type: "shipping",
    coverageType: product.shippingCoverageType || "unknown",
    coverageLabel: product.shippingCoverageLabel || "",
    countries,
    sourceLabel: product.shippingSourceLabel || "No verified shipping destination",
    sourceUrl: product.shippingSourceUrl || "",
    verifiedAt: product.shippingVerifiedAt || "",
    note: product.shippingNote || "Destination eligibility must be confirmed with the merchant."
  };

  return {
    id: product.id,
    title: product.title,
    price: product.price,
    oldPrice: product.oldPrice,
    currency: product.currency,
    image: product.image,
    affiliateUrl: product.affiliateUrl,
    store: product.store || partner?.name || "Merchant",
    partnerName: partner?.name || product.store || "Merchant",
    partnerId: product.partnerId,
    category: product.category,
    productUpdatedAt: product.productUpdatedAt,
    isOnDiscount: product.isOnDiscount === true,
    shippingCountries: countries,
    shippingCoverageType: product.shippingCoverageType || "unknown",
    shippingCoverageLabel: product.shippingCoverageLabel || "",
    shippingSourceLabel: product.shippingSourceLabel || "",
    shippingSourceUrl: product.shippingSourceUrl || "",
    shippingVerifiedAt: product.shippingVerifiedAt || "",
    shippingNote: product.shippingNote || "",
    searchText:[
      product.title,
      product.store || partner?.name || "",
      partner?.name || "",
      product.category
    ].filter(Boolean).join(" ").toLowerCase(),
    availability
  };
});

const categoryCounts = {};
const partnerCounts = {};
const countryCodes = new Set();
const partnerSummaries = {};

for (const product of indexProducts) {
  categoryCounts[product.category] = (categoryCounts[product.category] || 0) + 1;
  partnerCounts[product.partnerId] = (partnerCounts[product.partnerId] || 0) + 1;

  const summary = partnerSummaries[product.partnerId] || {
    countryCodes: [],
    regionalLabels: [],
    digitalLabels: [],
    coverageLabels: []
  };

  const codes = new Set(summary.countryCodes);
  for (const code of product.availability.countries) {
    codes.add(code);
    countryCodes.add(code);
  }
  summary.countryCodes = [...codes];

  const label = String(product.availability.coverageLabel || "").trim();
  const type = product.availability.coverageType;
  if (label && type === "regional" && !summary.regionalLabels.includes(label)) {
    summary.regionalLabels.push(label);
  } else if (label && type === "digital" && !summary.digitalLabels.includes(label)) {
    summary.digitalLabels.push(label);
  } else if (label && !summary.coverageLabels.includes(label)) {
    summary.coverageLabels.push(label);
  }

  partnerSummaries[product.partnerId] = summary;
}

for (const summary of Object.values(partnerSummaries)) {
  summary.countryCount = summary.countryCodes.length;
}

const sortedCountryCodes = [...countryCodes].sort();

const metadataOutput = {
  ok: output.ok,
  configured: output.configured,
  source: output.source,
  version: output.version,
  generatedAt: output.generatedAt,
  totalProducts: output.totalProducts,
  loadedPartnerCount: Object.keys(partnerCounts).length,
  uniqueDestinationCount: sortedCountryCodes.length,
  countryCodes: sortedCountryCodes,
  categoryCounts,
  partnerCounts,
  partnerSummaries,
  feeds: output.feeds
};

await fs.writeFile(
  META_OUTPUT,
  JSON.stringify(metadataOutput, null, 2) + "\n",
  "utf8"
);

/*
 * Precompute the display order during the feed import, not inside a
 * Cloudflare request. This avoids repeatedly sorting tens of thousands of
 * products under the Worker CPU budget.
 */
function indexedDiscountPercent(product) {
  const price=Number(product.price);
  const oldPrice=Number(product.oldPrice);
  if(!Number.isFinite(price)||!Number.isFinite(oldPrice)||oldPrice<=0)return 0;
  return Math.round(((oldPrice-price)/oldPrice)*100);
}

const titleCompare=(a,b)=>
  String(a?.title||"").localeCompare(String(b?.title||""),"en",{sensitivity:"base"}) ||
  String(a?.id||"").localeCompare(String(b?.id||""));

indexProducts.sort((a,b)=>
  indexedDiscountPercent(b)-indexedDiscountPercent(a) ||
  titleCompare(a,b)
);

const sortOrders={
  price:indexProducts.map((_,index)=>index).sort((a,b)=>
    Number(indexProducts[a].price)-Number(indexProducts[b].price) ||
    titleCompare(indexProducts[a],indexProducts[b])
  ),
  az:indexProducts.map((_,index)=>index).sort((a,b)=>
    titleCompare(indexProducts[a],indexProducts[b])
  )
};

const indexJson = JSON.stringify({
  version: output.version,
  generatedAt: output.generatedAt,
  totalProducts: indexProducts.length,
  sortOrders,
  products: indexProducts
});
const compressedIndex = gzipSync(
  Buffer.from(indexJson, "utf8"),
  { level: 9 }
);
await fs.writeFile(INDEX_OUTPUT, compressedIndex);

const indexBytes = (await fs.stat(INDEX_OUTPUT)).size;
if (indexBytes >= 25 * 1024 * 1024) {
  throw new Error("Generated compact Shop index exceeds the Cloudflare Pages 25 MiB asset limit.");
}

const outputJson = JSON.stringify(output);
const compressedOutput = gzipSync(
  Buffer.from(outputJson, "utf8"),
  { level: 9 }
);
await fs.writeFile(OUTPUT, compressedOutput);

const outputBytes = (await fs.stat(OUTPUT)).size;
if (outputBytes >= 25 * 1024 * 1024) {
  throw new Error("Generated compressed Shop snapshot exceeds the Cloudflare Pages 25 MiB asset limit.");
}

console.log(
  JSON.stringify(
    {
      output:
        OUTPUT,
      generatedAt:
        importedAt,
      feeds:
        feedStatus,
      products:
        finalProducts.length,
      compressedBytes:
        outputBytes,
      indexOutput:
        INDEX_OUTPUT,
      indexCompressedBytes:
        indexBytes,
      uncompressedBytes:
        Buffer.byteLength(outputJson, "utf8")
    },
    null,
    2
  )
);
