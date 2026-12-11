import test from "node:test";
import assert from "node:assert/strict";
import {
    NEWS_REFRESHES_PER_DAY,
    NEWS_REFRESH_INTERVAL_MS,
    NEWS_REFRESH_LOCK_MS,
    NEWS_FAILED_RETRY_INTERVAL_MS,
    NEWS_ATTEMPT_WINDOW_MS,
    NEWS_MAX_STALE_MS,
    ensureGlobalNewsCache,
    expireGlobalNewsFeedForPolicyChange,
    claimGlobalNewsRefresh,
    getGlobalNewsRefreshQuota,
    isNewsFeedPayloadUsable,
    saveGlobalNewsFeed,
    seedGlobalNewsFeedIfMissing,
    releaseGlobalNewsRefresh,
    parseGlobalNewsPayload,
    isGlobalNewsPayloadUsable
} from "../functions/lib/news-cache.js";
import { onRequestGet as onRequestNewsGet, hasExpiredGlobalNewsRefreshLock, shouldServeSharedNewsPayloadFromD1, buildSharedNewsResponse } from "../functions/api/news.js";

class FakeD1 {
    constructor() {
        this.row = null;
        this.attempts = [];
        this.recordAttemptBeforeNextInsert = false;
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
                if (sql.trimStart().startsWith("CREATE TABLE") || sql.trimStart().startsWith("CREATE INDEX")) {
                    return { meta: { changes: 0 } };
                }
                if (sql.startsWith("DELETE FROM worth_it_news_refresh_attempts_v2")) {
                    const [key, cutoff] = values;
                    const previousLength = db.attempts.length;
                    db.attempts = db.attempts.filter(
                        item => item.cache_key !== key ||
                            item.attempted_at_ms < 0 ||
                            item.attempted_at_ms > cutoff
                    );
                    return { meta: { changes: previousLength - db.attempts.length } };
                }
                if (sql.includes("INSERT OR IGNORE INTO worth_it_news_refresh_attempts_v2")) {
                    const pairs = [];
                    for (let index = 0; index < values.length; index += (sql.includes("VALUES (?, -1)") ? 1 : 2)) {
                        const key = values[index];
                        const attemptedAt = sql.includes("VALUES (?, -1)") ? -1 : values[index + 1];
                        pairs.push({ cache_key: key, attempted_at_ms: attemptedAt });
                    }

                    let inserted = 0;
                    for (const entry of pairs) {
                        const exists = db.attempts.some(
                            item => item.cache_key === entry.cache_key &&
                                item.attempted_at_ms === entry.attempted_at_ms
                        );

                        if (db.recordAttemptBeforeNextInsert && !exists && entry.attempted_at_ms >= 0 && pairs.length === 1) {
                            db.attempts.push(entry);
                            db.recordAttemptBeforeNextInsert = false;
                            continue;
                        }

                        if (!exists) {
                            db.attempts.push(entry);
                            inserted += 1;
                        }
                    }
                    return { meta: { changes: inserted } };
                }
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
                if (sql.startsWith("UPDATE") && sql.includes("SET next_refresh_at_ms = ?") && sql.includes("generated_at_ms = ?")) {
                    const [nextRefresh, key, generatedAt, expiredLockCutoff, now] = values;
                    if (
                        db.row?.cache_key === key &&
                        db.row.generated_at_ms === generatedAt &&
                        db.row.payload_json !== null &&
                        (db.row.refresh_lock_token === null ||
                            db.row.refresh_lock_until_ms <= expiredLockCutoff) &&
                        db.row.last_error === null &&
                        db.row.next_refresh_at_ms > now
                    ) {
                        db.row.next_refresh_at_ms = nextRefresh;
                        db.row.refresh_lock_until_ms = 0;
                        db.row.refresh_lock_token = null;
                        return { meta: { changes: 1 } };
                    }
                    return { meta: { changes: 0 } };
                }
                if (sql.startsWith("UPDATE") && sql.includes("SET last_attempt_at_ms")) {
                    const [attempt, next, lockUntil, token, key, due, reclaimAfter, lockExpired, quotaKey, cutoff, limit] = values;
                    const recentAttempts = db.attempts.filter(
                        item => item.cache_key === quotaKey && item.attempted_at_ms > cutoff
                    ).length;
                    const cadenceIsDue = db.row?.next_refresh_at_ms <= due;
                    const previousLockExpired = db.row?.refresh_lock_token != null &&
                        db.row.refresh_lock_until_ms <= reclaimAfter;
                    if (db.row?.cache_key === key &&
                        (cadenceIsDue || previousLockExpired) &&
                        db.row.refresh_lock_until_ms <= lockExpired &&
                        recentAttempts < limit) {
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
                    const [json, generated, success, nextRefresh, key, token] = values;
                    if (db.row?.cache_key === key && db.row.refresh_lock_token === token) {
                        Object.assign(db.row, {
                            payload_json: json,
                            generated_at_ms: generated,
                            last_success_at_ms: success,
                            next_refresh_at_ms: Math.max(db.row.next_refresh_at_ms, nextRefresh),
                            refresh_lock_until_ms: 0,
                            refresh_lock_token: null,
                            last_error: null
                        });
                        return { meta: { changes: 1 } };
                    }
                    return { meta: { changes: 0 } };
                }
                if (sql.startsWith("UPDATE") && sql.includes("SET next_refresh_at_ms = ?")) {
                    const [nextRefresh, key, cutoff] = values;
                    if (db.row?.cache_key === key &&
                        db.row.refresh_lock_token === null &&
                        db.row.last_error !== null &&
                        db.row.next_refresh_at_ms > cutoff) {
                        db.row.next_refresh_at_ms = nextRefresh;
                        return { meta: { changes: 1 } };
                    }
                    return { meta: { changes: 0 } };
                }
                if (sql.startsWith("UPDATE") && sql.includes("SET next_refresh_at_ms = last_attempt_at_ms + ?")) {
                    const [retryMs, message, key, token] = values;
                    if (db.row?.cache_key === key && db.row.refresh_lock_token === token) {
                        db.row.next_refresh_at_ms =
                            db.row.last_attempt_at_ms + retryMs;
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
                if (sql.includes("SELECT 1 AS migrated")) {
                    const [key] = values;
                    return db.attempts.some(
                        item => item.cache_key === key && item.attempted_at_ms === -1
                    ) ? { migrated: 1 } : null;
                }
                if (sql.includes("SELECT 1 AS recorded")) {
                    const [key, attemptedAt] = values;
                    return db.attempts.some(
                        item => item.cache_key === key && item.attempted_at_ms === attemptedAt
                    ) ? { recorded: 1 } : null;
                }
                if (sql.includes("COUNT(*) AS attempt_count")) {
                    const [key, cutoff] = values;
                    const recent = db.attempts
                        .filter(item => item.cache_key === key && item.attempted_at_ms > cutoff)
                        .sort((a, b) => a.attempted_at_ms - b.attempted_at_ms);
                    return {
                        attempt_count: recent.length,
                        oldest_attempt_at_ms: recent[0]?.attempted_at_ms || null,
                        newest_attempt_at_ms: recent[recent.length - 1]?.attempted_at_ms || null
                    };
                }
                return db.row ? { ...db.row } : null;
            }
        };
    }
}

test("CheckNews cache is invalid until it records the international English-title policy v2", () => {
    const now = Date.parse("2026-12-10T18:00:00.000Z");
    const oldPayload = {
        world: [{
            title: "Old non-English story",
            publishedAt: new Date(now - 60_000).toISOString()
        }],
        __meta: {
            provider: "CheckNews API",
            generatedAt: new Date(now - 60_000).toISOString()
        }
    };
    const currentPayload = {
        world: [{
            title: "New English story",
            publishedAt: new Date(now - 60_000).toISOString()
        }],
        __meta: {
            provider: "CheckNews API",
            checkNewsLanguage: "en-v2",
            generatedAt: new Date(now - 60_000).toISOString()
        }
    };

    assert.equal(isNewsFeedPayloadUsable(oldPayload, now), false);
    assert.equal(isNewsFeedPayloadUsable({ ...currentPayload, __meta: { ...currentPayload.__meta, checkNewsLanguage: "en" } }, now), false);
    assert.equal(isNewsFeedPayloadUsable(currentPayload, now), true);
});

test("policy upgrades make the exact old CheckNews generation due without resetting quota", async () => {
    const db = new FakeD1();
    const now = Date.parse("2026-12-10T18:00:00.000Z");
    const generatedAt = now - 60_000;
    db.row = {
        cache_key: "production",
        payload_json: JSON.stringify({
            world: [{ title: "Old CheckNews feed", publishedAt: new Date(generatedAt).toISOString() }],
            __meta: {
                provider: "CheckNews API",
                generatedAt: new Date(generatedAt).toISOString()
            }
        }),
        generated_at_ms: generatedAt,
        last_success_at_ms: generatedAt,
        last_attempt_at_ms: generatedAt,
        next_refresh_at_ms: now + NEWS_REFRESH_INTERVAL_MS,
        refresh_lock_until_ms: 0,
        refresh_lock_token: null,
        last_error: null
    };
    db.attempts = [
        { cache_key: "production", attempted_at_ms: generatedAt },
        { cache_key: "production", attempted_at_ms: -1 }
    ];

    assert.equal(
        await expireGlobalNewsFeedForPolicyChange(db, "production", generatedAt, now),
        true
    );
    assert.equal(db.row.next_refresh_at_ms, now);
    assert.equal(db.attempts.filter(item => item.attempted_at_ms >= 0).length, 1);

    const token = await claimGlobalNewsRefresh(db, now, "production");
    assert.ok(token);
    const quota = await getGlobalNewsRefreshQuota(db, now, "production");
    assert.equal(quota.attempts, 2);
    assert.equal(quota.remaining, NEWS_REFRESHES_PER_DAY - 2);

    assert.equal(
        await expireGlobalNewsFeedForPolicyChange(db, "production", generatedAt, now + 1),
        false,
        "the old generation cannot change cadence while a refresh is in progress"
    );
});


test("policy upgrades clear an abandoned expired lock without resetting the rolling quota", async () => {
    const db = new FakeD1();
    const now = Date.parse("2026-12-11T12:00:00.000Z");
    const generatedAt = now - 60_000;
    db.row = {
        cache_key: "production",
        payload_json: JSON.stringify({
            world: [{ title: "Old combined feed", publishedAt: new Date(generatedAt).toISOString() }],
            __meta: {
                provider: "GDELT DOC 2.0 + CheckNews API",
                generatedAt: new Date(generatedAt).toISOString(),
                providers: {
                    gdelt: { available: false, articleCount: 0, errorCode: "GDELT_RATE_LIMIT" },
                    checknews: { available: true, articleCount: 1, errorCode: null }
                }
            }
        }),
        generated_at_ms: generatedAt,
        last_success_at_ms: generatedAt,
        last_attempt_at_ms: generatedAt,
        next_refresh_at_ms: now + NEWS_REFRESH_INTERVAL_MS,
        refresh_lock_until_ms: now - 1,
        refresh_lock_token: "abandoned-worker-lock",
        last_error: null
    };
    db.attempts = [
        { cache_key: "production", attempted_at_ms: generatedAt },
        { cache_key: "production", attempted_at_ms: -1 }
    ];

    await ensureGlobalNewsCache(db, "production", now);
    assert.equal(
        await expireGlobalNewsFeedForPolicyChange(db, "production", generatedAt, now),
        true
    );
    assert.equal(db.row.next_refresh_at_ms, now);
    assert.equal(db.row.refresh_lock_until_ms, 0);
    assert.equal(db.row.refresh_lock_token, null);

    const token = await claimGlobalNewsRefresh(db, now, "production");
    assert.ok(token, "the due refresh can be claimed after its abandoned lock is cleared");
    const quota = await getGlobalNewsRefreshQuota(db, now, "production");
    assert.equal(quota.attempts, 2);
    assert.equal(quota.remaining, NEWS_REFRESHES_PER_DAY - 2);
});

test("an active refresh lock is preserved by a policy migration", async () => {
    const db = new FakeD1();
    const now = Date.parse("2026-12-11T12:00:00.000Z");
    const generatedAt = now - 60_000;
    db.row = {
        cache_key: "production",
        payload_json: JSON.stringify({
            world: [{ title: "Old combined feed", publishedAt: new Date(generatedAt).toISOString() }],
            __meta: { provider: "GDELT DOC 2.0 + CheckNews API", generatedAt: new Date(generatedAt).toISOString() }
        }),
        generated_at_ms: generatedAt,
        last_success_at_ms: generatedAt,
        last_attempt_at_ms: generatedAt,
        next_refresh_at_ms: now + NEWS_REFRESH_INTERVAL_MS,
        refresh_lock_until_ms: now + NEWS_REFRESH_LOCK_MS,
        refresh_lock_token: "active-worker-lock",
        last_error: null
    };

    await ensureGlobalNewsCache(db, "production", now);
    assert.equal(
        await expireGlobalNewsFeedForPolicyChange(db, "production", generatedAt, now),
        false
    );
    assert.equal(db.row.refresh_lock_token, "active-worker-lock");
    assert.equal(db.row.refresh_lock_until_ms, now + NEWS_REFRESH_LOCK_MS);
});

test("News API migrates a renderable legacy edge backup into the empty shared D1 feed during cooldown", async () => {
    const now = Date.now();
    const lastAttempt = now - 60_000;
    const db = new FakeD1();
    db.row = {
        cache_key: "production",
        payload_json: null,
        generated_at_ms: 0,
        last_success_at_ms: 0,
        last_attempt_at_ms: lastAttempt,
        next_refresh_at_ms: lastAttempt + NEWS_REFRESH_INTERVAL_MS,
        refresh_lock_until_ms: 0,
        refresh_lock_token: null,
        last_error: "GDELT HTTP 429"
    };

    const stalePayload = {
        world: [{
            title: "A recent story retained in the edge backup",
            publishedAt: new Date(now - 60 * 60 * 1000).toISOString()
        }],
        __meta: {
            generatedAt: new Date(now - 60 * 60 * 1000).toISOString()
        }
    };

    const staleUrl = "https://worth-it-calculator.pages.dev/api/news/?news-cache-stale=v28";
    const entries = new Map([[
        staleUrl,
        new Response(JSON.stringify(stalePayload), {
            headers: { "Content-Type": "application/json" }
        })
    ]]);

    const cache = {
        async match(request) {
            const response = entries.get(request.url);
            return response ? response.clone() : null;
        },
        async put(request, response) {
            entries.set(request.url, response.clone());
        },
        async delete(request) {
            return entries.delete(request.url);
        }
    };

    const previousCaches = globalThis.caches;
    globalThis.caches = { default: cache };

    let response;
    try {
        response = await onRequestNewsGet({
            request: new Request("https://worth-it-calculator.pages.dev/api/news"),
            env: { DB: db },
            waitUntil() {}
        });
    } finally {
        if (previousCaches === undefined) delete globalThis.caches;
        else globalThis.caches = previousCaches;
    }

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("X-News-Cache"), "D1_SHARED");
    assert.equal(response.headers.get("Cache-Control"), "public, max-age=60, s-maxage=300");
    assert.equal(
        response.headers.get("X-News-Generated-At"),
        stalePayload.__meta.generatedAt
    );

    const body = await response.json();
    assert.equal(
        body.world[0].title,
        "A recent story retained in the edge backup"
    );
});

test("expired global News refresh locks are reclaimed instead of being hidden by the future cadence timestamp", () => {
    const now = Date.parse("2026-12-10T20:00:00.000Z");

    const expiredLockRow = {
        next_refresh_at_ms: now + NEWS_REFRESH_INTERVAL_MS,
        refresh_lock_token: "abandoned-refresh",
        refresh_lock_until_ms: now - 1
    };
    assert.equal(hasExpiredGlobalNewsRefreshLock(expiredLockRow, now), true);
    assert.equal(
        shouldServeSharedNewsPayloadFromD1(expiredLockRow, true, now),
        false,
        "an expired lock must not make the handler return the old payload before trying to reclaim it"
    );

    const activeLockRow = {
        ...expiredLockRow,
        refresh_lock_until_ms: now + 1
    };
    assert.equal(hasExpiredGlobalNewsRefreshLock(activeLockRow, now), false);
    assert.equal(shouldServeSharedNewsPayloadFromD1(activeLockRow, true, now), true);

    const unlockedRow = {
        ...expiredLockRow,
        refresh_lock_token: null,
        refresh_lock_until_ms: 0
    };
    assert.equal(hasExpiredGlobalNewsRefreshLock(unlockedRow, now), false);
    assert.equal(shouldServeSharedNewsPayloadFromD1(unlockedRow, true, now), true);
    assert.equal(shouldServeSharedNewsPayloadFromD1(expiredLockRow, false, now), false);
});

test("stale D1 fallback exposes safe refresh diagnostics without leaking raw provider errors", async () => {
    const generatedAt = "2026-12-10T18:46:39.669Z";
    const rawError = "GDELT DOC API rate limit reached (HTTP 429); private upstream detail";
    const response = buildSharedNewsResponse(
        {
            world: [{ title: "Previously saved article", publishedAt: generatedAt }],
            __meta: { generatedAt, provider: "GDELT DOC 2.0" }
        },
        "D1_STALE_AFTER_ERROR",
        {
            cacheRow: {
                last_attempt_at_ms: Date.parse("2026-12-10T20:48:42.000Z"),
                last_success_at_ms: Date.parse(generatedAt),
                next_refresh_at_ms: Date.now() + 5 * 60 * 1000,
                last_error: rawError
            },
            quota: {
                attempts: 7,
                remaining: NEWS_REFRESHES_PER_DAY - 7,
                oldestAttemptAtMs: Date.parse("2026-12-10T01:00:00.000Z"),
                newestAttemptAtMs: Date.parse("2026-12-10T20:48:42.000Z"),
                nextAvailableAtMs: 0
            },
            lastError: rawError
        }
    );

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("X-News-Cache"), "D1_STALE_AFTER_ERROR");
    assert.equal(response.headers.get("X-News-Generated-At"), generatedAt);
    assert.equal(response.headers.get("X-News-Last-Error-Code"), "GDELT_RATE_LIMIT");
    assert.equal(response.headers.get("X-News-Last-Attempt-At"), "2026-12-10T20:48:42.000Z");
    assert.equal(response.headers.get("X-News-Last-Success-At"), generatedAt);
    assert.ok(response.headers.get("X-News-Next-Attempt-At"));
    assert.equal(response.headers.get("X-News-Quota-Attempts"), "7");
    assert.equal(response.headers.get("X-News-Quota-Remaining"), String(NEWS_REFRESHES_PER_DAY - 7));

    const bodyText = await response.text();
    assert.equal(bodyText.includes("private upstream detail"), false);
    assert.equal(bodyText.includes(rawError), false);
});


test("shared News Retry-After uses the later of refresh cadence and rolling quota availability", async () => {
    const now = Date.now();
    const generatedAt = new Date(now - 60_000).toISOString();
    const scheduledRefreshAt = now + 5 * 60 * 1000;
    const quotaAvailableAt = now + 40 * 60 * 1000;
    const response = buildSharedNewsResponse(
        {
            world: [{ title: "Saved CheckNews story", publishedAt: generatedAt }],
            __meta: { generatedAt, provider: "GDELT Project + CheckNews API" }
        },
        "D1_DAILY_QUOTA_EXHAUSTED",
        {
            cacheRow: {
                last_attempt_at_ms: now - 60_000,
                last_success_at_ms: now - 60_000,
                next_refresh_at_ms: scheduledRefreshAt,
                refresh_lock_until_ms: 0,
                refresh_lock_token: null
            },
            quota: {
                attempts: NEWS_REFRESHES_PER_DAY,
                remaining: 0,
                oldestAttemptAtMs: now - NEWS_ATTEMPT_WINDOW_MS + 1_000,
                newestAttemptAtMs: now - 60_000,
                nextAvailableAtMs: quotaAvailableAt
            },
            nextAttemptAtMs: scheduledRefreshAt
        }
    );

    assert.equal(
        Date.parse(response.headers.get("X-News-Next-Attempt-At")),
        quotaAvailableAt,
        "the later rolling-quota time must take precedence over the earlier cadence time"
    );
    assert.ok(
        Number(response.headers.get("Retry-After")) > 39 * 60,
        "Retry-After must not instruct clients to retry before the quota is available"
    );
    assert.equal(response.headers.get("X-News-Quota-Remaining"), "0");
});

test("the shared News cadence allows at most 25 attempts in a rolling day", () => {
    assert.equal(NEWS_REFRESHES_PER_DAY, 25);
    assert.equal(NEWS_REFRESH_INTERVAL_MS, 57 * 60 * 1000 + 36 * 1000);
    assert.equal(NEWS_REFRESH_INTERVAL_MS * NEWS_REFRESHES_PER_DAY, 24 * 60 * 60 * 1000);
});

test("legacy limiter migration carries forward only the latest known attempt", async () => {
    const db = new FakeD1();
    const lastAttempt = Date.parse("2026-12-10T12:00:00.000Z");
    db.row = {
        cache_key: "production",
        payload_json: null,
        generated_at_ms: 0,
        last_success_at_ms: 0,
        last_attempt_at_ms: lastAttempt,
        next_refresh_at_ms: lastAttempt + NEWS_REFRESH_INTERVAL_MS,
        refresh_lock_until_ms: 0,
        refresh_lock_token: null,
        last_error: null
    };

    await ensureGlobalNewsCache(db, "production", lastAttempt);

    const migratedAttempts = db.attempts
        .filter(item => item.cache_key === "production" && item.attempted_at_ms >= 0)
        .map(item => item.attempted_at_ms);

    assert.deepEqual(
        migratedAttempts,
        [lastAttempt],
        "the legacy row proves only its latest attempt; older timestamps must not be fabricated"
    );
    assert.ok(db.attempts.some(item =>
        item.cache_key === "production" && item.attempted_at_ms === -1
    ), "migration marker prevents repeating the one-time backfill");

    assert.equal(
        await claimGlobalNewsRefresh(db, lastAttempt + NEWS_REFRESH_INTERVAL_MS - 1),
        null
    );
    const nextSlot = await claimGlobalNewsRefresh(
        db,
        lastAttempt + NEWS_REFRESH_INTERVAL_MS
    );
    assert.ok(nextSlot, "the legacy refresh cadence is preserved for the first post-migration attempt");

    const quota = await getGlobalNewsRefreshQuota(
        db,
        lastAttempt + NEWS_REFRESH_INTERVAL_MS
    );
    assert.equal(quota.attempts, 2);
    assert.equal(quota.remaining, NEWS_REFRESHES_PER_DAY - 2);
});

test("cache reads repair the latest attempt if a Worker stopped before writing its ledger row", async () => {
    const db = new FakeD1();
    const now = Date.parse("2026-12-10T12:00:00.000Z");
    const latestAttempt = now - 30_000;
    db.row = {
        cache_key: "production",
        payload_json: null,
        generated_at_ms: 0,
        last_success_at_ms: 0,
        last_attempt_at_ms: latestAttempt,
        next_refresh_at_ms: latestAttempt + NEWS_REFRESH_INTERVAL_MS,
        refresh_lock_until_ms: 0,
        refresh_lock_token: null,
        last_error: "Worker terminated before recording attempt"
    };
    db.attempts.push({ cache_key: "production", attempted_at_ms: -1 });

    await ensureGlobalNewsCache(db, "production", now);

    assert.ok(db.attempts.some(item =>
        item.cache_key === "production" &&
        item.attempted_at_ms === latestAttempt
    ), "the missing attempt is repaired despite an existing migration marker");
});

test("legacy quota migration preserves the latest attempt with small positive clock skew", async () => {
    const db = new FakeD1();
    const now = Date.parse("2026-12-10T12:00:00.000Z");
    const futureLastAttempt = now + 2 * 60 * 1000;
    db.row = {
        cache_key: "production",
        payload_json: null,
        generated_at_ms: 0,
        last_success_at_ms: 0,
        last_attempt_at_ms: futureLastAttempt,
        next_refresh_at_ms: futureLastAttempt + NEWS_REFRESH_INTERVAL_MS,
        refresh_lock_until_ms: 0,
        refresh_lock_token: null,
        last_error: null
    };

    await ensureGlobalNewsCache(db, "production", now);

    const recentAttempts = db.attempts.filter(
        item => item.cache_key === "production" &&
            item.attempted_at_ms >= 0 &&
            item.attempted_at_ms > now - NEWS_ATTEMPT_WINDOW_MS
    );
    assert.deepEqual(recentAttempts.map(item => item.attempted_at_ms), [futureLastAttempt]);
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

test("an abandoned News refresh can be reclaimed after its lock expires", async () => {
    const db = new FakeD1();
    const now = Date.parse("2026-12-10T12:00:00.000Z");
    await ensureGlobalNewsCache(db, "production", now);

    const firstToken = await claimGlobalNewsRefresh(db, now);
    assert.ok(firstToken);
    assert.ok(await claimGlobalNewsRefresh(db, now + NEWS_REFRESH_LOCK_MS - 1) === null);

    // Simulate a Worker ending before its finally block could release the lock.
    const recoveryTime = now + NEWS_REFRESH_LOCK_MS;
    const recoveryToken = await claimGlobalNewsRefresh(db, recoveryTime);

    assert.ok(recoveryToken, "expired refresh lock is reclaimable even though next_refresh_at_ms is still in the future");
    assert.notEqual(recoveryToken, firstToken);
    assert.equal(db.row.refresh_lock_token, recoveryToken);

    const quota = await getGlobalNewsRefreshQuota(db, recoveryTime);
    assert.equal(quota.attempts, 2, "the reclaimed refresh consumes another daily attempt");
});

test("a saved global feed is reused by all requests until the shared interval expires", async () => {
    const db = new FakeD1();
    await ensureGlobalNewsCache(db);
    const token = await claimGlobalNewsRefresh(db, 10_000);
    const payload = { world: [{ title: "One current story", publishedAt: new Date(10_000).toISOString() }], __meta: { generatedAt: new Date(10_000).toISOString() } };
    await saveGlobalNewsFeed(db, token, payload, 10_000);

    const row = await ensureGlobalNewsCache(db);
    assert.deepEqual(parseGlobalNewsPayload(row), payload);
    assert.equal(isGlobalNewsPayloadUsable(row, 10_000), true);
    assert.equal(await claimGlobalNewsRefresh(db, 10_000 + NEWS_REFRESH_INTERVAL_MS - 1), null);

    const next = await claimGlobalNewsRefresh(db, 10_000 + NEWS_REFRESH_INTERVAL_MS);
    assert.ok(next);
});

test("a successful CheckNews feed still respects GDELT Retry-After before trying GDELT again", async () => {
    const db = new FakeD1();
    const now = 80_000;
    await ensureGlobalNewsCache(db, "production", now);
    const token = await claimGlobalNewsRefresh(db, now);
    assert.ok(token);

    const payload = {
        world: [{
            title: "A CheckNews story while GDELT is rate limited",
            publishedAt: new Date(now).toISOString(),
            provider: "CheckNews API"
        }],
        __meta: { generatedAt: new Date(now).toISOString() }
    };
    const upstreamRetryAfter = 2 * 60 * 60 * 1000;
    await saveGlobalNewsFeed(db, token, payload, now, "production", upstreamRetryAfter);

    assert.equal(db.row.refresh_lock_token, null);
    assert.equal(db.row.last_error, null, "the usable CheckNews feed is still a successful refresh");
    assert.equal(db.row.next_refresh_at_ms, now + upstreamRetryAfter);
    assert.equal(await claimGlobalNewsRefresh(db, now + NEWS_REFRESH_INTERVAL_MS), null);
    assert.ok(await claimGlobalNewsRefresh(db, now + upstreamRetryAfter));
});

test("a failed 429 attempt releases the lock and can retry after five minutes", async () => {
    const db = new FakeD1();
    const now = 50_000;
    await ensureGlobalNewsCache(db, "production", now);
    const token = await claimGlobalNewsRefresh(db, now);
    assert.ok(token);
    await releaseGlobalNewsRefresh(db, token, "GDELT HTTP 429");

    assert.equal(db.row.refresh_lock_token, null);
    assert.equal(db.row.last_error, "GDELT HTTP 429");
    assert.equal(db.row.next_refresh_at_ms, now + NEWS_FAILED_RETRY_INTERVAL_MS);
    assert.equal(await claimGlobalNewsRefresh(db, now + 60_000), null);
    assert.ok(await claimGlobalNewsRefresh(db, now + NEWS_FAILED_RETRY_INTERVAL_MS));
});

test("GDELT Retry-After cooldown is retained by the shared D1 refresh lock", async () => {
    const db = new FakeD1();
    const now = 50_000;
    await ensureGlobalNewsCache(db, "production", now);
    const token = await claimGlobalNewsRefresh(db, now);
    assert.ok(token);

    const upstreamRetryAfter = 20 * 60 * 1000;
    await releaseGlobalNewsRefresh(
        db,
        token,
        "GDELT HTTP 429",
        "production",
        upstreamRetryAfter
    );

    assert.equal(db.row.refresh_lock_token, null);
    assert.equal(db.row.next_refresh_at_ms, now + upstreamRetryAfter);
    assert.equal(await claimGlobalNewsRefresh(db, now + NEWS_FAILED_RETRY_INTERVAL_MS), null);
    assert.ok(await claimGlobalNewsRefresh(db, now + upstreamRetryAfter));
});

test("a concurrent legacy backfill of the claimed timestamp does not cancel the refresh", async () => {
    const db = new FakeD1();
    const now = Date.parse("2026-12-10T12:00:00.000Z");
    await ensureGlobalNewsCache(db, "production", now);

    // Simulate another POP inserting the last_attempt_at_ms backfill first.
    db.recordAttemptBeforeNextInsert = true;
    const token = await claimGlobalNewsRefresh(db, now);

    assert.ok(token, "the existing unique ledger entry is accepted as the attempt record");
    assert.equal(db.row.refresh_lock_token, token);
    assert.equal(db.attempts.filter(item => item.attempted_at_ms >= 0).length, 1);
    assert.ok(db.attempts.some(item => item.attempted_at_ms === now));
});


test("quota exhaustion includes safe diagnostics for the rolling ledger and last failed refresh", async () => {
    const now = Date.now();
    const lastAttempt = now - NEWS_FAILED_RETRY_INTERVAL_MS;
    const oldestAttempt = now - 23 * 60 * 60 * 1000;
    const db = new FakeD1();
    db.row = {
        cache_key: "production",
        payload_json: null,
        generated_at_ms: 0,
        last_success_at_ms: 0,
        last_attempt_at_ms: lastAttempt,
        next_refresh_at_ms: lastAttempt + NEWS_FAILED_RETRY_INTERVAL_MS,
        refresh_lock_until_ms: 0,
        refresh_lock_token: null,
        last_error: "GDELT DOC API rate limit reached (HTTP 429). This raw message must not be exposed."
    };
    db.attempts = [{ cache_key: "production", attempted_at_ms: -1 }];
    const attemptSpan = lastAttempt - oldestAttempt;
    for (let index = 0; index < NEWS_REFRESHES_PER_DAY; index += 1) {
        db.attempts.push({
            cache_key: "production",
            attempted_at_ms: oldestAttempt + Math.floor(attemptSpan * index / (NEWS_REFRESHES_PER_DAY - 1))
        });
    }

    const entries = new Map();
    const cache = {
        async match(request) {
            const response = entries.get(request.url);
            return response ? response.clone() : null;
        },
        async put(request, response) {
            entries.set(request.url, response.clone());
        },
        async delete(request) {
            return entries.delete(request.url);
        }
    };

    const previousCaches = globalThis.caches;
    globalThis.caches = { default: cache };

    let response;
    try {
        response = await onRequestNewsGet({
            request: new Request("https://worth-it-calculator.pages.dev/api/news"),
            env: { DB: db },
            waitUntil() {}
        });
    } finally {
        if (previousCaches === undefined) delete globalThis.caches;
        else globalThis.caches = previousCaches;
    }

    assert.equal(response.status, 503);
    assert.equal(response.headers.get("X-News-Cache"), "D1_DAILY_QUOTA_EXHAUSTED");
    assert.equal(response.headers.get("X-News-Quota-Attempts"), "25");
    assert.equal(response.headers.get("X-News-Quota-Remaining"), "0");
    assert.equal(response.headers.get("X-News-Quota-Window-Seconds"), "86400");
    assert.equal(response.headers.get("X-News-Last-Error-Code"), "GDELT_RATE_LIMIT");
    assert.ok(response.headers.get("X-News-Quota-Oldest-Attempt"));
    assert.ok(response.headers.get("X-News-Quota-Newest-Attempt"));
    assert.ok(response.headers.get("X-News-Last-Attempt-At"));
    assert.ok(response.headers.get("X-News-Next-Attempt-At"));

    const body = await response.json();
    assert.equal(body.code, "NEWS_DAILY_QUOTA_EXHAUSTED");
    assert.equal(body.cacheState, "D1_DAILY_QUOTA_EXHAUSTED");
    assert.equal(body.diagnostics.quota.maximumAttempts, 25);
    assert.equal(body.diagnostics.quota.attemptsInWindow, 25);
    assert.equal(body.diagnostics.quota.remainingAttempts, 0);
    assert.equal(body.diagnostics.refresh.lastErrorCode, "GDELT_RATE_LIMIT");
    assert.equal(body.diagnostics.refresh.lastAttemptAt, new Date(lastAttempt).toISOString());
    assert.ok(body.diagnostics.quota.oldestAttemptAt);
    assert.ok(body.diagnostics.quota.newestAttemptAt);
    assert.ok(body.diagnostics.refresh.nextAttemptAt);
    assert.equal(
        JSON.stringify(body).includes("This raw message must not be exposed"),
        false,
        "public diagnostics expose only a safe error category"
    );
});

test("the attempt ledger enforces a strict rolling maximum of 25 refresh attempts per day", async () => {
    const db = new FakeD1();
    const start = Date.parse("2026-12-10T12:00:00.000Z");
    await ensureGlobalNewsCache(db, "production", start);

    for (let index = 0; index < NEWS_REFRESHES_PER_DAY; index += 1) {
        const attemptedAt = start + index * NEWS_FAILED_RETRY_INTERVAL_MS;
        const token = await claimGlobalNewsRefresh(db, attemptedAt);
        assert.ok(token, "attempt " + (index + 1) + " should be available");
        await releaseGlobalNewsRefresh(db, token, "test failure");
    }

    const exhaustedAt = start + NEWS_REFRESHES_PER_DAY * NEWS_FAILED_RETRY_INTERVAL_MS;
    assert.equal(await claimGlobalNewsRefresh(db, exhaustedAt), null);

    const quota = await getGlobalNewsRefreshQuota(db, exhaustedAt);
    assert.equal(quota.attempts, NEWS_REFRESHES_PER_DAY);
    assert.equal(quota.remaining, 0);
    assert.equal(quota.nextAvailableAtMs, start + NEWS_ATTEMPT_WINDOW_MS);

    const recoveredToken = await claimGlobalNewsRefresh(db, start + NEWS_ATTEMPT_WINDOW_MS + 1);
    assert.ok(recoveredToken, "one quota slot returns after the oldest attempt leaves the rolling window");
});

test("an existing failed row is migrated from the old one-hour cooldown to the five-minute retry", async () => {
    const db = new FakeD1();
    const lastAttempt = Date.parse("2026-12-10T12:00:00.000Z");
    await ensureGlobalNewsCache(db, "production", lastAttempt);
    const token = await claimGlobalNewsRefresh(db, lastAttempt);
    assert.ok(token);
    await releaseGlobalNewsRefresh(db, token, "GDELT HTTP 429");

    // Simulate a row written by the previous release.
    db.row.next_refresh_at_ms = lastAttempt + NEWS_REFRESH_INTERVAL_MS;
    const migrated = await ensureGlobalNewsCache(
        db,
        "production",
        lastAttempt + 60_000
    );
    assert.equal(
        migrated.next_refresh_at_ms,
        lastAttempt + NEWS_FAILED_RETRY_INTERVAL_MS
    );
});

test("only non-empty, correctly dated News backups within 96 hours can be served", () => {
    const now = Date.parse("2026-12-10T12:00:00.000Z");
    const recent = {
        world: [{ title: "Current story", publishedAt: new Date(now - 60_000).toISOString() }],
        __meta: { generatedAt: new Date(now - 60_000).toISOString() }
    };
    assert.equal(isNewsFeedPayloadUsable(recent, now), true);
    assert.equal(isNewsFeedPayloadUsable({
        world: [],
        __meta: recent.__meta
    }, now), false);
    assert.equal(isNewsFeedPayloadUsable({
        world: [{ title: "Stale story", publishedAt: new Date(now - NEWS_MAX_STALE_MS - 1).toISOString() }],
        __meta: recent.__meta
    }, now), false);
    assert.equal(isNewsFeedPayloadUsable({
        world: [{ title: "Undated story" }],
        __meta: recent.__meta
    }, now), false);
});

test("empty, undated and stale News feeds cannot be saved or seeded into the shared cache", async () => {
    const db = new FakeD1();
    const now = Date.parse("2026-12-10T12:00:00.000Z");
    await ensureGlobalNewsCache(db, "production", now);

    const token = await claimGlobalNewsRefresh(db, now);
    assert.ok(token);

    await assert.rejects(
        saveGlobalNewsFeed(db, token, {
            world: [],
            __meta: { generatedAt: new Date(now).toISOString() }
        }, now),
        /Cannot save an empty, undated, or stale News feed/
    );

    assert.equal(await seedGlobalNewsFeedIfMissing(db, {
        world: [{ title: "Undated story" }],
        __meta: { generatedAt: new Date(now).toISOString() }
    }, now, "production", now), false);

    assert.equal(await seedGlobalNewsFeedIfMissing(db, {
        world: [{ title: "Old story", publishedAt: new Date(now - NEWS_MAX_STALE_MS - 1).toISOString() }],
        __meta: { generatedAt: new Date(now).toISOString() }
    }, now, "production", now), false);
});

test("a saved payload is no longer eligible for stale fallback after 96 hours", async () => {
    const db = new FakeD1();
    await ensureGlobalNewsCache(db);
    const token = await claimGlobalNewsRefresh(db, 1000);
    await saveGlobalNewsFeed(db, token, {
        world: [{ title: "A recent story", publishedAt: new Date(1000).toISOString() }],
        __meta: { generatedAt: new Date(1000).toISOString() }
    }, 1000);
    const row = await ensureGlobalNewsCache(db);
    assert.equal(isGlobalNewsPayloadUsable(row, 1000 + NEWS_MAX_STALE_MS), true);
    assert.equal(isGlobalNewsPayloadUsable(row, 1001 + NEWS_MAX_STALE_MS), false);
});

test("News API exposes quota exhaustion when it cannot refresh a usable legacy provider feed", async () => {
    const now = Date.now();
    const generatedAt = now - 2 * 60 * 60 * 1000;
    const db = new FakeD1();
    await ensureGlobalNewsCache(db, "production", now);
    const legacyPayload = {
        world: [{
            title: "A previously saved CheckNews world story",
            publishedAt: new Date(generatedAt).toISOString(),
            storyUrl: "https://checknews.org/historia.php?id=123"
        }],
        __meta: {
            generatedAt: new Date(generatedAt).toISOString(),
            provider: "CheckNews API",
            checkNewsLanguage: "en-v2"
        }
    };
    Object.assign(db.row, {
        payload_json: JSON.stringify(legacyPayload),
        generated_at_ms: generatedAt,
        last_success_at_ms: generatedAt,
        last_attempt_at_ms: 0,
        next_refresh_at_ms: now + NEWS_REFRESH_INTERVAL_MS,
        refresh_lock_until_ms: 0,
        refresh_lock_token: null,
        last_error: null
    });
    db.attempts = Array.from({ length: NEWS_REFRESHES_PER_DAY }, (_, index) => ({
        cache_key: "production",
        attempted_at_ms: now - (index + 1) * 1000
    }));

    const entries = new Map();
    const pendingWrites = [];
    const previousCaches = globalThis.caches;
    globalThis.caches = {
        default: {
            async match(request) {
                const response = entries.get(request.url);
                return response ? response.clone() : null;
            },
            async put(request, response) {
                entries.set(request.url, response.clone());
            },
            async delete(request) {
                return entries.delete(request.url);
            }
        }
    };

    let response;
    try {
        response = await onRequestNewsGet({
            request: new Request("https://worth-it-calculator.pages.dev/api/news"),
            env: { DB: db },
            waitUntil(promise) {
                pendingWrites.push(promise);
            }
        });
        await Promise.all(pendingWrites);
    } finally {
        if (previousCaches === undefined) delete globalThis.caches;
        else globalThis.caches = previousCaches;
    }

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("X-News-Cache"), "D1_DAILY_QUOTA_EXHAUSTED");
    assert.equal(response.headers.get("X-News-Quota-Attempts"), String(NEWS_REFRESHES_PER_DAY));
    assert.equal(response.headers.get("X-News-Quota-Remaining"), "0");
    assert.ok(response.headers.get("X-News-Next-Attempt-At"));
    const body = await response.json();
    assert.equal(body.__meta.provider, "CheckNews API");
});

test("the News API falls back to GDELT Article List RSS after DOC 2.0 is rate limited", async () => {
    const now = Date.now();
    const isoNow = new Date(now).toISOString();
    const db = new FakeD1();
    await ensureGlobalNewsCache(db, "production", now);

    // Simulate the combined CheckNews feed saved before the GDELT RSS
    // fallback existed. Its normal refresh timestamp is still in the future.
    const legacyGeneratedAt = now - 60 * 1000;
    const legacyCombinedPayload = {
        world: [{
            title: "Previously saved CheckNews story",
            publishedAt: new Date(legacyGeneratedAt).toISOString(),
            storyUrl: "https://checknews.org/historia.php?id=legacy-1",
            provider: "CheckNews API"
        }],
        __meta: {
            generatedAt: new Date(legacyGeneratedAt).toISOString(),
            provider: "GDELT DOC 2.0 + CheckNews API",
            providers: {
                gdelt: {
                    name: "GDELT DOC 2.0",
                    available: false,
                    articleCount: 0,
                    errorCode: "GDELT_RATE_LIMIT"
                },
                checknews: {
                    name: "CheckNews API",
                    available: true,
                    articleCount: 1,
                    errorCode: null
                }
            },
            checkNewsLanguage: "en-v2"
        }
    };
    Object.assign(db.row, {
        payload_json: JSON.stringify(legacyCombinedPayload),
        generated_at_ms: legacyGeneratedAt,
        last_success_at_ms: legacyGeneratedAt,
        next_refresh_at_ms: now + 10 * 60 * 1000,
        refresh_lock_until_ms: 0,
        refresh_lock_token: null,
        last_error: null
    });

    const previousFetch = globalThis.fetch;
    const previousCaches = globalThis.caches;
    const entries = new Map();
    const pendingWrites = [];
    let gdeltCalls = 0;
    let gdeltGalCalls = 0;
    let checkNewsCalls = 0;

    globalThis.caches = {
        default: {
            async match(request) {
                const response = entries.get(request.url);
                return response ? response.clone() : null;
            },
            async put(request, response) {
                entries.set(request.url, response.clone());
            },
            async delete(request) {
                return entries.delete(request.url);
            }
        }
    };

    globalThis.fetch = async input => {
        const url = String(input);
        if (url.includes("api.gdeltproject.org/api/v2/doc/doc")) {
            gdeltCalls++;
            return new Response("Please limit requests to one every 5 seconds.", {
                status: 429,
                headers: { "Content-Type": "text/plain", "Retry-After": "120" }
            });
        }

        if (url.includes("data.gdeltproject.org/gdeltv3/gal/feed.rss")) {
            gdeltGalCalls++;
            return new Response(`<rss version="2.0"><channel><title>GDELT Article List RSS Feed</title>
<item><title>International diplomats announce ceasefire agreement after negotiations</title><link>https://gdelt.example/world/diplomatic-ceasefire-agreement</link><pubDate>${new Date(now).toUTCString()}</pubDate></item>
</channel></rss>`, {
                status: 200,
                headers: { "Content-Type": "application/rss+xml" }
            });
        }

        if (url.includes("checknews.org/api/v1/search.php")) {
            checkNewsCalls++;
            return new Response(JSON.stringify({
                results: [{
                    id: 987654,
                    title: "Parliament approves new international trade agreement",
                    permalink: "https://checknews.org/historia.php?id=987654",
                    category: "politics",
                    country: "GB",
                    language: "en",
                    first_seen_at: isoNow,
                    last_activity_at: isoNow,
                    articles: [{
                        title: "Parliament approves new international trade agreement",
                        publisher: "Example CheckNews Publisher",
                        url: "https://publisher.example/world/trade-agreement",
                        country: "GB",
                        language: "en",
                        published_at: isoNow,
                        rights: { category: "enlace", ai_use: "headline_link" }
                    }]
                }]
            }), {
                status: 200,
                headers: { "Content-Type": "application/json" }
            });
        }

        throw new Error("Unexpected upstream request: " + url);
    };

    let response;
    try {
        response = await onRequestNewsGet({
            request: new Request("https://worth-it-calculator.pages.dev/api/news"),
            env: { DB: db },
            waitUntil(promise) {
                pendingWrites.push(promise);
            }
        });
        await Promise.all(pendingWrites);
    } finally {
        globalThis.fetch = previousFetch;
        if (previousCaches === undefined) delete globalThis.caches;
        else globalThis.caches = previousCaches;
    }

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("X-News-Cache"), "D1_REFRESHED");
    assert.equal(response.headers.get("X-News-Provider"), "GDELT Project + CheckNews API");
    assert.equal(gdeltCalls, 1, "one shared DOC request should serve all categories");
    assert.equal(gdeltGalCalls, 1, "the official GDELT Article List RSS fallback should be requested once");
    assert.equal(checkNewsCalls, 1, "one shared CheckNews request should serve all categories");

    const payload = await response.json();
    assert.equal(payload.__meta.provider, "GDELT Project + CheckNews API");
    assert.equal(payload.__meta.providers.gdelt.available, true);
    assert.equal(payload.__meta.providers.gdelt.articleCount, 1);
    assert.equal(payload.__meta.providers.gdelt.endpoint, "ARTICLE_LIST_RSS");
    assert.equal(payload.__meta.providers.gdelt.fallbackFor, "GDELT_RATE_LIMIT");
    assert.equal(payload.__meta.providers.checknews.available, true);
    assert.equal(payload.__meta.providers.checknews.articleCount, 1);

    const world = payload.world || [];
    assert.equal(world.length, 2, "the world category should retain one story from each provider");
    assert.deepEqual(
        world.map(article => article.provider).sort(),
        ["CheckNews API", "GDELT GAL RSS"]
    );
    assert.ok(world.some(article => article.storyUrl === "https://checknews.org/historia.php?id=987654"));
    assert.ok(world.some(article => article.url === "https://gdelt.example/world/diplomatic-ceasefire-agreement"));

    const saved = parseGlobalNewsPayload(await ensureGlobalNewsCache(db, "production", now));
    assert.equal(saved.__meta.provider, "GDELT Project + CheckNews API");
    assert.deepEqual(
        saved.world.map(article => article.provider).sort(),
        ["CheckNews API", "GDELT GAL RSS"]
    );
});

test("the previous 96-hour edge backup can seed an empty D1 feed without resetting its age", async () => {
    const db = new FakeD1();
    await ensureGlobalNewsCache(db);
    const now = Date.parse("2026-12-10T12:00:00.000Z");
    const generatedAt = now - 2 * 60 * 60 * 1000;
    const payload = {
        world: [{ title: "A previously saved story", publishedAt: new Date(generatedAt - 60_000).toISOString() }],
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
        world: [{ title: "Expired story", publishedAt: new Date(expiredAt).toISOString() }],
        __meta: { generatedAt: new Date(expiredAt).toISOString() }
    };
    assert.equal(await seedGlobalNewsFeedIfMissing(db, expiredPayload, expiredAt, "production", now), false);

    const token = await claimGlobalNewsRefresh(db, now);
    assert.ok(token);
    const recentPayload = {
        world: [{ title: "Recent story", publishedAt: new Date(now - 60_000).toISOString() }],
        __meta: { generatedAt: new Date(now).toISOString() }
    };
    assert.equal(await seedGlobalNewsFeedIfMissing(db, recentPayload, now, "production", now), false);
    assert.equal(db.row.refresh_lock_token, token);
});
