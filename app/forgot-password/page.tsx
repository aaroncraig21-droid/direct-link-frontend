"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

import { apiPost } from "@/lib/api";
import { useHydrated } from "@/lib/use-hydrated";

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [submitted, setSubmitted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const hydrated = useHydrated();

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        setSubmitting(true);
        try {
            await apiPost("/auth/recovery/request", {
                email: email.trim(),
                role: "constituent",
            });
            setSubmitted(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to request a reset link.");
        } finally {
            setSubmitting(false);
        }
    };

    if (submitted) {
        return (
            <section className="dls-card dls-priority dls-form-shell">
                <h1 className="mb-2">Check your email</h1>
                <p className="text-sm dls-muted">
                    If an account matches that email, password reset instructions will be sent.
                </p>
                <p className="mt-6 text-sm">
                    <Link href="/login" className="dls-link">
                        Return to sign in
                    </Link>
                </p>
            </section>
        );
    }

    return (
        <section className="dls-card dls-priority dls-form-shell">
            <h1 className="mb-2">Reset your password</h1>
            <p className="mb-6 text-sm dls-muted">
                Enter the email address on your account. We’ll send a reset link if it matches.
            </p>
            <form method="post" onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="block text-sm font-medium" htmlFor="email">Email</label>
                    <input disabled={!hydrated}
                        id="email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        className="dls-field mt-1 block w-full rounded-md px-3 py-2"
                        required
                    />
                </div>
                <button
                    type="submit"
                    disabled={!hydrated || submitting}
                    className="dls-button w-full"
                >
                    {submitting ? "Sending…" : "Send reset link"}
                </button>
            </form>
            {error && (
                <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">
                    {error}
                </p>
            )}
            <p className="mt-6 text-sm dls-muted">
                <Link href="/login" className="dls-link">
                    Return to sign in
                </Link>
            </p>
        </section>
    );
}
