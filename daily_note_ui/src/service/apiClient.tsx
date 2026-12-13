import axios, {
    AxiosHeaders,
    type InternalAxiosRequestConfig
} from "axios";

const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL || "http://localhost:9091";

const AUTH_BASE_URL =
    import.meta.env.VITE_AUTH_SERVICE || "http://localhost:9098/api/auth";

const apiClient = axios.create({
    baseURL: API_BASE_URL,
    timeout: 30000
});

function isPublicAuthRequest(config: InternalAxiosRequestConfig): boolean {
    const requestUrl = new URL(
        config.url || "",
        config.baseURL || API_BASE_URL
    );

    const authUrl = new URL(AUTH_BASE_URL);

    return (
        requestUrl.origin === authUrl.origin &&
        requestUrl.pathname.startsWith(authUrl.pathname)
    );
}

function isPresignedStorageRequest(
    config: InternalAxiosRequestConfig
): boolean {
    const requestUrl = new URL(
        config.url || "",
        config.baseURL || API_BASE_URL
    );

    const hasSignature =
        requestUrl.searchParams.has("X-Amz-Signature") ||
        requestUrl.searchParams.has("AWSAccessKeyId") ||
        requestUrl.searchParams.has("Signature");

    const isStorageHost =
        requestUrl.hostname.includes("amazonaws.com") ||
        requestUrl.hostname.includes(".s3.");

    return hasSignature && isStorageHost;
}

// REQUEST INTERCEPTOR
apiClient.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
        const headers = AxiosHeaders.from(config.headers);

        if (
            !isPublicAuthRequest(config) &&
            !isPresignedStorageRequest(config)
        ) {
            const token = localStorage.getItem("accessToken");

            const userId =
                localStorage.getItem("userId") ||
                localStorage.getItem("userid");

            if (token?.trim()) {
                headers.set(
                    "Authorization",
                    `Bearer ${token.trim()}`
                );
            } else {
                headers.delete("Authorization");
            }

            if (userId) {
                headers.set("userid", userId);
            }

            console.info("[apiClient] Request:", {
                method: config.method,
                url: config.url,
                tokenAttached: Boolean(token?.trim())
            });
        }

        config.headers = headers;
        return config;
    },
    (error) => Promise.reject(error)
);

// RESPONSE INTERCEPTOR
apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
        console.info("[apiClient] Response failed:", {
            status: error.response?.status,
            url: error.config?.url,
            message: error.message
        });

        // 401: No redirect, no logout, no token deletion.
        return Promise.reject(error);
    }
);

export default apiClient;