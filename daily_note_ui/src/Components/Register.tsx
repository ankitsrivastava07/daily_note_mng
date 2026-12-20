
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { register } from "../service/authService";
import "./CSS/Auth.css";

export default function Register() {
    const navigate = useNavigate();

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();

        setError("");
        setSuccess("");

        if (password !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        try {
            setLoading(true);
            const result = await register({
                name: name.trim(),
                email: email.trim(),
                password
            });

            //setSuccess(result.message || "Account created successfully.");
            console.info("Registration successful. Redirecting to home page.");
            navigate("/", { replace: true });

        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Registration failed. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page">
            <div className="auth-background-glow" />

            <main className="auth-main auth-register-main">

                <section className="auth-intro">
                    <div className="auth-eyebrow">
                        ✦ START SOMETHING ORGANIZED
                    </div>

                    <h1>
                        Make space
                        <br />
                        for <span>great ideas.</span>
                    </h1>

                    <p>
                        Bring your notes, projects, tasks and creative
                        work together in one organized workspace.
                    </p>

                    <div className="auth-quote">
                        <div className="auth-quote-mark">“</div>

                        <p>
                            A clear workspace creates room for clearer thinking.
                        </p>

                        <span>DAILYNOTES STUDIO ENTERPRISE</span>
                    </div>
                </section>

                <section className="auth-card register-card">

                    <div className="auth-card-top">
                        <div className="auth-card-icon">＋</div>
                        <span className="auth-card-label">
                            NEW MEMBER REGISTRATION
                        </span>
                    </div>

                    <h2>Create your account</h2>

                    <p className="auth-card-description">
                        Set up your personal Daily Note workspace.
                    </p>

                    {error && (
                        <div className="auth-message auth-error">
                            {error}
                        </div>
                    )}

                    {success && (
                        <div className="auth-message auth-success">
                            {success}
                        </div>
                    )}

                    <form onSubmit={handleRegister}>

                        <label htmlFor="register-name">FULL NAME</label>

                        <input
                            id="register-name"
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Enter your full name"
                            autoComplete="name"
                            required
                        />

                        <label htmlFor="register-email">EMAIL ADDRESS</label>

                        <input
                            id="register-email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                            autoComplete="email"
                            required
                        />

                        <label htmlFor="register-password">PASSWORD</label>

                        <div className="auth-password-input">
                            <input
                                id="register-password"
                                type={showPassword ? "text" : "password"}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Create a password"
                                autoComplete="new-password"
                                required
                            />

                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                {showPassword ? "HIDE" : "SHOW"}
                            </button>
                        </div>

                        <label htmlFor="confirm-password">
                            CONFIRM PASSWORD
                        </label>

                        <input
                            id="confirm-password"
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Re-enter your password"
                            autoComplete="new-password"
                            required
                        />

                        <button
                            className="auth-submit"
                            type="submit"
                            disabled={loading}
                        >
                            {loading ? "CREATING ACCOUNT..." : "CREATE ACCOUNT"}
                            <span>→</span>
                        </button>

                    </form>

                    <div className="auth-card-footer">
                        Already have an account?
                        <Link to="/login">Sign in</Link>
                    </div>

                    <div className="auth-secure">
                        ▣ YOUR WORKSPACE STARTS HERE
                    </div>

                </section>
            </main>
        </div>
    );
}
