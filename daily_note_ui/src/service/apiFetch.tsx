let isRedirecting = false;

export async function apiFetch(
    input: RequestInfo | URL,
    init: RequestInit = {}
): Promise<Response> {

    try {
        const token = localStorage.getItem("accessToken");

        // Preserve headers from existing Request
        const headers = new Headers(
            input instanceof Request ? input.headers : undefined
        );

        // Merge headers provided in init
        new Headers(init.headers).forEach((value, key) => {
            headers.set(key, value);
        });

        // Add authorization token if available
        if (token) {
            headers.set("Authorization", `Bearer ${token}`);
        }

        // Execute API request
        const response = await fetch(input, {
            ...init,
            headers
        });

        // Resolve actual request URL
        const requestUrl = input instanceof Request
            ? input.url
            : input.toString();

        const pathname = new URL(
            requestUrl,
            window.location.origin
        ).pathname;

        // Exclude login API
        const isLoginRequest =
            pathname.endsWith("/api/auth/login");

        // Handle unauthorized response
        if (response.status === 401 && !isLoginRequest) {

            console.info(
                "401 Unauthorized detected. Invalidating user session."
            );

            if (!isRedirecting) {
                isRedirecting = true;

                // Clear browser authentication session
                //localStorage.clear();
                //sessionStorage.clear();

                console.info(
                    "User session cleared. Redirecting to login."
                );

                // Redirect to login page
                if (window.location.pathname !== "/login") {
                    //window.location.replace("/login");
                }
            }
        }

        return response;

    } catch (error) {
        console.info("API request failed:", error);
        throw error;
    }
}