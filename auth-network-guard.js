(function () {
    "use strict";

    const REFRESH_PATH = "/auth/v1/token";
    const RETRYABLE_STATUSES = new Set([
        408, 425, 429, 500, 502, 503, 504,
        520, 521, 522, 523, 524, 525, 526, 527
    ]);
    const COOLDOWN_MS = 30 * 1000;

    function isRefreshTokenRequest(input) {
        try {
            const rawUrl = input && typeof input === "object" && "url" in input
                ? input.url
                : String(input || "");
            const url = new URL(rawUrl, window.location.origin);
            return url.pathname === REFRESH_PATH &&
                url.searchParams.get("grant_type") === "refresh_token";
        } catch (_) {
            return false;
        }
    }

    function markUnavailable(error) {
        window.worthItAuthRetryAfter = Date.now() + COOLDOWN_MS;
        window.worthItAuthTransportUnavailable = true;
        window.worthItAuthLastTransportError = String(error?.message || error || "Auth service temporarily unavailable").slice(0, 240);
    }

    function markAvailable() {
        window.worthItAuthRetryAfter = 0;
        window.worthItAuthTransportUnavailable = false;
        window.worthItAuthLastTransportError = "";
    }

    function createSupabaseFetch(fetchImpl) {
        const baseFetch = typeof fetchImpl === "function" ? fetchImpl : window.fetch.bind(window);
        let refreshInFlight = null;

        return async function worthItSupabaseFetch(input, init) {
            if (!isRefreshTokenRequest(input)) {
                return baseFetch(input, init);
            }

            const retryAfter = Number(window.worthItAuthRetryAfter || 0);
            if (retryAfter > Date.now()) {
                throw new TypeError("Supabase Auth refresh is temporarily paused after a network or gateway error.");
            }

            if (refreshInFlight) {
                const sharedResponse = await refreshInFlight;
                return sharedResponse.clone();
            }

            const pending = Promise.resolve()
                .then(() => baseFetch(input, init))
                .then(response => {
                    if (response?.ok) {
                        markAvailable();
                    } else if (RETRYABLE_STATUSES.has(Number(response?.status))) {
                        markUnavailable("Supabase Auth returned HTTP " + response.status);
                    } else {
                        markAvailable();
                    }
                    if (!response || typeof response.clone !== "function") {
                        throw new TypeError("Supabase Auth returned an invalid fetch response.");
                    }
                    return response.clone();
                })
                .catch(error => {
                    // Do not turn an explicit caller cancellation into a global outage.
                    if (error?.name !== "AbortError") markUnavailable(error);
                    throw error;
                });

            refreshInFlight = pending;
            try {
                const response = await pending;
                return response.clone();
            } finally {
                if (refreshInFlight === pending) refreshInFlight = null;
            }
        };
    }

    window.worthItCreateSupabaseFetch = createSupabaseFetch;
    window.worthItAuthRetryAfter = Number(window.worthItAuthRetryAfter || 0);
    window.worthItAuthTransportUnavailable = Boolean(window.worthItAuthTransportUnavailable);
})();
