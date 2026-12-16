"use client";

import Link from "next/link";
import { useContext, useEffect, useState } from "react";

import { RepresentativeFeedback, HouseFloorSchedule, HouseRollAlerts } from "@/components/bills/HouseDashboard";
import { DashboardRole } from "@/lib/dashboard-role";
import { apiGet } from "@/lib/api";
import { type Bill, type BillFeedResponse, billPath } from "@/lib/bills";

export default function DashboardOverview() {
    const role = useContext(DashboardRole);
    const [bills, setBills] = useState<Bill[] | null>(null);
    const [loadError, setLoadError] = useState(false);

    useEffect(() => {
        let active = true;
        apiGet<BillFeedResponse>("/bills?limit=3")
            .then((feed) => { if (active) setBills(feed.items); })
            .catch(() => { if (active) setLoadError(true); });
        return () => { active = false; };
    }, []);

    return (
        <div className="mx-auto max-w-5xl space-y-5">
            <h1>{role === "representative" ? "Representative dashboard" : "Your dashboard"}</h1>
            <div className="grid items-start gap-4 lg:grid-cols-2">
                {role === "representative" && <RepresentativeFeedback />}
                {role === "constituent" && <HouseFloorSchedule />}
                {role === "constituent" && <HouseRollAlerts />}
                <section className={role === "representative" ? "dls-card lg:col-span-2" : "dls-card"} aria-labelledby="recent-bills">
                    <h2 id="recent-bills">Recent bills</h2>
                    {loadError ? <p className="dls-muted mt-2 text-sm" role="status">Unable to load recent bills.</p>
                        : !bills ? <p className="dls-muted mt-2 text-sm" role="status">Loading recent bills…</p>
                        : bills.length === 0 ? <p className="dls-muted mt-2 text-sm">No bills are available right now.</p>
                        : (
                            <ul className="mt-2 divide-y">
                                {bills.map((bill) => (
                                    <li key={bill.external_id} className="py-2 text-sm">
                                        <Link className="dls-link" href={"/dashboard" + billPath(bill.external_id)}>{bill.title}</Link>
                                        <p className="dls-muted">{bill.external_id} · {bill.status || "Status unavailable"}</p>
                                    </li>
                                ))}
                            </ul>
                        )}
                    <Link href="/dashboard/bills" className="dls-link mt-1 inline-flex min-h-11 items-center text-sm">Open bills feed</Link>
                </section>
                {role === "constituent" && <section className="dls-card" aria-labelledby="participate">
                    <h2 id="participate">Share your perspective</h2>
                    <p className="dls-muted mt-2 text-sm">Check for open surveys on current issues and legislation.</p>
                    <Link href="/dashboard/surveys" className="dls-link mt-1 inline-flex min-h-11 items-center text-sm">Open surveys</Link>
                </section>}
            </div>
        </div>
    );
}
