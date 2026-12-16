"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

import { apiPost } from "@/lib/api";
import { useHydrated } from "@/lib/use-hydrated";

export default function SignupPage() {
    const [username, setUsername] = useState("");
    const [email, setEmail] = useState("");
    const [zipCode, setZipCode] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [created, setCreated] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const hydrated = useHydrated();

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        if (!/^\d{5}$/.test(zipCode)) {
            setError("Enter a 5-digit ZIP code.");
            return;
        }
        if (password !== confirmPassword) {
            setError("The passwords do not match.");
            return;
        }
        setSubmitting(true);
        try {
            await apiPost<{ status: string }>("/auth/register", {
                username: username.trim(),
                email: email.trim(),
                password,
                zip_code: zipCode,
            });
            setCreated(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to create your account.");
        } finally {
            setSubmitting(false);
        }
    };

    if (created) {
        return (
            <section className="dls-card dls-priority dls-form-shell">
                <h1 className="mb-2">Check your email</h1>
                <p className="text-sm dls-muted">
                    Your account was created. Open the verification link sent to {email.trim()} before signing in.
                </p>
                <p className="mt-6 text-sm dls-muted">
                    <Link href="/login" className="dls-link">Go to sign in</Link>
                </p>
            </section>
        );
    }

    return (
        <section className="dls-card dls-priority dls-form-shell">
            <h1 className="mb-2">Create your account</h1>
            <p className="mb-6 text-sm dls-muted">
                After verifying your email, sign in to confirm your congressional district.
            </p>
            <form method="post" onSubmit={handleSubmit} className="space-y-4">
                <div>
                    <label className="block text-sm font-medium" htmlFor="username">Username</label>
                    <input disabled={!hydrated} id="username" name="username" autoComplete="username" value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        className="dls-field mt-1 block w-full rounded-md px-3 py-2" required minLength={3} maxLength={30} />
                </div>
                <div>
                    <label className="block text-sm font-medium" htmlFor="email">Email</label>
                    <input disabled={!hydrated} id="email" name="email" type="email" autoComplete="email" value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        className="dls-field mt-1 block w-full rounded-md px-3 py-2" required />
                </div>
                <div>
                    <label className="block text-sm font-medium" htmlFor="zipCode">ZIP code</label>
                    <input disabled={!hydrated} id="zipCode" name="zipCode" type="text" inputMode="numeric" autoComplete="postal-code"
                        pattern="\d{5}" maxLength={5} value={zipCode}
                        onChange={(event) => setZipCode(event.target.value.replace(/\D/g, "").slice(0, 5))}
                        className="dls-field mt-1 block w-full rounded-md px-3 py-2" required />
                </div>
                <div>
                    <label className="block text-sm font-medium" htmlFor="password">Password</label>
                    <input disabled={!hydrated} id="password" name="password" type="password" autoComplete="new-password" value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        className="dls-field mt-1 block w-full rounded-md px-3 py-2" required />
                </div>
                <div>
                    <label className="block text-sm font-medium" htmlFor="confirmPassword">Confirm password</label>
                    <input disabled={!hydrated} id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        className="dls-field mt-1 block w-full rounded-md px-3 py-2" required />
                </div>
                <button type="submit" disabled={!hydrated || submitting}
                    className="dls-button w-full">
                    {submitting ? "Creating account…" : "Create account"}
                </button>
            </form>
            {error && <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            <p className="mt-6 text-sm dls-muted">
                Already registered? <Link href="/login" className="dls-link">Sign in</Link>
            </p>
        </section>
    );
}
