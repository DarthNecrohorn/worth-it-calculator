import { recordAdminApiUsage } from "../lib/admin-usage.js";

const SITE_ORIGIN = "https://calcainfo.com";
const USERNAME_PATTERN = /^(?=.{3,20}$)[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)?$/;
const MAX_USERNAME_LENGTH = 20;
const USERNAME_BANNED_STEMS = [
    "fuck","shit","bitch","cunt","dick","cock","pussy","whore","slut",
    "bastard","asshole","arsehole","motherfucker","bullshit","dumbass",
    "jackass","nigger","nigga","faggot","retard","retarded","pedo",
    "pedophile","porn","xxx","blowjob","handjob","jizz","rape","rapist",
    "nazi","hitler","kkk"
];

const RESERVED_USERNAME_PREFIXES = [
    "admin","administrator","moderator","mod","staff","support",
    "official","security","owner","root","worthit"
];

function normalizeUsernameForModeration(username) {
    return String(username || "")
        .toLowerCase()
        .replace(/_/g, "")
        .replace(/[01345789]/g, character => ({
            "0":"o","1":"i","3":"e","4":"a","5":"s","7":"t",
            "8":"b","9":"g"
        }[character] || character));
}

function validateUsernameModeration(username) {
    const normalized =
        normalizeUsernameForModeration(username);

    if (
        USERNAME_BANNED_STEMS.some(
            term => normalized.includes(term)
        )
    ) {
        return {
            valid: false,
            reason: "This username contains language that isn't allowed on CalcaInfo."
        };
    }

    if (
        RESERVED_USERNAME_PREFIXES.some(prefix =>
            normalized === prefix ||
            /^\d+$/.test(normalized.slice(prefix.length)) &&
            normalized.startsWith(prefix)
        )
    ) {
        return {
            valid: false,
            reason: "This username is reserved and cannot be used."
        };
    }

    if ((String(username).match(/[0-9]/g) || []).length >= 7) {
        return {
            valid: false,
            reason: "Usernames cannot contain phone numbers or other long numeric identifiers."
        };
    }

    return {
        valid: true,
        reason: ""
    };
}


function jsonResponse(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
            "Access-Control-Allow-Origin": SITE_ORIGIN,
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Allow-Methods": "GET, OPTIONS"
        }
    });
}

async function listUsersPage(supabaseUrl, supabaseSecret, page) {
    const response = await fetch(
        supabaseUrl +
        "/auth/v1/admin/users?page=" +
        encodeURIComponent(page) +
        "&per_page=1000",
        {
            method: "GET",
            headers: {
                "apikey": supabaseSecret,
                "Authorization": "Bearer " + supabaseSecret,
                "Accept": "application/json"
            }
        }
    );

    if (!response.ok) {
        throw new Error("Could not inspect the account directory.");
    }

    return await response.json();
}

async function usernameExists(supabaseUrl, supabaseSecret, username) {
    const target = username.toLowerCase();

    for (let page = 1; page <= 50; page += 1) {
        const payload = await listUsersPage(
            supabaseUrl,
            supabaseSecret,
            page
        );

        const users = Array.isArray(payload?.users)
            ? payload.users
            : [];

        const exists = users.some((candidate) => {
            const stored = candidate?.user_metadata?.username;

            return (
                typeof stored === "string" &&
                stored.toLowerCase() === target
            );
        });

        if (exists) return true;
        if (users.length < 1000) break;
    }

    return false;
}

export async function onRequestOptions() {
    return jsonResponse({}, 204);
}

export async function onRequestGet(context) {
    recordAdminApiUsage(context, {
        apiKey: "auth-username-availability",
        provider: "Supabase Auth"
    });
    const request = context.request;
    const env = context.env;
    const origin = request.headers.get("Origin") || "";

    if (origin && origin !== SITE_ORIGIN && origin !== new URL(request.url).origin) {
        return jsonResponse({ error: "Forbidden origin." }, 403);
    }

    const username = (
        new URL(request.url).searchParams.get("username") || ""
    ).trim();

    if (!USERNAME_PATTERN.test(username)) {
        return jsonResponse({
            available: false,
            valid: false,
            reason: "Username must be 3–20 characters, use only letters, numbers, and up to one _."
        }, 200);
    }

    const moderation =
        validateUsernameModeration(username);

    if (!moderation.valid) {
        return jsonResponse({
            available: false,
            valid: false,
            reason: moderation.reason
        }, 200);
    }

    const supabaseUrl = String(env.SUPABASE_URL || "").trim();
    const supabaseSecret = String(
        env.SUPABASE_SECRET_KEY ||
        env.SUPABASE_SERVICE_ROLE_KEY ||
        ""
    ).trim();

    if (!supabaseUrl || !supabaseSecret) {
        return jsonResponse({
            error: "Authentication server configuration is incomplete."
        }, 500);
    }

    try {
        const exists = await usernameExists(
            supabaseUrl,
            supabaseSecret,
            username
        );

        return jsonResponse({
            available: !exists,
            valid: true
        });
    } catch (error) {
        console.error("Username availability error:", error);

        return jsonResponse({
            error: "Could not check username availability."
        }, 503);
    }
}
