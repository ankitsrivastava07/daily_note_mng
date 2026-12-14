let isRedirecting = false;

export async function apiFetch(
    input: RequestInfo | URL,
    init: RequestInit = {}
): Promise<Response> {

    const token = localStorage.getItem("accessToken");

    const headers = new Headers(init.headers);

    if (token) {
        headers.set("Authorization", `Bearer ${token}`);
    }

    const response = await fetch(input, {
        ...init,
        headers
    });

    const requestUrl = input.toString();

    // Invalid credentials during login should not trigger redirect.
    const isLoginRequest = requestUrl.includes("/api/auth/login");

    if (response.status === 401 && !isLoginRequest) {

        localStorage.removeItem("accessToken");

        if (!isRedirecting) {
            isRedirecting = true;
            window.location.replace("/login");
        }
    }

    return response;
}