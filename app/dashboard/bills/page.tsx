"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { BillPositions } from "@/components/bills/BillPositions";
import { apiGet } from "@/lib/api";
import { type Bill, type BillFeedResponse, billPath, formatBillDate } from "@/lib/bills";

export default function BillsPage() {
    const [bills, setBills] = useState<Bill[]>([]);
    const [role, setRole] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [expanded, setExpanded] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        Promise.all([apiGet<BillFeedResponse>("/bills?limit=20"), apiGet<{ role: string }>("/me")])
            .then(([feed, user]) => {
                if (active) {
                    setBills(feed.items);
                    setRole(user.role);
                }
            })
            .catch((err: unknown) => {
                if (active) setError(err instanceof Error ? err.message : "Unable to load bills.");
            })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    return (
        <div className="mx-auto max-w-5xl space-y-4">
            <header>
                <h1>Bills feed</h1>
                <p className="dls-muted mt-2">{role === "representative" ? "Review legislation and constituent feedback." : "Review legislation and share your position."}</p>
            </header>
            {loading && <p className="dls-muted text-sm" role="status">Loading bills…</p>}
            {error && <p className="rounded-md bg-red-50 p-4 text-sm text-red-800" role="alert">{error}</p>}
            {!loading && !error && bills.length === 0 && (
                <p className="dls-card dls-muted text-sm">No bills are available right now.</p>
            )}
            {bills.length > 0 && (
                <ul className="space-y-3">
                    {bills.map((bill) => {
                        const id = bill.external_id;
                        const isExpanded = expanded === id;
                        const introduced = formatBillDate(bill.introduced_at);
                        return (
                            <li key={id} className="dls-card">
                                <p className="dls-eyebrow">{id} · {bill.status || "Status unavailable"}</p>
                                <h2 className="mt-1">{bill.title}</h2>
                                {introduced && <p className="dls-muted mt-1 text-sm">Introduced {introduced}</p>}
                                {bill.summary && <p className="mt-3 whitespace-pre-line text-sm leading-6">{bill.summary}</p>}
                                <div className="mt-2 flex flex-wrap items-center gap-x-4">
                                    <Link href={"/dashboard" + billPath(id)} className="dls-link inline-flex min-h-11 items-center text-sm">
                                        Bill details
                                    </Link>
                                    <button type="button" onClick={() => setExpanded(isExpanded ? null : id)}
                                        aria-expanded={isExpanded} className="dls-link min-h-11 text-left text-sm">
                                        {isExpanded ? "Hide feedback" : role === "representative" ? "View constituent feedback" : "View positions and respond"}
                                    </button>
                                </div>
                                {(role !== "representative" || isExpanded) && (
                                    <BillPositions externalId={id} canRespond={role === "constituent"}
                                        compareDistrict={role === "constituent"} active={isExpanded}
                                        representative={role === "representative"} />
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}
