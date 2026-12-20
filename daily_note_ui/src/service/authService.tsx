import { apiFetch } from "./apiFetch";

const AUTH_BASE_URL =
    import.meta.env.VITE_AUTH_SERVICE ||
    "http://localhost:9098/api/auth";

interface LoginRequest {
    email: string;
    password: string;
}

interface LoginResponseData {
    fullName: string;
    accessToken: string;
    refreshToken: string;
    tokenType: string;
    expiresIn: number;
    userId?: string;
    name?: string;
    email?: string;
    success?: boolean;
    message?: string;
}

export async function login(credentials: LoginRequest) {

    const response = await fetch(`${AUTH_BASE_URL}/login`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
        },
        body: JSON.stringify(credentials)
    });

    const responseText = await response.text();

    let result: any = {};

    if (responseText) {
        try {
            result = JSON.parse(responseText).data || JSON.parse(responseText);
        } catch {
            console.info("Login API returned an invalid JSON response");
        }
    }

    console.log("Login result:", result);

    const data: LoginResponseData = result.data || result;

    if (result.success === false) {
        throw new Error(result.message);
    }

    if (
        !response.ok ||
        !data.accessToken ||
        !data.refreshToken
    ) {
        console.log("Login result:", result.message);

        throw new Error(
            result.message || (
                response.status === 401
                    ? "Invalid email or password"
                    : "Unable to login"
            )
        );
    }

    localStorage.setItem("accessToken", data.accessToken);
    localStorage.setItem("refreshToken", data.refreshToken);
    localStorage.setItem("expiresIn", String(data.expiresIn));
    localStorage.setItem("fullName", data.fullName || credentials.email);

    if (data.userId) {
        localStorage.setItem("userId", data.userId);
    }

    if (data.name) {
        localStorage.setItem("userName", data.name);
    }

    localStorage.setItem("userEmail", data.email || credentials.email);

    console.info("Login successful and tokens stored");

    return result;
}

// LOGOUT
export async function logout() {
    try {
        await apiFetch(`${AUTH_BASE_URL}/logout`, {
            method: "POST",
            headers: {
                "Accept": "application/json"
            }
        });

    } catch (error) {
        console.info("Logout API failed:", error);

    } finally {
        localStorage.clear();
        sessionStorage.clear();

        window.location.replace("/login");
    }
}

export async function verifyEmail(token: string) {
    const response = await fetch(`${AUTH_BASE_URL}/verify-email`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
        },
        body: JSON.stringify({ token })
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || "Email verification failed");
    }

    return result;
}

export async function resendVerificationEmail(email: string) {
    const response = await fetch(`${AUTH_BASE_URL}/resend-verification`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
        },
        body: JSON.stringify({ email })
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to resend verification email");
    }

    return result;
}

interface RegisterRequest {
    name: string;
    email: string;
    password: string;
}

export async function register(user: RegisterRequest) {

    const registerUrl =
        `${new URL(AUTH_BASE_URL).origin}/api/user/register`;

    const response = await fetch(registerUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
        },
        body: JSON.stringify(user)
    });

    const responseText = await response.text();

    let result: any = {};

    if (responseText) {
        try {
            result = JSON.parse(responseText);
        } catch {
            console.info("Login API returned an invalid JSON response");
        }
    }
    const data: LoginResponseData = result.data || result;

    if (
        !response.ok ||
        !data.accessToken ||
        !data.refreshToken
    ) {
        console.log("Register result:", result.message);

        throw new Error(
            result.message || (
                response.status === 401
                    ? "Invalid email or password"
                    : "Unable to register"
            )
        );
    }

    localStorage.setItem("accessToken", data.accessToken);
    localStorage.setItem("refreshToken", data.refreshToken);
    localStorage.setItem("expiresIn", String(data.expiresIn));
    localStorage.setItem("fullName", data.fullName || user.name);

    if (data.userId) {
        localStorage.setItem("userId", data.userId);
    }

    if (data.name) {
        localStorage.setItem("userName", data.name);
    }

    console.info("Registration successful");
    return data;
}