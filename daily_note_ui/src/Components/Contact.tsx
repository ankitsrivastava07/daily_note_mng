
import React, { useState } from "react";
import "./CSS/Contact.css";

type ContactFormData = {
    name: string;
    email: string;
    subject: string;
    message: string;
};

function Contact() {
    const [formData, setFormData] = useState<ContactFormData>({
        name: "",
        email: "",
        subject: "",
        message: ""
    });

    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState("");
    const [error, setError] = useState("");

    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;

        setFormData(prev => ({
            ...prev,
            [name]: value
        }));

        setError("");
        setSuccess("");
    };

    const handleSubmit = async (
        e: React.FormEvent<HTMLFormElement>
    ) => {
        e.preventDefault();

        setError("");
        setSuccess("");

        if (!formData.email.trim()) {
            setError("Please enter your email address.");
            return;
        }

        if (formData.message.trim().length < 5) {
            setError("Message must contain at least 5 characters.");
            return;
        }

        try {
            setLoading(true);

            const contactApiUrl = import.meta.env.VITE_AUTH_SERVICE.replace(
                "/api/auth",
                "/api/user/contact"
            );

            console.log("Form Data Submitted:", formData);

            const response = await fetch(contactApiUrl, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    template_params: {
                        name: formData.name,
                        email: formData.email,
                        subject: formData.subject,
                        message: formData.message
                    }
                })
            });

            const data = await response.json().catch(() => null);

            if (!response.ok) {
                throw new Error(
                    data?.message ||
                    `Failed to send message. HTTP Status: ${response.status}`
                );
            }

            setSuccess(
                data?.message ||
                "Your message has been sent successfully!"
            );

            setFormData({
                name: "",
                email: "",
                subject: "",
                message: ""
            });

        } catch (err: unknown) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to send your message. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <section className="ftco-section contact-page">
            <div className="cl-container">

                <div className="cl-row cl-justify-content-center">
                    <div className="cl-col-md-6 cl-text-center cl-mb-5">
                        <h2 className="heading-section">
                            Contact Form
                        </h2>
                    </div>
                </div>

                <div className="cl-row cl-justify-content-center">
                    <div className="cl-col-lg-10 cl-col-md-12">

                        <div className="wrapper">
                            <div className="cl-row cl-no-gutters">

                                {/* Contact Form */}
                                <div className="cl-col-md-7 cl-d-flex cl-align-items-stretch">

                                    <div className="contact-wrap cl-w-100 cl-p-md-5 cl-p-4">

                                        <h3 className="cl-mb-4">
                                            Get in touch
                                        </h3>

                                        {error && (
                                            <div className="alert alert-danger" role="alert">
                                                {error}
                                            </div>
                                        )}

                                        {success && (
                                            <div className="alert alert-success" role="alert">
                                                {success}
                                            </div>
                                        )}

                                        <form onSubmit={handleSubmit}>

                                            <div className="cl-row">

                                                <div className="cl-col-md-6">
                                                    <div className="cl-form-group">
                                                        <input
                                                            type="text"
                                                            className="cl-form-control"
                                                            name="name"
                                                            placeholder="Name"
                                                            value={formData.name}
                                                            onChange={handleChange}
                                                        />
                                                    </div>
                                                </div>

                                                <div className="cl-col-md-6">
                                                    <div className="cl-form-group">
                                                        <input
                                                            type="email"
                                                            className="cl-form-control"
                                                            name="email"
                                                            placeholder="Email"
                                                            value={formData.email}
                                                            onChange={handleChange}
                                                            required
                                                        />
                                                    </div>
                                                </div>

                                                <div className="cl-col-md-12">
                                                    <div className="cl-form-group">
                                                        <input
                                                            type="text"
                                                            className="cl-form-control"
                                                            name="subject"
                                                            placeholder="Subject"
                                                            value={formData.subject}
                                                            onChange={handleChange}
                                                        />
                                                    </div>
                                                </div>

                                                <div className="cl-col-md-12">
                                                    <div className="cl-form-group">
                                                        <textarea
                                                            className="cl-form-control"
                                                            name="message"
                                                            rows={7}
                                                            placeholder="Message"
                                                            value={formData.message}
                                                            onChange={handleChange}
                                                            minLength={5}
                                                            required
                                                        />
                                                    </div>
                                                </div>

                                                <div className="cl-col-md-12">
                                                    <div className="cl-form-group">

                                                        <button
                                                            type="submit"
                                                            className="cl-btn cl-btn-primary"
                                                            disabled={loading}
                                                        >
                                                            {loading
                                                                ? "Sending..."
                                                                : "Send Message"}
                                                        </button>

                                                    </div>
                                                </div>

                                            </div>
                                        </form>
                                    </div>
                                </div>

                                {/* Contact Information */}
                                <div className="cl-col-md-5 cl-d-flex cl-align-items-stretch">

                                    <div className="info-wrap cl-bg-primary cl-w-100 cl-p-lg-5 cl-p-4">

                                        <h3 className="cl-mb-4 cl-mt-md-4">
                                            Contact Us
                                        </h3>

                                        <div className="dbox cl-w-100 cl-d-flex cl-align-items-start">
                                            <div className="icon">📍</div>
                                            <div className="text cl-pl-3">
                                                <p>
                                                    <span>Address:</span>
                                                    Marathahalli Bengaluru, Karnataka, India
                                                </p>
                                            </div>
                                        </div>

                                        <div className="dbox cl-w-100 cl-d-flex cl-align-items-center">
                                            <div className="icon">📞</div>
                                            <div className="text cl-pl-3">
                                                <p>
                                                    <span>Phone:</span>
                                                    <a href="tel:+919717678447">
                                                        +91 9717678447
                                                    </a>
                                                </p>
                                            </div>
                                        </div>

                                        <div className="dbox cl-w-100 cl-d-flex cl-align-items-center">
                                            <div className="icon">✉️</div>
                                            <div className="text cl-pl-3">
                                                <p>
                                                    <span>Email:</span>
                                                    <a href="mailto:ankitsrivastava7835@gmail.com">
                                                        ankitsrivastava7835@gmail.com
                                                    </a>
                                                </p>
                                            </div>
                                        </div>

                                        <div className="dbox cl-w-100 cl-d-flex cl-align-items-center">
                                            <div className="icon">🌐</div>
                                            <div className="text cl-pl-3">
                                                <p>
                                                    <span>Website:</span>
                                                    <a href="#">
                                                        Coming Soon
                                                    </a>
                                                </p>
                                            </div>
                                        </div>

                                    </div>
                                </div>

                            </div>
                        </div>

                    </div>
                </div>
            </div>
        </section>
    );
}

export default Contact;
