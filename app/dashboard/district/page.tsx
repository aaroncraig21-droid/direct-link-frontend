"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

import { apiPost } from "@/lib/api";

interface DistrictResult {
    district: string;
    zip_code: string;
}

export default function DistrictPage() {
    const [address, setAddress] = useState("");
    const [district, setDistrict] = useState<DistrictResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    async function confirm(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!address.trim() || submitting) return;
        setSubmitting(true);
        setError(null);
        setDistrict(null);
        try {
            setDistrict(await apiPost<DistrictResult>("/me/district", { address: address.trim() }));
            setAddress("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to confirm your district.");
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="mx-auto max-w-xl space-y-4">
            <header>
                <h1>Confirm your district</h1>
                <p className="dls-muted mt-2 text-sm">
                    Enter your street address, city, state, and ZIP to find your U.S. House district. Commas and uppercase are optional.
                </p>
            </header>
            <section className="dls-card dls-priority">
                {district ? (
                    <div role="status" className="space-y-2">
                        <h2>District confirmed: {district.district}</h2>
                        <p className="dls-muted text-sm">ZIP code on file: {district.zip_code}</p>
                    </div>
                ) : (
                    <form method="post" onSubmit={(event) => void confirm(event)} className="space-y-3">
                        <label htmlFor="district-address" className="block text-sm font-semibold">Full street address</label>
                        <input
                            id="district-address"
                            name="address"
                            autoComplete="street-address"
                            value={address}
                            onChange={(event) => setAddress(event.target.value)}
                            className="dls-field block w-full rounded-md px-3 py-2"
                            placeholder="123 Main St, city, state ZIP"
                            aria-describedby="district-address-hint"
                            maxLength={240}
                            required
                        />
                        <p id="district-address-hint" className="dls-muted text-sm">
                            We send the address to the U.S. Census Geocoder. Your account saves the district and ZIP.
                        </p>
                        <button type="submit" className="dls-button" disabled={submitting || !address.trim()}>
                            {submitting ? "Finding your district…" : "Confirm district"}
                        </button>
                    </form>
                )}
                {error && <p className="mt-3 text-sm text-red-800" role="alert">{error}</p>}
            </section>
            <Link href="/dashboard" className="dls-link inline-flex min-h-11 items-center text-sm">
                {district ? "Go to dashboard" : "Continue to dashboard"}
            </Link>
        </div>
    );
}
