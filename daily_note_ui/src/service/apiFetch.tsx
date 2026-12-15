let isRedirecting = false;

export async function apiFetch(
    input: RequestInfo | URL,
    init: RequestInit = {}
): Promise<Response> {

    try {
        const token = localStorage.getItem("accessToken");

        const headers = new Headers(init.headers);

        // Add authorization token if available
        if (token) {
            headers.set("Authorization", `Bearer ${token}`);
        }

        // Execute API request
        const response = await fetch(input, {
            ...init,
            headers
        });

        const requestUrl =
            typeof input === "string"
                ? input
                : input instanceof Request
                    ? input.url
                    : input.toString();

        // Exclude login API
        const isLoginRequest =
            requestUrl.includes("/api/auth/login");

        // Handle unauthorized response
        if (response.status === 401 && !isLoginRequest) {

            console.info(
                "401 Unauthorized detected. Invalidating user session."
            );

            if (!isRedirecting) {
                isRedirecting = true;

                // Clear browser authentication session
                localStorage.clear();
                sessionStorage.clear();

                console.info(
                    "User session cleared. Redirecting to login."
                );

                // Redirect to login page
                if (window.location.pathname !== "/login") {
                    window.location.replace("/login");
                }
            }
        }

        return response;

    } catch (error) {
        console.info("API request failed:", error);
        throw error;
    }
}