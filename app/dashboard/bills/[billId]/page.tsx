"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { BillPositions } from "@/components/bills/BillPositions";
import { apiGet } from "@/lib/api";
import { type Bill, billPath, formatBillDate } from "@/lib/bills";

interface BillDetail {
    bill: Bill;
    role: string;
}

export default function BillDetailPage() {
    return <Suspense fallback={<p role="status">Loading bill…</p>}><SelectedBill /></Suspense>;
}

function SelectedBill() {
    const roll = useSearchParams().get("roll");
    const { billId } = useParams<{ billId: string }>();

    return <BillDetailView key={JSON.stringify([billId, roll])} billId={billId} roll={roll} />;
}

function BillDetailView({ billId, roll }: { billId: string; roll: string | null }) {
    const [detail, setDetail] = useState<BillDetail | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let active = true;
        Promise.all([apiGet<Bill>(billPath(billId)), apiGet<{ role: string }>("/me")])
            .then(([bill, user]) => {
                if (active) setDetail({ bill, role: user.role });
            })
            .catch((err: unknown) => {
                if (active) setError(err instanceof Error ? err.message : "Unable to load bill details.");
            });
        return () => { active = false; };
    }, [billId]);

    const bill = detail?.bill;
    const isConstituent = detail?.role === "constituent";
    const introduced = formatBillDate(bill?.introduced_at);
    const deadline = formatBillDate(bill?.deadline_at);

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <Link href="/dashboard/bills" className="dls-link inline-flex min-h-11 items-center text-sm">
                <span aria-hidden="true">←&nbsp;</span> Back to bills
            </Link>
            {error && <p className="dls-card text-sm text-red-800" role="alert">{error}</p>}
            {!error && !bill && <p className="dls-muted text-sm" role="status">Loading bill…</p>}
            {bill && (
                <>
                    <header>
                        <p className="dls-eyebrow">{bill.external_id} · {bill.status || "Status unavailable"}</p>
                        <h1 className="mt-1">{bill.title}</h1>
                        {bill.chamber && <p className="dls-muted mt-1 text-sm">{bill.chamber}</p>}
                    </header>
                    <section className="dls-card dls-priority">
                        <h2>Bill summary</h2>
                        <p className="mt-2 whitespace-pre-line text-sm leading-6">{bill.summary || "A summary is not available."}</p>
                        {bill.full_text_url && (
                            <a href={bill.full_text_url} className="dls-link inline-flex min-h-11 items-center text-sm">
                                Read the official bill text
                            </a>
                        )}
                        {(introduced || deadline || bill.sponsor) && (
                            <dl className="mt-3 grid gap-2 text-sm">
                                {bill.sponsor && <div><dt className="dls-muted">Sponsor</dt><dd>{bill.sponsor}</dd></div>}
                                {introduced && <div><dt className="dls-muted">Introduced</dt><dd>{introduced}</dd></div>}
                                {deadline && <div><dt className="dls-muted">Deadline</dt><dd>{deadline}</dd></div>}
                            </dl>
                        )}
                    </section>
                    <section className="dls-card">
                        <BillPositions
                            externalId={bill.external_id}
                            canRespond={isConstituent}
                            compareDistrict={isConstituent}
                            roll={isConstituent ? roll : null}
                            representative={detail?.role === "representative"}
                            editOffice={detail?.role === "representative"}
                        />
                    </section>
                </>
            )}
        </div>
    );
}
