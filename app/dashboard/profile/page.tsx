"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";

import { apiGet, apiPatch, backendPageUrl } from "@/lib/api";
import { billPath, positionLabels, type Position } from "@/lib/bills";
import { districtOnFile } from "@/lib/district";

interface Profile {
    username: string;
    email: string;
    role: string;
    name?: string | null;
    zip_code?: string | null;
    district?: string | null;
}
interface ProfileUpdateResponse { user: Profile }

function formatRole(role?: string | null) {
    if (role === "constituent" || role === "citizen") return "Constituent";
    if (role === "representative" || role === "rep") return "Representative";
    return role ?? "Unknown";
}

interface SavedBill { external_id: string; title: string; choice: Position }

function CurrentPositions() {
    const [items, setItems] = useState<SavedBill[] | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;
        apiGet<{ items: SavedBill[] }>("/me/positions")
            .then(({ items }) => { if (active) setItems(items); })
            .catch(() => { if (active) setFailed(true); });
        return () => { active = false; };
    }, []);

    return (
        <section className="dls-card" aria-label="Your current positions">
            <h2>Your current positions</h2>
            {failed ? <p className="dls-muted text-sm" role="status">Your positions could not be loaded.</p>
                : !items ? <p className="dls-muted text-sm" role="status">Loading positions…</p>
                : items.length === 0 ? <p className="dls-muted text-sm">You haven’t saved a bill position yet.</p>
                : <ul className="mt-2 divide-y text-sm">
                    {items.map((bill) => (
                        <li key={bill.external_id} className="py-2">
                            <Link href={"/dashboard" + billPath(bill.external_id)} className="dls-link">{bill.title}</Link>
                            <p className="mt-1">{positionLabels[bill.choice] ?? bill.choice}</p>
                        </li>
                    ))}
                </ul>}
        </section>
    );
}

export default function ProfilePage() {
    const [profile, setProfile] = useState<Profile | null>(null);
    const [name, setName] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [status, setStatus] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;
        apiGet<Profile>("/me")
            .then((data) => {
                if (active) {
                    setProfile(data);
                    setName(data.name ?? "");
                }
            })
            .catch((err: unknown) => {
                if (active) setError(err instanceof Error ? err.message : "Unable to load your profile.");
            })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        setStatus(null);
        setSaving(true);
        try {
            const response = await apiPatch<ProfileUpdateResponse>("/me", { name: name.trim() });
            setProfile(response.user);
            setName(response.user.name ?? "");
            setStatus("Your profile was updated.");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to save your profile.");
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <p className="p-2 text-sm dls-muted" role="status">Loading your profile…</p>;
    if (error && !profile) return <p className="rounded-md bg-red-50 p-4 text-sm text-red-800" role="alert">{error}</p>;

    const confirmedDistrict = districtOnFile(profile?.district);

    return (
        <div className="mx-auto max-w-3xl space-y-6">
            <header>
                <h1>Profile and settings</h1>
                {profile?.role === "constituent" && <p className="mt-2 dls-muted">Update the name shown on your account.</p>}
            </header>
            <section className="dls-card">
                <dl className="grid gap-4 sm:grid-cols-2">
                    <div><dt className="text-sm font-medium text-gray-500">Email</dt><dd className="mt-1 text-gray-900">{profile?.email}</dd></div>
                    <div><dt className="text-sm font-medium text-gray-500">Account type</dt><dd className="mt-1 text-gray-900">{formatRole(profile?.role)}</dd></div>
                    <div><dt className="text-sm font-medium dls-muted">ZIP code</dt><dd className="mt-1">{profile?.zip_code || "Not provided"}</dd></div>
                    {confirmedDistrict && <div><dt className="text-sm font-medium dls-muted">District on file</dt><dd className="mt-1">{confirmedDistrict}</dd></div>}
                </dl>
                {profile?.role === "constituent" && (
                    <Link href="/dashboard/district" className="dls-link mt-2 inline-flex min-h-11 items-center text-sm">
                        {confirmedDistrict ? "Update district" : "Confirm your district"}
                    </Link>
                )}
                {profile?.role === "constituent" ? (
                    <form onSubmit={(event) => void handleSubmit(event)} className="mt-6 max-w-sm space-y-3">
                        <div>
                            <label className="block text-sm font-medium text-gray-800" htmlFor="name">Display name</label>
                            <input id="name" name="name" autoComplete="name" value={name} required
                                aria-describedby="display-name-hint"
                                onChange={(event) => setName(event.target.value)} maxLength={120}
                                className="dls-field mt-1 block w-full rounded-md px-3 py-2" />
                            <p id="display-name-hint" className="mt-1 text-sm dls-muted">
                                Use letters, spaces, or name punctuation. No decorative symbols or emoji.
                            </p>
                        </div>
                        <button type="submit" disabled={saving}
                            className="dls-button">
                            {saving ? "Saving…" : "Save name"}
                        </button>
                    </form>
                ) : (
                    <a className="dls-link mt-4 inline-flex min-h-11 items-center text-sm" href={backendPageUrl("/rep-login")}>Manage your profile in the office portal</a>
                )}
                {error && <p role="alert" className="mt-4 text-sm text-red-800">{error}</p>}
                {status && <p role="status" className="mt-4 text-sm text-green-800">{status}</p>}
            </section>
            {profile?.role === "constituent" && <CurrentPositions />}
            {profile?.role === "constituent" && <section className="dls-card" aria-labelledby="profile-notifications">
                <h2 id="profile-notifications">Notifications</h2>
                <Link href="/dashboard/notifications" className="dls-link mt-1 inline-flex min-h-11 items-center text-sm">
                    Manage browser push alerts
                </Link>
            </section>}
        </div>
    );
}
