"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { SenateOverview, type SenateFeed } from "./SenateDashboard";
import { apiGet } from "@/lib/api";
import { billPath, formatBillDate, officeMinimum } from "@/lib/bills";

interface FloorBill {
    external_id: string | null;
    floor_text_url?: string;
    bill_id: string;
    title: string;
    floor_action?: string;
}

interface FloorWeek {
    week_of: string;
    checked_at: string;
    source_url: string;
    bills: FloorBill[];
}

interface RollAlert {
    roll: string;
    external_id: string;
    title: string;
    official_vote: { representative_name: string; choice: string; recorded_at: string };
}

function useFeed<T>(path: string) {
    const [data, setData] = useState<T | null>(null);
    const [failed, setFailed] = useState("");
    useEffect(() => {
        let active = true;
        apiGet<T>(path)
            .then((payload) => { if (active) setData(payload); })
            .catch((error: unknown) => { if (active) setFailed(error instanceof Error ? error.message : "Unable to load feedback."); });
        return () => { active = false; };
    }, [path]);
    return { data, failed };
}

function FloorBills({ bills, source }: { bills: FloorBill[]; source: string }) {
    return (
        <ul className="divide-y">
            {bills.map((bill) => (
                <li key={bill.external_id ?? bill.bill_id} className="py-2">
                    <p className="dls-muted text-xs">{[bill.floor_action, bill.bill_id].filter(Boolean).join(" ")}</p>
                    {bill.external_id ? (
                        <Link className="dls-link inline-flex min-h-11 items-center text-sm" href={"/dashboard" + billPath(bill.external_id)}>
                            {bill.title}
                        </Link>
                    ) : <a className="dls-link inline-flex min-h-11 items-center text-sm" href={bill.floor_text_url ?? source}>{bill.title}</a>}
                    {bill.external_id && bill.floor_text_url && (
                        <div><a className="dls-link inline-flex min-h-11 items-center text-xs" href={bill.floor_text_url}
                            aria-label={`Read the scheduled text of ${bill.bill_id} (PDF)`}>Scheduled text (PDF)</a></div>
                    )}
                </li>
            ))}
        </ul>
    );
}

export function HouseFloorSchedule() {
    const { data, failed } = useFeed<{ weeks: FloorWeek[] }>("/house/floor-schedule");
    return (
        <section className="dls-card dls-priority" aria-labelledby="house-floor">
            <h2 id="house-floor">Tentative House schedule</h2>
            <p className="dls-muted mt-2 text-sm">The House may consider these bills. The schedule can change.</p>
            {failed ? <p role="status">Unable to load the House schedule.</p>
                : !data ? <p role="status">Loading the schedule…</p>
                : data.weeks.length === 0 ? <p className="mt-3 text-sm">A current floor list is unavailable.</p>
                : data.weeks.map((week) => (
                    <div key={week.week_of} className="mt-4 border-t pt-3">
                        <h3>Week of {formatBillDate(week.week_of)}</h3>
                        <p className="dls-muted text-xs">Last checked {formatBillDate(week.checked_at)}</p>
                        {week.bills.length === 0 && <p className="mt-2 text-sm">No numbered bills are available here for this week.</p>}
                        <FloorBills bills={week.bills.slice(0, 3)} source={week.source_url} />
                        {week.bills.length > 3 && (
                            <details>
                                <summary className="dls-link min-h-11 cursor-pointer content-center text-sm">
                                    {week.bills.length - 3} more bills for this week
                                </summary>
                                <FloorBills bills={week.bills.slice(3)} source={week.source_url} />
                            </details>
                        )}
                        <a className="dls-link inline-flex min-h-11 items-center text-sm" href={week.source_url}>View this week on House.gov</a>
                    </div>
                ))}
            {(!data || data.weeks.length === 0) && (
                <a className="dls-link inline-flex min-h-11 items-center text-sm" href="https://docs.house.gov/floor/">View the House floor list</a>
            )}
        </section>
    );
}

export function HouseRollAlerts() {
    const { data, failed } = useFeed<{ items: RollAlert[] }>("/me/roll-call-alerts");
    return (
        <section className="dls-card" aria-labelledby="roll-call-alerts">
            <h2 id="roll-call-alerts">Your House vote alerts</h2>
            {failed ? <p className="mt-2 text-sm" role="status">Unable to load your vote alerts.</p>
                : !data ? <p className="mt-2 text-sm" role="status">Loading vote alerts…</p>
                : data.items.length === 0 ? <p className="dls-muted mt-2 text-sm">When you respond before a recorded House passage vote, your comparison appears here.</p>
                : (
                    <ul className="mt-2 divide-y">
                        {data.items.map(({ roll, external_id, title, official_vote: vote }) => (
                            <li key={roll} className="py-2 text-sm">
                                <p className="dls-muted text-xs">{formatBillDate(vote.recorded_at)} · Roll {Number(roll.split("-")[1])}</p>
                                <p className="mt-1 font-semibold">{title}</p>
                                <p>{vote.representative_name} · {vote.choice}</p>
                                <Link href={"/dashboard" + billPath(external_id) + "?roll=" + encodeURIComponent(roll) + "#pre-vote"}
                                    className="dls-link inline-flex min-h-11 items-center" aria-label={`Compare your position on ${title}, roll ${roll}`}>
                                    Compare your position
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
        </section>
    );
}

interface DistrictBill {
    external_id: string;
    title: string;
    totals: { total_responses: number; support: number; oppose: number; neutral: number };
}

export function RepresentativeFeedback() {
    const { data, failed } = useFeed<SenateFeed | { district: string | null; items: DistrictBill[]; minimum?: number; withheld?: "pilot" }>("/representative/feedback");
    if (failed || !data) return (
        <section className="dls-card lg:col-span-2">
            <h2>Constituent feedback</h2>
            <p role="status" className="mt-2 text-sm">{failed || "Loading feedback…"}</p>
        </section>
    );
    if ("chamber" in data) return <SenateOverview data={data} />;
    const minimum = officeMinimum(data.minimum);
    const bills = data.withheld ? [] : data.items.filter(item => item.totals?.total_responses >= minimum);
    return <>
        <section className="dls-card dls-priority" aria-labelledby="district-feedback">
            <h2 id="district-feedback">District feedback</h2>
            {data.withheld === "pilot" ? <p className="dls-muted mt-2 text-sm">Response totals and rankings are private during the closed pilot.</p>
                : !data.district ? <p className="dls-muted mt-2 text-sm">District feedback is available for accounts with a U.S. House district on file.</p>
                : (
                    <>
                        <p className="dls-muted mt-2 text-sm">{data.district} · Bills with the most participating constituents</p>
                        <p className="dls-muted mt-1 text-sm">Each bill needs at least {minimum} district participants to appear.</p>
                        {bills.length === 0 ? <p className="mt-3 text-sm">No bills meet the minimum yet.</p> : (
                            <ul className="mt-2 divide-y">
                                {bills.map(({ external_id, title, totals }) => (
                                    <li key={external_id} className="py-2 text-sm">
                                        <Link className="dls-link inline-flex min-h-11 items-center" href={"/dashboard" + billPath(external_id)}>{title}</Link>
                                        <p>{totals.total_responses} participants</p>
                                        <p className="dls-muted">Support {totals.support} · Oppose {totals.oppose} · Undecided {totals.neutral}</p>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </>
                )}
        </section>
        <HouseFloorSchedule />
    </>;
}
