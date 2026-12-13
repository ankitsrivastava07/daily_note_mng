/**
 * Shared JWT-enabled fetch for DailyNotes backend microservices.
 * Import this in every component/service and replace backend fetch() with apiFetch().
 */
const AUTH_BASE_URL =
    import.meta.env.VITE_AUTH_SERVICE || "http://localhost:9098/api/auth";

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
    return url.origin === authUrl.origin &&
        url.pathname.startsWith(authUrl.pathname);
}

export async function apiFetch(
    input: RequestInfo | URL,
    init: RequestInit = {}
): Promise<Response> {
    const requestUrl =
        input instanceof Request ? input.url :
            input instanceof URL ? input.toString() : input;

    const url = new URL(requestUrl, window.location.href);
    const headers = new Headers(input instanceof Request ? input.headers : undefined);

    new Headers(init.headers).forEach((value, key) => headers.set(key, value));

    // Attach JWT to backend requests on any configured microservice origin.
    // Do not modify public auth requests or signed S3 uploads/downloads.
    if (!isPublicAuthUrl(url) && !isPresignedStorageUrl(url)) {
        const token = localStorage.getItem("accessToken");
        const userId =
            localStorage.getItem("userId") ||
            localStorage.getItem("userid");

        console.log("Token is ", token)

        if (token?.trim()) {
            headers.set("Authorization", `Bearer ${token.trim()}`);
        } else {
            headers.delete("Authorization");
        }

        if (userId) headers.set("userid", userId);

        console.info("[apiFetch]", {
            url: `${url.origin}${url.pathname}`,
            tokenFound: Boolean(token?.trim()),
            authorizationHeaderSet: headers.has("Authorization")
        });
    }

    const response = await fetch(input, { ...init, headers });

    if (response.status === 401) {
        console.error("Unauthorized request. Redirecting to login page.");
        localStorage.removeItem('accessToken');
        localStorage.removeItem('userId');
        localStorage.removeItem('userName');
        localStorage.removeItem('userEmail');
        //window.location.replace('/login');
    }

    return response;
}