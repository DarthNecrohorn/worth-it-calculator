import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const newsUi = readFileSync(new URL("../news-ui.js", import.meta.url), "utf8");
const start = newsUi.indexOf("function newsSourceKey(");
const end = newsUi.indexOf("function showNewsCategory(", start);
assert.ok(start >= 0 && end > start, "News source-balancing helpers exist");

const helpers = vm.runInNewContext(
    newsUi.slice(start, end) + "; ({ newsSourceKey, newsCountryKey, balanceAllNewsSources });",
    { URL }
);

test("All News limits repeated publishers and prevents one country from dominating", () => {
    const articles = [];
    for (let index = 0; index < 12; index += 1) {
        articles.push({
            source: "Publisher " + (index % 4),
            sourceCountry: "US",
            url: "https://publisher-" + (index % 4) + ".example/story/" + index
        });
    }
    for (let index = 0; index < 6; index += 1) {
        articles.push({
            source: "UK Publisher " + (index % 2),
            sourceCountry: "GB",
            url: "https://uk-" + (index % 2) + ".example/story/" + index
        });
    }

    const selected = helpers.balanceAllNewsSources(articles, 3, 8);
    const publisherCounts = new Map();
    const countryCounts = new Map();

    for (const article of selected) {
        publisherCounts.set(article.source, (publisherCounts.get(article.source) || 0) + 1);
        countryCounts.set(article.sourceCountry, (countryCounts.get(article.sourceCountry) || 0) + 1);
    }

    assert.ok(selected.length > 0);
    assert.ok([...publisherCounts.values()].every(count => count <= 3));
    assert.equal(countryCounts.get("US"), 8);
    assert.equal(countryCounts.get("GB"), 6);
});

test("All News retains stories whose publisher country is not known", () => {
    const selected = helpers.balanceAllNewsSources([
        { source: "Unknown one", sourceCountry: "", url: "https://unknown.example/1" },
        { source: "Unknown two", sourceCountry: "", url: "https://unknown.example/2" }
    ], 3, 1);

    assert.equal(selected.length, 2);
});
