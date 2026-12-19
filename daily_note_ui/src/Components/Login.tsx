import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { login } from "../service/authService";
import "./CSS/Auth.css";

export default function Login() {
    const navigate = useNavigate();
    const location = useLocation();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");

        try {
            setLoading(true);
            await login({ email, password });

            // Return to the originally requested protected route after login.
            const from = location.state?.from;
            const redirectTo =
                from &&
                typeof from.pathname === "string" &&
                from.pathname.startsWith("/") &&
                !from.pathname.startsWith("//")
                    ? `${from.pathname}${from.search || ""}${from.hash || ""}`
                    : "/";

            navigate(redirectTo, { replace: true });
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to login"
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page">
            <div className="auth-background-glow" />

            <header className="auth-header">
                <Link to="/login" className="auth-brand">
                    <div className="auth-brand-icon">D</div>
                    <div>
                        <div className="auth-brand-name">DAILYNOTES</div>
                        <div className="auth-brand-subtitle">
                            STUDIO ENTERPRISE
                        </div>
                    </div>
                </Link>

                <div className="auth-header-right">
                    <span className="auth-status-dot" />
                    PRIVATE WORKSPACE
                </div>
            </header>

            <main className="auth-main">
                <section className="auth-intro">
                    <div className="auth-eyebrow">
                        <span>✦</span> YOUR PERSONAL PRODUCTIVITY SPACE
                    </div>

                    <h1>
                        Your thoughts.
                        <br />
                        Your <span>workspace.</span>
                    </h1>

                    <p>
                        Organize ideas, manage tasks, create notes and
                        collaborate in one secure workspace.
                    </p>

                    <div className="auth-feature-list">
                        <div className="auth-feature">
                            <span className="auth-feature-icon">▤</span>
                            <div>
                                <strong>Smart Notes</strong>
                                <small>Keep every important idea organized.</small>
                            </div>
                        </div>

                        <div className="auth-feature">
                            <span className="auth-feature-icon">◈</span>
                            <div>
                                <strong>Workspace Management</strong>
                                <small>Manage projects and daily tasks.</small>
                            </div>
                        </div>

                        <div className="auth-feature">
                            <span className="auth-feature-icon">◉</span>
                            <div>
                                <strong>Media & Collaboration</strong>
                                <small>Capture, stream and collaborate.</small>
                            </div>
                        </div>
                    </div>
                </section>

                <section className="auth-card">
                    <div className="auth-card-top">
                        <div className="auth-card-icon">↗</div>
                        <span className="auth-card-label">MEMBER ACCESS</span>
                    </div>

                    <h2>Welcome back</h2>
                    <p className="auth-card-description">
                        Sign in to continue to your Daily Note workspace.
                    </p>

                    {error && (
                        <div className="auth-message auth-error">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleLogin}>
                        <label htmlFor="login-email">EMAIL ADDRESS</label>
                        <input
                            id="login-email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            autoComplete="email"
                            required
                        />

                        <div className="auth-password-label">
                            <label htmlFor="login-password">PASSWORD</label>
                        </div>

                        <div className="auth-password-input">
                            <input
                                id="login-password"
                                type={showPassword ? "text" : "password"}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Enter your password"
                                autoComplete="current-password"
                                required
                            />

                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                {showPassword ? "HIDE" : "SHOW"}
                            </button>
                        </div>

                        <button
                            className="auth-submit"
                            type="submit"
                            disabled={loading}
                        >
                            {loading ? "AUTHENTICATING..." : "SIGN IN"}
                            <span>→</span>
                        </button>
                    </form>

                    <div className="auth-card-footer">
                        New to DailyNotes?
                        <Link to="/register">Create an account</Link>
                    </div>

                    <div className="auth-secure">
                        <span>▣</span> SECURE AUTHENTICATED ACCESS
                    </div>
                </section>
            </main>

            <footer className="auth-footer">
                <span>© 2026 DAILYNOTES STUDIO ENTERPRISE</span>
                <span>BUILT FOR YOUR PRODUCTIVITY</span>
            </footer>
        </div>
    );
}
