export const NEWS_REFRESHES_PER_DAY = 25;
export const NEWS_REFRESH_INTERVAL_MS = Math.floor(24 * 60 * 60 * 1000 / NEWS_REFRESHES_PER_DAY);
export const NEWS_REFRESH_LOCK_MS = 3 * 60 * 1000;
export const NEWS_MAX_STALE_MS = 96 * 60 * 60 * 1000;
export const NEWS_CACHE_KEY = "production";
export const NEWS_CACHE_TABLE = "worth_it_news_feed_cache_v1";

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

const schemaReadyByDatabase = new WeakMap();

function requireD1(db) {
    if (!db || typeof db.prepare !== "function") {
        throw new Error("The shared News cache requires the Cloudflare D1 binding DB.");
    }
}

export async function ensureGlobalNewsCache(db, cacheKey = NEWS_CACHE_KEY) {
    requireD1(db);

    let schemaReady = schemaReadyByDatabase.get(db);
    if (!schemaReady) {
        schemaReady = db.prepare(CREATE_TABLE_SQL).run();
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

export async function claimGlobalNewsRefresh(db, now = Date.now(), cacheKey = NEWS_CACHE_KEY) {
    requireD1(db);
    const token = makeLockToken(now);
    const result = await db.prepare(
        `UPDATE ${NEWS_CACHE_TABLE}
         SET last_attempt_at_ms = ?,
             next_refresh_at_ms = ?,
             refresh_lock_until_ms = ?,
             refresh_lock_token = ?,
             last_error = NULL
         WHERE cache_key = ?
           AND next_refresh_at_ms <= ?
           AND refresh_lock_until_ms <= ?`
    ).bind(
        now,
        now + NEWS_REFRESH_INTERVAL_MS,
        now + NEWS_REFRESH_LOCK_MS,
        token,
        cacheKey,
        now,
        now
    ).run();

    const changes = Number(result?.meta?.changes ?? result?.changes ?? 0);
    return changes > 0 ? token : null;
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
        !payload ||
        typeof payload !== "object" ||
        Array.isArray(payload) ||
        !payload.__meta ||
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

export async function saveGlobalNewsFeed(db, token, payload, now = Date.now(), cacheKey = NEWS_CACHE_KEY) {
    requireD1(db);
    if (!token) throw new Error("A News refresh lock token is required to save the shared feed.");
    const serialized = JSON.stringify(payload);
    const generatedAt = Date.parse(String(payload?.__meta?.generatedAt || "")) || now;
    const result = await db.prepare(
        `UPDATE ${NEWS_CACHE_TABLE}
         SET payload_json = ?,
             generated_at_ms = ?,
             last_success_at_ms = ?,
             refresh_lock_until_ms = 0,
             refresh_lock_token = NULL,
             last_error = NULL
         WHERE cache_key = ? AND refresh_lock_token = ?`
    ).bind(
        serialized,
        generatedAt,
        now,
        cacheKey,
        token
    ).run();

    const changes = Number(result?.meta?.changes ?? result?.changes ?? 0);
    if (changes < 1) throw new Error("The shared News refresh lock expired before the feed could be saved.");
    return { generatedAt, savedAt: now, nextRefreshAt: now + NEWS_REFRESH_INTERVAL_MS };
}

export async function releaseGlobalNewsRefresh(db, token, errorMessage = "News refresh failed.", cacheKey = NEWS_CACHE_KEY) {
    if (!db || !token) return false;
    const safeMessage = String(errorMessage || "News refresh failed.").slice(0, 500);
    try {
        const result = await db.prepare(
            `UPDATE ${NEWS_CACHE_TABLE}
             SET refresh_lock_until_ms = 0,
                 refresh_lock_token = NULL,
                 last_error = ?
             WHERE cache_key = ? AND refresh_lock_token = ?`
        ).bind(safeMessage, cacheKey, token).run();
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

export function isGlobalNewsPayloadUsable(row, now = Date.now()) {
    const lastSuccess = Number(row?.last_success_at_ms || 0);
    return Boolean(
        parseGlobalNewsPayload(row) &&
        Number.isFinite(lastSuccess) &&
        lastSuccess > 0 &&
        now - lastSuccess <= NEWS_MAX_STALE_MS
    );
}
