import test from "node:test";
import assert from "node:assert/strict";
import {
    NEWS_REFRESHES_PER_DAY,
    NEWS_REFRESH_INTERVAL_MS,
    NEWS_MAX_STALE_MS,
    ensureGlobalNewsCache,
    claimGlobalNewsRefresh,
    saveGlobalNewsFeed,
    seedGlobalNewsFeedIfMissing,
    releaseGlobalNewsRefresh,
    parseGlobalNewsPayload,
    isGlobalNewsPayloadUsable
} from "../functions/lib/news-cache.js";

class FakeD1 {
    constructor() {
        this.row = null;
    }

    prepare(sql) {
        const db = this;
        let values = [];
        return {
            bind(...args) {
                values = args;
                return this;
            },
            async run() {
                if (sql.trimStart().startsWith("CREATE TABLE")) return { meta: { changes: 0 } };
                if (sql.includes("INSERT OR IGNORE")) {
                    if (!db.row) {
                        db.row = {
                            cache_key: values[0],
                            payload_json: null,
                            generated_at_ms: 0,
                            last_success_at_ms: 0,
                            last_attempt_at_ms: 0,
                            next_refresh_at_ms: 0,
                            refresh_lock_until_ms: 0,
                            refresh_lock_token: null,
                            last_error: null
                        };
                    }
                    return { meta: { changes: 1 } };
                }
                if (sql.startsWith("UPDATE") && sql.includes("SET last_attempt_at_ms")) {
                    const [attempt, next, lockUntil, token, key, due, lockExpired] = values;
                    if (db.row?.cache_key === key &&
                        db.row.next_refresh_at_ms <= due &&
                        db.row.refresh_lock_until_ms <= lockExpired) {
                        Object.assign(db.row, {
                            last_attempt_at_ms: attempt,
                            next_refresh_at_ms: next,
                            refresh_lock_until_ms: lockUntil,
                            refresh_lock_token: token,
                            last_error: null
                        });
                        return { meta: { changes: 1 } };
                    }
                    return { meta: { changes: 0 } };
                }
                if (sql.startsWith("UPDATE") && sql.includes("SET payload_json") && sql.includes("refresh_lock_token IS NULL")) {
                    const [json, generated, success, key, cutoff, now] = values;
                    if (db.row?.cache_key === key &&
                        (db.row.payload_json === null || db.row.last_success_at_ms <= cutoff) &&
                        db.row.refresh_lock_token === null &&
                        db.row.refresh_lock_until_ms <= now) {
                        Object.assign(db.row, {
                            payload_json: json,
                            generated_at_ms: generated,
                            last_success_at_ms: success,
                            last_error: null
                        });
                        return { meta: { changes: 1 } };
                    }
                    return { meta: { changes: 0 } };
                }
                if (sql.startsWith("UPDATE") && sql.includes("SET payload_json")) {
                    const [json, generated, success, key, token] = values;
                    if (db.row?.cache_key === key && db.row.refresh_lock_token === token) {
                        Object.assign(db.row, {
                            payload_json: json,
                            generated_at_ms: generated,
                            last_success_at_ms: success,
                            refresh_lock_until_ms: 0,
                            refresh_lock_token: null,
                            last_error: null
                        });
                        return { meta: { changes: 1 } };
                    }
                    return { meta: { changes: 0 } };
                }
                if (sql.startsWith("UPDATE") && sql.includes("SET refresh_lock_until_ms = 0")) {
                    const [message, key, token] = values;
                    if (db.row?.cache_key === key && db.row.refresh_lock_token === token) {
                        db.row.refresh_lock_until_ms = 0;
                        db.row.refresh_lock_token = null;
                        db.row.last_error = message;
                        return { meta: { changes: 1 } };
                    }
                    return { meta: { changes: 0 } };
                }
                throw new Error("Unexpected SQL in FakeD1: " + sql);
            },
            async first() {
                return db.row ? { ...db.row } : null;
            }
        };
    }
}

test("the shared News cadence allows at most 25 attempts in a rolling day", () => {
    assert.equal(NEWS_REFRESHES_PER_DAY, 25);
    assert.equal(NEWS_REFRESH_INTERVAL_MS, 57 * 60 * 1000 + 36 * 1000);
    assert.equal(NEWS_REFRESH_INTERVAL_MS * NEWS_REFRESHES_PER_DAY, 24 * 60 * 60 * 1000);
});

test("only one request across isolates can claim a due global refresh", async () => {
    const db = new FakeD1();
    await ensureGlobalNewsCache(db);
    const first = await claimGlobalNewsRefresh(db, 1000);
    const second = await claimGlobalNewsRefresh(db, 1000);
    assert.ok(first);
    assert.equal(second, null);
    assert.equal(db.row.last_attempt_at_ms, 1000);
    assert.equal(db.row.next_refresh_at_ms, 1000 + NEWS_REFRESH_INTERVAL_MS);
});

test("a saved global feed is reused by all requests until the shared interval expires", async () => {
    const db = new FakeD1();
    await ensureGlobalNewsCache(db);
    const token = await claimGlobalNewsRefresh(db, 10_000);
    const payload = { world: [{ title: "One current story" }], __meta: { generatedAt: new Date(10_000).toISOString() } };
    await saveGlobalNewsFeed(db, token, payload, 10_000);

    const row = await ensureGlobalNewsCache(db);
    assert.deepEqual(parseGlobalNewsPayload(row), payload);
    assert.equal(isGlobalNewsPayloadUsable(row, 10_000), true);
    assert.equal(await claimGlobalNewsRefresh(db, 10_000 + NEWS_REFRESH_INTERVAL_MS - 1), null);

    const next = await claimGlobalNewsRefresh(db, 10_000 + NEWS_REFRESH_INTERVAL_MS);
    assert.ok(next);
});

test("a failed 429 attempt releases the global lock but preserves the daily request limit", async () => {
    const db = new FakeD1();
    await ensureGlobalNewsCache(db);
    const token = await claimGlobalNewsRefresh(db, 50_000);
    assert.ok(token);
    await releaseGlobalNewsRefresh(db, token, "GDELT HTTP 429");
    assert.equal(db.row.refresh_lock_token, null);
    assert.equal(db.row.last_error, "GDELT HTTP 429");
    assert.equal(await claimGlobalNewsRefresh(db, 50_000 + 60_000), null);
});

test("a saved payload is no longer eligible for stale fallback after 96 hours", async () => {
    const db = new FakeD1();
    await ensureGlobalNewsCache(db);
    const token = await claimGlobalNewsRefresh(db, 1000);
    await saveGlobalNewsFeed(db, token, { world: [], __meta: { generatedAt: new Date(1000).toISOString() } }, 1000);
    const row = await ensureGlobalNewsCache(db);
    assert.equal(isGlobalNewsPayloadUsable(row, 1000 + NEWS_MAX_STALE_MS), true);
    assert.equal(isGlobalNewsPayloadUsable(row, 1001 + NEWS_MAX_STALE_MS), false);
});

test("the previous 96-hour edge backup can seed an empty D1 feed without resetting its age", async () => {
    const db = new FakeD1();
    await ensureGlobalNewsCache(db);
    const now = Date.parse("2026-12-10T12:00:00.000Z");
    const generatedAt = now - 2 * 60 * 60 * 1000;
    const payload = {
        world: [{ title: "A previously saved story" }],
        __meta: { generatedAt: new Date(generatedAt).toISOString() }
    };

    assert.equal(await seedGlobalNewsFeedIfMissing(db, payload, generatedAt, "production", now), true);
    const row = await ensureGlobalNewsCache(db);
    assert.deepEqual(parseGlobalNewsPayload(row), payload);
    assert.equal(row.last_success_at_ms, generatedAt);
    assert.equal(isGlobalNewsPayloadUsable(row, now), true);
    assert.equal(isGlobalNewsPayloadUsable(row, generatedAt + NEWS_MAX_STALE_MS + 1), false);
    assert.equal(await seedGlobalNewsFeedIfMissing(db, payload, generatedAt, "production", now), false);
});

test("legacy cache seeding rejects expired feeds and never overwrites an active refresh lock", async () => {
    const db = new FakeD1();
    await ensureGlobalNewsCache(db);
    const now = Date.parse("2026-12-10T12:00:00.000Z");
    const expiredAt = now - NEWS_MAX_STALE_MS - 1;
    const expiredPayload = {
        world: [{ title: "Expired story" }],
        __meta: { generatedAt: new Date(expiredAt).toISOString() }
    };
    assert.equal(await seedGlobalNewsFeedIfMissing(db, expiredPayload, expiredAt, "production", now), false);

    const token = await claimGlobalNewsRefresh(db, now);
    assert.ok(token);
    const recentPayload = {
        world: [{ title: "Recent story" }],
        __meta: { generatedAt: new Date(now).toISOString() }
    };
    assert.equal(await seedGlobalNewsFeedIfMissing(db, recentPayload, now, "production", now), false);
    assert.equal(db.row.refresh_lock_token, token);
});
