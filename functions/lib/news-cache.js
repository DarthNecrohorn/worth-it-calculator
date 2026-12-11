export const NEWS_REFRESHES_PER_DAY = 25;
export const NEWS_REFRESH_INTERVAL_MS = Math.floor(24 * 60 * 60 * 1000 / NEWS_REFRESHES_PER_DAY);
export const NEWS_REFRESH_LOCK_MS = 3 * 60 * 1000;
export const NEWS_FAILED_RETRY_INTERVAL_MS = 5 * 60 * 1000;
export const NEWS_ATTEMPT_WINDOW_MS = 24 * 60 * 60 * 1000;
export const NEWS_MAX_STALE_MS = 96 * 60 * 60 * 1000;
export const NEWS_CACHE_KEY = "production";
export const NEWS_CACHE_TABLE = "worth_it_news_feed_cache_v1";
export const NEWS_ATTEMPTS_TABLE = "worth_it_news_refresh_attempts_v2";

const CREATE_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS ${NEWS_CACHE_TABLE} (
    cache_key TEXT PRIMARY KEY,
    payload_json TEXT,
    generated_at_ms INTEGER NOT NULL DEFAULT 0,
    last_success_at_ms INTEGER NOT NULL DEFAULT 0,
    last_attempt_at_ms INTEGER NOT NULL DEFAULT 0,
    next_refresh_at_ms INTEGER NOT NULL DEFAULT 0,
    refresh_lock_until_ms INTEGER NOT NULL DEFAULT 0,
    refresh_lock_token TEXT,
    last_error TEXT
)`;

const CREATE_ATTEMPTS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS ${NEWS_ATTEMPTS_TABLE} (
    attempt_id INTEGER PRIMARY KEY AUTOINCREMENT,
    cache_key TEXT NOT NULL,
    attempted_at_ms INTEGER NOT NULL,
    UNIQUE(cache_key, attempted_at_ms)
)`;

const CREATE_ATTEMPTS_INDEX_SQL = `
CREATE INDEX IF NOT EXISTS idx_${NEWS_ATTEMPTS_TABLE}_window
ON ${NEWS_ATTEMPTS_TABLE} (cache_key, attempted_at_ms)
`;

const schemaReadyByDatabase = new WeakMap();

function requireD1(db) {
    if (!db || typeof db.prepare !== "function") {
        throw new Error("The shared News cache requires the Cloudflare D1 binding DB.");
    }
}

export async function ensureGlobalNewsCache(db, cacheKey = NEWS_CACHE_KEY, now = Date.now()) {
    requireD1(db);

    let schemaReady = schemaReadyByDatabase.get(db);
    if (!schemaReady) {
        schemaReady = (async () => {
            await db.prepare(CREATE_TABLE_SQL).run();
            await db.prepare(CREATE_ATTEMPTS_TABLE_SQL).run();
            await db.prepare(CREATE_ATTEMPTS_INDEX_SQL).run();
        })();
        schemaReadyByDatabase.set(db, schemaReady);
    }
    try {
        await schemaReady;
    } catch (error) {
        schemaReadyByDatabase.delete(db);
        throw error;
    }

    const selectRow = () => db.prepare(
        `SELECT cache_key, payload_json, generated_at_ms, last_success_at_ms,
                last_attempt_at_ms, next_refresh_at_ms, refresh_lock_until_ms,
                refresh_lock_token, last_error
         FROM ${NEWS_CACHE_TABLE} WHERE cache_key = ? LIMIT 1`
    ).bind(cacheKey).first();

    let row = await selectRow();
    if (!row) {
        await db.prepare(
            `INSERT OR IGNORE INTO ${NEWS_CACHE_TABLE}
                (cache_key, payload_json, generated_at_ms, last_success_at_ms,
                 last_attempt_at_ms, next_refresh_at_ms, refresh_lock_until_ms)
             VALUES (?, NULL, 0, 0, 0, 0, 0)`
        ).bind(cacheKey).run();
        row = await selectRow();
    }

    if (!row) throw new Error("The shared News cache row could not be initialized.");

    // The previous limiter stored only the latest attempt timestamp, not a
    // complete history. Reconstructing 25 evenly spaced attempts therefore
    // invents quota usage that may never have happened and can block News for
    // almost a full day after deployment. Start a new versioned ledger and
    // carry forward only the one historical attempt that the old row proves.
    // All attempts made after this migration are recorded individually below.
    const legacyAttemptAtMs = Number(row.last_attempt_at_ms || 0);
    const migrationMarker = await db.prepare(
        `SELECT 1 AS migrated
         FROM ${NEWS_ATTEMPTS_TABLE}
         WHERE cache_key = ? AND attempted_at_ms = -1
         LIMIT 1`
    ).bind(cacheKey).first();

    if (!migrationMarker) {
        if (
            Number.isFinite(legacyAttemptAtMs) &&
            legacyAttemptAtMs > now - NEWS_ATTEMPT_WINDOW_MS &&
            legacyAttemptAtMs > 0 &&
            legacyAttemptAtMs <= now + 6 * 60 * 60 * 1000
        ) {
            await db.prepare(
                `INSERT OR IGNORE INTO ${NEWS_ATTEMPTS_TABLE} (cache_key, attempted_at_ms)
                 VALUES (?, ?)`
            ).bind(cacheKey, legacyAttemptAtMs).run();
        }

        // The marker is written last so an interrupted migration can retry.
        await db.prepare(
            `INSERT OR IGNORE INTO ${NEWS_ATTEMPTS_TABLE} (cache_key, attempted_at_ms)
             VALUES (?, -1)`
        ).bind(cacheKey).run();
    }

    // Repair an interrupted claim that updated last_attempt_at_ms but whose
    // worker stopped before writing the separate attempt-ledger row. This is
    // idempotent and also handles a concurrent POP that performs this backfill
    // just before the original claimant logs its own attempt.
    if (
        Number.isFinite(legacyAttemptAtMs) &&
        legacyAttemptAtMs > now - NEWS_ATTEMPT_WINDOW_MS &&
        legacyAttemptAtMs <= now + 6 * 60 * 60 * 1000
    ) {
        await db.prepare(
            `INSERT OR IGNORE INTO ${NEWS_ATTEMPTS_TABLE} (cache_key, attempted_at_ms)
             SELECT ?, ? WHERE NOT EXISTS (
                 SELECT 1 FROM ${NEWS_ATTEMPTS_TABLE}
                 WHERE cache_key = ? AND attempted_at_ms = ?
             )`
        ).bind(cacheKey, legacyAttemptAtMs, cacheKey, legacyAttemptAtMs).run();
    }

    // Rows created by the previous release kept a failed attempt in the full
    // 57m36s success interval. Migrate those failures to the short retry
    // window; the attempt ledger still enforces the strict 25-per-24h cap.
    const failedRetryAt = legacyAttemptAtMs + NEWS_FAILED_RETRY_INTERVAL_MS;
    if (
        row.last_error &&
        !row.refresh_lock_token &&
        legacyAttemptAtMs > 0 &&
        Number(row.next_refresh_at_ms || 0) > failedRetryAt
    ) {
        await db.prepare(
            `UPDATE ${NEWS_CACHE_TABLE}
             SET next_refresh_at_ms = ?
             WHERE cache_key = ?
               AND refresh_lock_token IS NULL
               AND last_error IS NOT NULL
               AND next_refresh_at_ms > ?`
        ).bind(failedRetryAt, cacheKey, failedRetryAt).run();
        row = await selectRow();
    }

    return row;
}

function makeLockToken(now) {
    try {
        if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
            return globalThis.crypto.randomUUID();
        }
    } catch (_) {}
    return "news-" + String(now) + "-" + Math.random().toString(36).slice(2);
}

export async function expireGlobalNewsFeedForPolicyChange(
    db,
    cacheKey,
    expectedGeneratedAtMs,
    now = Date.now()
) {
    requireD1(db);

    const generatedAt = Number(expectedGeneratedAtMs);
    if (!Number.isSafeInteger(generatedAt) || generatedAt <= 0) return false;

    // Make only the exact old provider-policy generation due for refresh.
    // The attempt ledger, daily quota and existing payload remain untouched.
    const result = await db.prepare(
        `UPDATE ${NEWS_CACHE_TABLE}
         SET next_refresh_at_ms = ?,
             refresh_lock_until_ms = 0,
             refresh_lock_token = NULL
         WHERE cache_key = ?
           AND generated_at_ms = ?
           AND payload_json IS NOT NULL
           AND (refresh_lock_token IS NULL OR refresh_lock_until_ms <= ?)
           AND last_error IS NULL
           AND next_refresh_at_ms > ?`
    ).bind(now, cacheKey, generatedAt, now, now).run();

    return Number(result?.meta?.changes ?? result?.changes ?? 0) > 0;
}

export async function claimGlobalNewsRefresh(db, now = Date.now(), cacheKey = NEWS_CACHE_KEY) {
    requireD1(db);

    // Keep the ledger compact. Only attempts in the last rolling 24 hours count.
    // An expired non-null lock is a crashed/stalled refresh: allow it to be
    // reclaimed even though its original next_refresh_at_ms was scheduled
    // much later. Successful saves clear the lock and retain their full cadence.
    await db.prepare(
        `DELETE FROM ${NEWS_ATTEMPTS_TABLE}
         WHERE cache_key = ? AND attempted_at_ms >= 0 AND attempted_at_ms <= ?`
    ).bind(cacheKey, now - NEWS_ATTEMPT_WINDOW_MS).run();

    const token = makeLockToken(now);
    const result = await db.prepare(
        `UPDATE ${NEWS_CACHE_TABLE}
         SET last_attempt_at_ms = ?,
             next_refresh_at_ms = ?,
             refresh_lock_until_ms = ?,
             refresh_lock_token = ?,
             last_error = NULL
         WHERE cache_key = ?
           AND (
               next_refresh_at_ms <= ?
               OR (refresh_lock_token IS NOT NULL AND refresh_lock_until_ms <= ?)
           )
           AND refresh_lock_until_ms <= ?
           AND (
               SELECT COUNT(*) FROM ${NEWS_ATTEMPTS_TABLE}
               WHERE cache_key = ? AND attempted_at_ms > ?
           ) < ?`
    ).bind(
        now,
        now + NEWS_REFRESH_INTERVAL_MS,
        now + NEWS_REFRESH_LOCK_MS,
        token,
        cacheKey,
        now,
        now,
        now,
        cacheKey,
        now - NEWS_ATTEMPT_WINDOW_MS,
        NEWS_REFRESHES_PER_DAY
    ).run();

    const changes = Number(result?.meta?.changes ?? result?.changes ?? 0);
    if (changes < 1) return null;

    // The D1 row lock prevents concurrent claimants while this attempt is
    // appended to the rolling quota ledger.
    try {
        await db.prepare(
            `INSERT OR IGNORE INTO ${NEWS_ATTEMPTS_TABLE} (cache_key, attempted_at_ms)
             VALUES (?, ?)`
        ).bind(cacheKey, now).run();

        // A concurrent request may backfill this same just-claimed timestamp
        // while reading the legacy row. Verify the unique ledger record exists
        // instead of treating INSERT OR IGNORE changes=0 as a failed write.
        const recordedAttempt = await db.prepare(
            `SELECT 1 AS recorded
             FROM ${NEWS_ATTEMPTS_TABLE}
             WHERE cache_key = ? AND attempted_at_ms = ?
             LIMIT 1`
        ).bind(cacheKey, now).first();

        if (!recordedAttempt) {
            throw new Error("The News refresh attempt could not be recorded in the daily quota ledger.");
        }
    } catch (error) {
        await releaseGlobalNewsRefresh(
            db,
            token,
            error?.message || "Could not record the News refresh attempt.",
            cacheKey
        );
        throw error;
    }

    return token;
}

export async function getGlobalNewsRefreshQuota(db, now = Date.now(), cacheKey = NEWS_CACHE_KEY) {
    requireD1(db);
    const row = await db.prepare(
        `SELECT COUNT(*) AS attempt_count,
                MIN(attempted_at_ms) AS oldest_attempt_at_ms,
                MAX(attempted_at_ms) AS newest_attempt_at_ms
         FROM ${NEWS_ATTEMPTS_TABLE}
         WHERE cache_key = ? AND attempted_at_ms > ?`
    ).bind(cacheKey, now - NEWS_ATTEMPT_WINDOW_MS).first();

    const attempts = Math.max(0, Number(row?.attempt_count || 0));
    const oldestAttemptAtMs = Number(row?.oldest_attempt_at_ms || 0);
    const newestAttemptAtMs = Number(row?.newest_attempt_at_ms || 0);
    const nextAvailableAtMs = attempts >= NEWS_REFRESHES_PER_DAY && oldestAttemptAtMs > 0
        ? oldestAttemptAtMs + NEWS_ATTEMPT_WINDOW_MS
        : 0;

    return {
        attempts,
        remaining: Math.max(0, NEWS_REFRESHES_PER_DAY - attempts),
        oldestAttemptAtMs,
        newestAttemptAtMs,
        nextAvailableAtMs
    };
}

export async function seedGlobalNewsFeedIfMissing(
    db,
    payload,
    lastSuccessAtMs,
    cacheKey = NEWS_CACHE_KEY,
    now = Date.now()
) {
    requireD1(db);
    const generatedAt = Number(lastSuccessAtMs);
    if (
        !isNewsFeedPayloadUsable(payload, now) ||
        !Number.isFinite(generatedAt) ||
        generatedAt <= 0 ||
        now - generatedAt > NEWS_MAX_STALE_MS ||
        generatedAt - now > 6 * 60 * 60 * 1000
    ) {
        return false;
    }

    const result = await db.prepare(
        `UPDATE ${NEWS_CACHE_TABLE}
         SET payload_json = ?,
             generated_at_ms = ?,
             last_success_at_ms = ?,
             last_error = NULL
         WHERE cache_key = ?
           AND (payload_json IS NULL OR last_success_at_ms <= ?)
           AND refresh_lock_token IS NULL
           AND refresh_lock_until_ms <= ?`
    ).bind(
        JSON.stringify(payload),
        generatedAt,
        generatedAt,
        cacheKey,
        now - NEWS_MAX_STALE_MS,
        now
    ).run();

    return Number(result?.meta?.changes ?? result?.changes ?? 0) > 0;
}

export async function saveGlobalNewsFeed(
    db,
    token,
    payload,
    now = Date.now(),
    cacheKey = NEWS_CACHE_KEY,
    providerRetryAfterMs = 0
) {
    requireD1(db);
    if (!token) throw new Error("A News refresh lock token is required to save the shared feed.");
    if (!isNewsFeedPayloadUsable(payload, now)) {
        throw new Error("Cannot save an empty, undated, or stale News feed.");
    }
    const serialized = JSON.stringify(payload);
    const generatedAt = Date.parse(String(payload?.__meta?.generatedAt || "")) || now;
    const boundedRetryAfterMs = Math.min(
        6 * 60 * 60 * 1000,
        Math.max(0, Number.isFinite(Number(providerRetryAfterMs)) ? Number(providerRetryAfterMs) : 0)
    );
    const nextRefreshAt = Math.max(
        now + NEWS_REFRESH_INTERVAL_MS,
        now + boundedRetryAfterMs
    );
    const result = await db.prepare(
        `UPDATE ${NEWS_CACHE_TABLE}
         SET payload_json = ?,
             generated_at_ms = ?,
             last_success_at_ms = ?,
             next_refresh_at_ms = MAX(next_refresh_at_ms, ?),
             refresh_lock_until_ms = 0,
             refresh_lock_token = NULL,
             last_error = NULL
         WHERE cache_key = ? AND refresh_lock_token = ?`
    ).bind(
        serialized,
        generatedAt,
        now,
        now + boundedRetryAfterMs,
        cacheKey,
        token
    ).run();

    const changes = Number(result?.meta?.changes ?? result?.changes ?? 0);
    if (changes < 1) throw new Error("The shared News refresh lock expired before the feed could be saved.");
    return { generatedAt, savedAt: now, nextRefreshAt };
}

export async function releaseGlobalNewsRefresh(
    db,
    token,
    errorMessage = "News refresh failed.",
    cacheKey = NEWS_CACHE_KEY,
    retryAfterMs = NEWS_FAILED_RETRY_INTERVAL_MS
) {
    if (!db || !token) return false;
    const safeMessage = String(errorMessage || "News refresh failed.").slice(0, 500);
    const retryDelayMs = Math.min(
        6 * 60 * 60 * 1000,
        Math.max(
            NEWS_FAILED_RETRY_INTERVAL_MS,
            Number.isFinite(Number(retryAfterMs)) ? Number(retryAfterMs) : 0
        )
    );
    try {
        const result = await db.prepare(
            `UPDATE ${NEWS_CACHE_TABLE}
             SET next_refresh_at_ms = last_attempt_at_ms + ?,
                 refresh_lock_until_ms = 0,
                 refresh_lock_token = NULL,
                 last_error = ?
             WHERE cache_key = ? AND refresh_lock_token = ?`
        ).bind(
            retryDelayMs,
            safeMessage,
            cacheKey,
            token
        ).run();
        return Number(result?.meta?.changes ?? result?.changes ?? 0) > 0;
    } catch (error) {
        console.error("Could not release the global News refresh lock:", error);
        return false;
    }
}

export function parseGlobalNewsPayload(row) {
    if (!row || typeof row.payload_json !== "string" || !row.payload_json) return null;
    try {
        const payload = JSON.parse(row.payload_json);
        if (!payload || typeof payload !== "object" || Array.isArray(payload) || !payload.__meta) return null;
        return payload;
    } catch (_) {
        return null;
    }
}

export function isNewsFeedPayloadUsable(payload, now = Date.now()) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload) || !payload.__meta) {
        return false;
    }

    const generatedAt = Date.parse(String(payload.__meta.generatedAt || ""));
    if (!Number.isFinite(generatedAt)) return false;

    if (
        payload.__meta.provider === "CheckNews API" &&
        payload.__meta.checkNewsLanguage !== "en-v2"
    ) {
        return false;
    }

    const age = now - generatedAt;
    if (age > NEWS_MAX_STALE_MS || age < -6 * 60 * 60 * 1000) return false;

    // A fresh cache timestamp alone is insufficient: old/undated stories are
    // removed by the browser before rendering and would still produce an empty
    // News screen. Require at least one actual story the client will accept.
    return Object.entries(payload).some(([key, articles]) =>
        key !== "__meta" &&
        Array.isArray(articles) &&
        articles.some(article => {
            const title = String(article?.title || "").trim();
            const rawPublishedAt =
                article?.publishedAt ||
                article?.pubDate ||
                article?.date ||
                "";
            const publishedAt = Date.parse(String(rawPublishedAt).trim());
            if (!title || !Number.isFinite(publishedAt)) return false;

            const storyAge = now - publishedAt;
            return storyAge <= NEWS_MAX_STALE_MS &&
                storyAge >= -6 * 60 * 60 * 1000;
        })
    );
}

export function isGlobalNewsPayloadUsable(row, now = Date.now()) {
    const lastSuccess = Number(row?.last_success_at_ms || 0);
    const payload = parseGlobalNewsPayload(row);
    return Boolean(
        payload &&
        isNewsFeedPayloadUsable(payload, now) &&
        Number.isFinite(lastSuccess) &&
        lastSuccess > 0 &&
        now - lastSuccess <= NEWS_MAX_STALE_MS
    );
}
