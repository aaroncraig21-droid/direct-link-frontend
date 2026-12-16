"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { apiPost } from "@/lib/api";
import { useHydrated } from "@/lib/use-hydrated";

export default function ResetPasswordPage() {
    const params = useParams<{ token: string }>();
    const token = params.token;
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [complete, setComplete] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const hydrated = useHydrated();

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        if (password !== confirmPassword) {
            setError("The passwords do not match.");
            return;
        }
        setSubmitting(true);
        try {
            await apiPost("/auth/recovery/complete", { token, password });
            setComplete(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to reset your password.");
        } finally {
            setSubmitting(false);
        }
    };

    if (complete) {
        return (
            <section className="dls-card dls-priority dls-form-shell">
                <h1 className="mb-2">Password updated</h1>
                <p className="text-sm dls-muted">
                    Your password has been reset. Sign in with your new password.
                </p>
                <p className="mt-6 text-sm">
                    <Link href="/login" className="dls-link">
                        Go to sign in
                    </Link>
                </p>
            </section>
        );
    }

    return (
        <section className="dls-card dls-priority dls-form-shell">
            <h1 className="mb-2">Choose a new password</h1>
            <p className="mb-6 text-sm dls-muted">
                Your reset link is single-use and expires after four hours.
            </p>
            <form method="post" onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="block text-sm font-medium" htmlFor="password">New password</label>
                    <input disabled={!hydrated}
                        id="password"
                        name="password"
                        type="password"
                        autoComplete="new-password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        className="dls-field mt-1 block w-full rounded-md px-3 py-2"
                        required
                    />
                </div>
                <div>
                    <label className="block text-sm font-medium" htmlFor="confirmPassword">
                        Confirm new password
                    </label>
                    <input disabled={!hydrated}
                        id="confirmPassword"
                        name="confirmPassword"
                        type="password"
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        className="dls-field mt-1 block w-full rounded-md px-3 py-2"
                        required
                    />
                </div>
                <button
                    type="submit"
                    disabled={!hydrated || submitting}
                    className="dls-button w-full"
                >
                    {submitting ? "Updating…" : "Reset password"}
                </button>
            </form>
            {error && (
                <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">
                    {error}
                </p>
            )}
        </section>
    );
}
