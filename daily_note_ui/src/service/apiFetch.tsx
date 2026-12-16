/**
 * Shared JWT-enabled fetch for DailyNotes backend microservices.
 * Automatically refreshes expired access tokens and retries requests.
 */
const AUTH_BASE_URL =
    import.meta.env.VITE_AUTH_SERVICE || "http://localhost:9098/api/auth";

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
    if (refreshPromise) {
        return refreshPromise;
    }

    refreshPromise = (async () => {
        const refreshToken = localStorage.getItem("refreshToken");

        if (!refreshToken) {
            console.info("[apiFetch] Refresh token not found");
            return null;
        }

        try {
            console.info("[apiFetch] Refreshing access token");

            const response = await fetch(
                `${AUTH_BASE_URL}/refresh-token`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ refreshToken })
                }
            );

            if (!response.ok) {
                console.info("[apiFetch] Token refresh failed", {
                    status: response.status
                });
                return null;
            }

            const result = await response.json();
            const data = result.data ?? result;

            if (!data.accessToken || !data.refreshToken) {
                console.info("[apiFetch] Invalid refresh response");
                return null;
            }

            localStorage.setItem("accessToken", data.accessToken);
            localStorage.setItem("refreshToken", data.refreshToken);

            if (data.tokenType) {
                localStorage.setItem("tokenType", data.tokenType);
            }

            console.info("[apiFetch] Access token refreshed successfully");

            return data.accessToken;

        } catch (error) {
            console.info("[apiFetch] Refresh request failed", error);
            return null;
        }
    })();

    try {
        return await refreshPromise;
    } finally {
        refreshPromise = null;
    }
}

function clearSessionAndRedirect(): void {
   // localStorage.removeItem("accessToken");
   // localStorage.removeItem("refreshToken");
   // localStorage.removeItem("tokenType");
   // localStorage.removeItem("userId");
   // localStorage.removeItem("userName");
   // localStorage.removeItem("userEmail");

    if (
        window.location.pathname !== "/login" &&
        window.location.pathname !== "/register"
    ) {
       // window.location.href = "/login";
    }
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

    if (!isPublic && !isS3) {
        const token = localStorage.getItem("accessToken");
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

    // Refresh only expired/unauthorized backend requests.
    if (
        response.status === 401 &&
        !isPublic &&
        !isS3
    ) {
        console.info("[apiFetch] Received 401, attempting token refresh");

        const newAccessToken = await refreshAccessToken();

        if (!newAccessToken) {
            clearSessionAndRedirect();
            return response;
        }

        headers.set(
            "Authorization",
            `${localStorage.getItem("tokenType") || "Bearer"} ${newAccessToken}`
        );

        console.info("[apiFetch] Retrying original API request");

        response = await executeRequest();

        if (response.status === 401) {
            console.info("[apiFetch] Request unauthorized after refresh");
            clearSessionAndRedirect();
        }
    }

    return response;
}
