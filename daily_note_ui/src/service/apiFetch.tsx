/**
 * Shared JWT-enabled fetch for DailyNotes backend microservices.
 * Automatically refreshes expired access tokens and retries requests.
 */
const AUTH_BASE_URL =
    import.meta.env.VITE_AUTH_SERVICE || "http://localhost:9098/api/auth";

// Shared refresh promise to prevent concurrent refresh calls
let refreshPromise: Promise<string | null> | null = null;

function isPresignedStorageUrl(url: URL): boolean {
    const signed =
        url.searchParams.has("X-Amz-Signature") ||
        url.searchParams.has("AWSAccessKeyId") ||
        url.searchParams.has("Signature");

    return signed && (
        url.hostname.includes("amazonaws.com") ||
        url.hostname.includes(".s3.")
    );
}

function isPublicAuthUrl(url: URL): boolean {
    const authUrl = new URL(AUTH_BASE_URL);
    const authPath = url.pathname.replace(/\/+$/, "");

    const publicEndpoints = [
        "/login",
        "/register",
        "/verify-email",
        "/resend-verification",
        "/refresh-token"
    ];

    return url.origin === authUrl.origin &&
        authPath.startsWith(authUrl.pathname) &&
        publicEndpoints.some((endpoint) => authPath.endsWith(endpoint));
}

async function refreshAccessToken(): Promise<string | null> {

    // Reuse the ongoing refresh request
    if (refreshPromise) {
        console.info("[apiFetch] Refresh already in progress, waiting");
        return refreshPromise;
    }

    refreshPromise = (async () => {

        try {
            const refreshToken = localStorage.getItem("refreshToken");

            if (!refreshToken) {
                console.info("[apiFetch] Refresh token missing");
                return null;
            }

            console.info("[apiFetch] Starting single refresh request");

            const response = await fetch(
                `${AUTH_BASE_URL.replace(/\/+$/, "")}/refresh-token`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        refreshToken: refreshToken
                    })
                }
            );

            if (!response.ok) {
                console.info("[apiFetch] Refresh failed:", response.status);
                return null;
            }

            const data = await response.json();

            if (!data.accessToken || !data.refreshToken) {
                console.info("[apiFetch] Refresh response missing tokens");
                return null;
            }

            // Synchronously save both tokens
            localStorage.setItem("accessToken", data.accessToken);
            localStorage.setItem("refreshToken", data.refreshToken);

            console.info("[apiFetch] New tokens saved successfully");

            return data.accessToken;

        } catch (error) {
            console.info("[apiFetch] Refresh request failed", error);
            return null;

        } finally {
            refreshPromise = null;
        }

    })();

    return refreshPromise;
}

export async function apiFetch(
    input: RequestInfo | URL,
    init: RequestInit = {}
): Promise<Response> {

    const requestUrl =
        input instanceof Request ? input.url :
            input instanceof URL ? input.toString() : input;

    const url = new URL(requestUrl, window.location.href);

    const headers = new Headers(
        input instanceof Request ? input.headers : undefined
    );

    new Headers(init.headers).forEach((value, key) => {
        headers.set(key, value);
    });

    const isPublic = isPublicAuthUrl(url);
    const isS3 = isPresignedStorageUrl(url);

    // Store the token used for this original request
    let accessTokenUsed: string | null = null;

    if (!isPublic && !isS3) {

        const token = localStorage.getItem("accessToken");

        accessTokenUsed = token;

        const userId =
            localStorage.getItem("userId") ||
            localStorage.getItem("userid");

        const tokenType =
            localStorage.getItem("tokenType") || "Bearer";

        if (token?.trim()) {
            headers.set(
                "Authorization",
                `${tokenType} ${token.trim()}`
            );
        } else {
            headers.delete("Authorization");
        }

        if (userId) {
            headers.set("userId", userId);
        }

        console.info("[apiFetch]", {
            url: `${url.origin}${url.pathname}`,
            tokenFound: Boolean(token),
            authorizationHeaderSet: headers.has("Authorization")
        });
    }

    const executeRequest = () =>
        fetch(
            input instanceof Request ? input.clone() : input,
            { ...init, headers: new Headers(headers) }
        );

    // First API request
    let response = await executeRequest();

    // Refresh only expired/unauthorized backend requests
    if (
        response.status === 401 &&
        !isPublic &&
        !isS3
    ) {

        console.info("[apiFetch] Received 401, attempting token refresh");

        // Another request may already have refreshed the token
        const latestAccessToken =
            localStorage.getItem("accessToken");

        if (
            latestAccessToken &&
            accessTokenUsed &&
            latestAccessToken !== accessTokenUsed
        ) {

            console.info("[apiFetch] Access token already updated, skipping refresh");

            headers.set(
                "Authorization",
                `${localStorage.getItem("tokenType") || "Bearer"} ${latestAccessToken}`
            );

        } else {

            console.info("[apiFetch] Refreshing access token");

            const newAccessToken = await refreshAccessToken();

            if (!newAccessToken) {
                console.info("[apiFetch] Refresh unavailable; keeping current page and session state");
                return response;
            }

            headers.set(
                "Authorization",
                `${localStorage.getItem("tokenType") || "Bearer"} ${newAccessToken}`
            );
        }

        console.info("[apiFetch] Retrying original API request");

        response = await executeRequest();

        if (response.status === 401) {
            console.info("[apiFetch] Request unauthorized after refresh; no automatic redirect");
        }
    }

    return response;
}
