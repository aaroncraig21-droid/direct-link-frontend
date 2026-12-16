"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { apiPost, backendPageUrl, clearAuthTokens } from "@/lib/api";
import { districtOnFile } from "@/lib/district";
import { useHydrated } from "@/lib/use-hydrated";

export function SignInForm({ role }: { role: "constituent" | "representative" }) {
    const representative = role === "representative";
    const router = useRouter();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const hydrated = useHydrated();

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        setSubmitting(true);

        try {
            const { user } = await apiPost<{ user: { role: string; district?: string | null } }>("/auth/login", {
                email: email.trim(),
                role,
                password,
            });

            clearAuthTokens();
            router.replace(
                user.role === "constituent" && !districtOnFile(user.district)
                    ? "/dashboard/district"
                    : "/dashboard",
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to sign in.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <section className="dls-card dls-priority dls-form-shell">
            <h1 className="mb-2">{representative ? "Representative sign-in" : "Sign in"}</h1>
            <p className="mb-6 text-sm dls-muted">
                {representative ? "Use your office account email to review district feedback on bills."
                    : "Sign in to follow bills and share your position with your representatives."}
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

                <div>
                    <label className="block text-sm font-medium" htmlFor="password">Password</label>
                    <input disabled={!hydrated}
                        id="password"
                        name="password"
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        className="dls-field mt-1 block w-full rounded-md px-3 py-2"
                        required
                    />
                </div>

                <button
                    type="submit"
                    disabled={!hydrated || submitting}
                    className="dls-button w-full"
                >
                    {submitting ? "Signing in…" : "Sign in"}
                </button>
            </form>

            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm dls-muted">
                {representative ? (
                    <>
                        <a href={backendPageUrl("/rep-login")} className="dls-link">Sign in with representative ID</a>
                        <a href={backendPageUrl("/rep-forgot-password")} className="dls-link">Forgot your password?</a>
                        <a href={backendPageUrl("/rep-signup")} className="dls-link">Request access</a>
                    </>
                ) : (
                    <>
                        <Link href="/forgot-password" className="dls-link">Forgot your password?</Link>
                        <Link href="/signup" className="dls-link">Create an account</Link>
                    </>
                )}
            </p>

            {error && (
                <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">
                    {error}
                </p>
            )}
        </section>
    );
}
