import { apiFetch } from "./apiFetch";

const AUTH_BASE_URL =
    import.meta.env.VITE_AUTH_SERVICE ||
    "http://localhost:3000/api/auth";

interface LoginRequest {
    email: string;
    password: string;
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
            result = JSON.parse(responseText);
        } catch {
            console.info("Login API returned an invalid JSON response");
        }
    }

    console.log("Login result:", response);

    if (!response.ok || !result.success) {
        console.log("Login result:", result.message);
        throw new Error(
            result.message || (
                response.status === 401
                    ? "Invalid email or password"
                    : "Unable to login"
            )
        );
    }

    const data = result.data;

    localStorage.setItem("accessToken", data.accessToken);
    localStorage.setItem("userId", data.userId);
    localStorage.setItem("userName", data.name);
    localStorage.setItem("userEmail", data.email);

    return result;
}

// LOGOUT
export async function logout() {
    try {
        await apiFetch(`${AUTH_BASE_URL}/api/auth/logout`, {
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
    const response = await fetch(`${AUTH_BASE_URL}/register`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
        },
        body: JSON.stringify(user)
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || "Registration failed");
    }

    return result;
}
