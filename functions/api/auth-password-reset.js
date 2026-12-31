const SITE_ORIGIN = "https://calcainfo.com";
const PREVIEW_ORIGIN_PATTERN =
    /^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.worth-it-calculator\.pages\.dev$/;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_BODY_BYTES = 12000;

function allowedOrigin(origin) {
    return origin === SITE_ORIGIN ||
        origin === "https://www.calcainfo.com" ||
        origin === "https://worth-it-calculator.pages.dev" ||
        PREVIEW_ORIGIN_PATTERN.test(origin);
}

function json(data, status, origin) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store, max-age=0",
            "Pragma": "no-cache",
            "Vary": "Origin",
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type"
        }
    });
}

function genericSuccess(origin) {
    return json({
        success: true,
        message: "If an account exists for that email, a password reset link has been sent."
    }, 200, origin);
}

async function digestEmail(email, secret) {
    const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
    );
    const signature = await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(email)
    );
    return Array.from(new Uint8Array(signature), value =>
        value.toString(16).padStart(2, "0")
    ).join("");
}

async function reserveEmailWindow(db, emailHash, now) {
    await db.prepare(
        "CREATE TABLE IF NOT EXISTS worth_it_password_reset_limits (" +
        "email_hash TEXT PRIMARY KEY, requested_at INTEGER NOT NULL)"
    ).run();

    // Remove expired cooldown rows opportunistically; no scheduled Worker needed.
    await db.prepare(
        "DELETE FROM worth_it_password_reset_limits WHERE requested_at <= ?"
    ).bind(now - WINDOW_MS).run();

    const result = await db.prepare(
        "INSERT INTO worth_it_password_reset_limits (email_hash, requested_at) " +
        "VALUES (?, ?) ON CONFLICT(email_hash) DO UPDATE SET requested_at=excluded.requested_at " +
        "WHERE worth_it_password_reset_limits.requested_at <= ?"
    ).bind(emailHash, now, now - WINDOW_MS).run();

    const changes = Number(
        result?.meta?.changes ??
        result?.changes ??
        0
    );
    return changes > 0;
}

async function releaseEmailWindow(db, emailHash, requestedAt) {
    await db.prepare(
        "DELETE FROM worth_it_password_reset_limits WHERE email_hash = ? AND requested_at = ?"
    ).bind(emailHash, requestedAt).run();
}

export async function onRequestOptions(context) {
    const request = context.request;
    const origin = request.headers.get("Origin") || new URL(request.url).origin;
    if (!allowedOrigin(origin)) return json({ error: "Forbidden origin." }, 403, SITE_ORIGIN);
    return new Response(null, {
        status: 204,
        headers: {
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Cache-Control": "no-store",
            "Vary": "Origin"
        }
    });
}

export async function onRequestPost(context) {
    const { request, env } = context;
    const origin = request.headers.get("Origin") || new URL(request.url).origin;
    if (!allowedOrigin(origin)) return json({ error: "Forbidden origin." }, 403, SITE_ORIGIN);

    const length = Number(request.headers.get("Content-Length") || 0);
    if (length > MAX_BODY_BYTES) return json({ error: "Request is too large." }, 413, origin);

    let body;
    try {
        body = await request.json();
    } catch (_) {
        return json({ error: "Invalid request." }, 400, origin);
    }

    const email = typeof body?.email === "string"
        ? body.email.trim().toLowerCase()
        : "";
    const captchaToken = typeof body?.captchaToken === "string"
        ? body.captchaToken.trim()
        : "";

    if (
        email.length > 320 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        captchaToken.length > 8192
    ) {
        return json({
            error: !captchaToken
                ? "Please complete the security check."
                : "Enter a valid email address."
        }, 400, origin);
    }

    const supabaseUrl = String(env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
    const publishableKey = String(env.SUPABASE_PUBLISHABLE_KEY || "").trim();
    const rateLimitSecret = String(
        env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || ""
    ).trim();
    const db = env.DB;

    if (!supabaseUrl || !publishableKey || !rateLimitSecret || !db) {
        console.error("Password recovery service is missing its Supabase or D1 binding.");
        return json({ error: "Password recovery is temporarily unavailable." }, 503, origin);
    }

    let emailHash = "";
    let requestedAt = 0;
    try {
        emailHash = await digestEmail(email, rateLimitSecret);
        requestedAt = Date.now();
        const allowed = await reserveEmailWindow(db, emailHash, requestedAt);
        if (!allowed) {
            // Keep the response identical for known and unknown addresses.
            return genericSuccess(origin);
        }

        const redirectTo = origin + "/";
        const response = await fetch(
            supabaseUrl + "/auth/v1/recover?redirect_to=" + encodeURIComponent(redirectTo),
            {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "apikey": publishableKey,
                "Accept": "application/json",
                ...(request.headers.get("CF-Connecting-IP")
                    ? { "Sb-Forwarded-For": request.headers.get("CF-Connecting-IP") }
                    : {})
            },
            body: JSON.stringify({
                email,
                ...(captchaToken
                    ? { gotrue_meta_security: { captcha_token: captchaToken } }
                    : {})
            })
        });

        if (response.ok) return genericSuccess(origin);

        const payload = await response.json().catch(() => ({}));
        const message = String(payload?.msg || payload?.message || payload?.error_description || "").toLowerCase();
        if (
            response.status === 429 ||
            /rate.?limit|email rate limit|over_email_send_rate_limit/.test(message)
        ) {
            return genericSuccess(origin);
        }

        // Avoid revealing whether an address is registered. Operational failures
        // are logged without logging the submitted email or the upstream body.
        await releaseEmailWindow(db, emailHash, requestedAt);
        console.error("Supabase password recovery request failed:", response.status);
        return json({ error: "Password recovery is temporarily unavailable. Please try again later." }, 503, origin);
    } catch (error) {
        if (typeof emailHash === "string" && Number.isFinite(requestedAt)) {
            try { await releaseEmailWindow(db, emailHash, requestedAt); } catch (_) {}
        }
        console.error("Password recovery request failed:", error?.message || "Unknown error");
        return json({ error: "Password recovery is temporarily unavailable. Please try again later." }, 503, origin);
    }
}
