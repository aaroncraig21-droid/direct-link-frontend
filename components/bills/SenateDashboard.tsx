"use client";

import Link from "next/link";
import { useState } from "react";

import { OfficeEditorPanel, OfficeStatement, type OfficePublication } from "./OfficeUpdate";
import { billPath, officeMinimum } from "@/lib/bills";

interface Totals {
    support: number;
    oppose: number;
    neutral: number;
    total_responses: number;
}

interface SenateOffice {
    chamber: "senate";
    withheld?: "pilot";
    state: string;
    member_id: string;
    member_name: string;
    minimum: number;
}

export interface SenateFeed extends SenateOffice {
    items: Array<{ external_id: string; title: string; totals: Totals }>;
}

interface Snapshot {
    totals: Totals | null;
    districts: Array<{ district: string; totals: Totals }> | null;
}

interface SenatorVote {
    name: string;
    member_id?: string;
    choice: string;
    office_update?: OfficePublication;
    score: null | {
        matched: number | null;
        decided: number;
        alignment_percent: number | null;
        district_result: "tie" | "aligned" | "differed" | "no_decided" | "no_binary_vote";
    };
}

export interface SenateDetail extends SenateOffice {
    active: boolean;
    current: Snapshot;
    updates: OfficePublication[];
    passage: null | (Snapshot & {
        source: string;
        cutoff_at: string;
        congress: number;
        session: number;
        number: number;
        senators: SenatorVote[];
    });
}

const time = new Intl.DateTimeFormat("en-US", {
    year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    timeZone: "America/New_York", timeZoneName: "short",
});

const categories = [
    { field: "support", label: "Support", fill: "#196962", dot: "bg-[#196962]" },
    { field: "oppose", label: "Oppose", fill: "#a34b25", dot: "bg-[#a34b25]" },
    { field: "neutral", label: "Undecided", fill: "#81879a", dot: "bg-[#81879a]" },
] as const;

function ResponseBar({ totals }: { totals: Totals }) {
    const start = { support: 0, oppose: totals.support, neutral: totals.support + totals.oppose };
    return (
        <div className="min-w-0 space-y-2 tabular-nums">
            <svg viewBox={"0 0 " + totals.total_responses + " 1"} preserveAspectRatio="none"
                aria-hidden="true" className="h-2.5 w-full rounded-sm">
                {categories.map(({ field, fill }) => (
                    <rect key={field} x={start[field]} y="0" width={totals[field]} height="1" fill={fill} />
                ))}
            </svg>
            <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {categories.map(({ field, label, dot }) => (
                    <div key={field} className="inline-flex items-center gap-1.5">
                        <dt className="flex items-center gap-1.5">
                            <span className={"size-2 rounded-sm " + dot} aria-hidden="true" />{label}
                        </dt>
                        <dd className="font-semibold">{totals[field].toLocaleString("en-US")}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

export function SenateOverview({ data }: { data: SenateFeed }) {
    if (data.withheld === "pilot") return (
        <section className="dls-card dls-priority min-w-0 lg:col-span-2">
            <p className="dls-eyebrow">U.S. Senate · {data.state} · Office of {data.member_name}</p>
            <h2 className="mt-1">Statewide feedback</h2>
            <p className="dls-muted mt-2 text-sm">Response totals and rankings are private during the closed pilot. Open a bill to see its recorded votes.</p>
        </section>
    );
    const minimum = officeMinimum(data.minimum);
    const bills = data.items.filter(item => item.totals.total_responses >= minimum);
    return (
        <section className="dls-card dls-priority min-w-0 lg:col-span-2" aria-labelledby="senate-feedback">
            <p className="dls-eyebrow">U.S. Senate · {data.state} · Office of {data.member_name}</p>
            <h2 id="senate-feedback" className="mt-1">Statewide feedback</h2>
            <p className="dls-muted mt-1 text-sm">
                Up to five bills with the most current D.L.S. responses. Each bill needs at least {minimum} participants to appear.
            </p>
            {bills.length === 0 ? <p className="mt-4">No bills meet the minimum yet.</p> : (
                <ol className="mt-3 divide-y">
                    {bills.map(({ external_id, title, totals }) => (
                        <li key={external_id} className="grid items-center gap-3 py-4 md:grid-cols-2 md:gap-8">
                            <div className="min-w-0">
                                <p className="dls-muted text-xs font-semibold">{external_id} · {totals.total_responses.toLocaleString("en-US")} participants</p>
                                <Link className="dls-link inline-flex min-h-11 items-center [overflow-wrap:anywhere]" href={"/dashboard" + billPath(external_id)}>
                                    {title}
                                </Link>
                            </div>
                            <ResponseBar totals={totals} />
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
}

export function StateSnapshot({ view, minimum, historical }: {
    view: Snapshot; minimum: number; historical: boolean;
}) {
    const { totals, districts } = view;
    if (!totals || totals.total_responses < minimum) return (
        <p className="dls-muted rounded-md bg-stone-100 p-4 text-sm">
            Statewide totals {historical ? "before the vote" : "for current responses"} require at least {minimum} participants.
        </p>
    );
    const showDistricts = districts && districts.length > 0
        && districts.every(d => d.totals.total_responses >= minimum)
        && districts.reduce((sum, d) => sum + d.totals.total_responses, 0) === totals.total_responses;
    return (
        <div className="space-y-4">
            <div className="space-y-3 rounded-lg border border-stone-200 bg-white p-4">
                <p className="flex flex-wrap items-baseline gap-x-2">
                    <strong className="text-3xl tabular-nums">{totals.total_responses.toLocaleString("en-US")}</strong>
                    <span className="font-semibold">statewide participants {historical ? "before the vote" : "now"}</span>
                </p>
                <ResponseBar totals={totals} />
            </div>
            <div>
                <h3>By U.S. House district</h3>
                {showDistricts ? (
                    <ul className="mt-1 divide-y">
                        {districts.map(({ district, totals: row }) => (
                            <li key={district} className="grid gap-2 py-3 sm:grid-cols-[8rem_1fr] sm:items-center">
                                <div className="flex gap-x-3 sm:block">
                                    <span className="font-semibold">{district}</span>
                                    <p className="dls-muted text-sm">{row.total_responses.toLocaleString("en-US")} participants</p>
                                </div>
                                <ResponseBar totals={row} />
                            </li>
                        ))}
                    </ul>
                ) : <p className="dls-muted mt-1 text-sm">
                    District counts stay hidden unless every participating district has at least {minimum} responses.
                </p>}
            </div>
        </div>
    );
}

function RecordedVote({ vote, own, eligible, withheld }: { vote: SenatorVote; own: boolean; eligible: boolean; withheld: boolean }) {
    const score = eligible ? vote.score : null;
    return (
        <article className="min-w-0 space-y-2 rounded-lg border border-stone-200 p-3 text-sm">
            {own && <p className="dls-eyebrow">Your office</p>}
            <h4 className="text-base font-semibold">{vote.name} · {vote.choice}</h4>
            {withheld ? null : score && score.alignment_percent !== null ? (
                <>
                    <p><strong className="text-2xl tabular-nums">{score.alignment_percent}%</strong> aligned</p>
                    <p>{score.matched} of {score.decided} decided responses matched this vote.</p>
                    {score.district_result === "tie" && <p>Support and Oppose were tied.</p>}
                </>
            ) : <p className="dls-muted">{!score ? "Too few participants to display alignment."
                : score.district_result === "no_binary_vote" ? "No Yes or No vote to compare."
                : "No decided responses to compare."}</p>}
            <OfficeStatement update={vote.office_update} chamber="Senate" voted />
        </article>
    );
}

export function SenateBillPanel({ data, externalId, editOffice, published, onPublish, onReload }: {
    data: SenateDetail;
    externalId: string;
    editOffice: boolean;
    published: OfficePublication | null;
    onPublish: (update: OfficePublication) => void;
    onReload: () => void;
}) {
    const { passage, member_id } = data;
    const minimum = officeMinimum(data.minimum);
    const [atVote, setAtVote] = useState(Boolean(passage));
    if (!data.active) return <p>Senate office feedback is limited to bills in the current Congress.</p>;
    const updates = published && published.member_id === member_id
        ? [published, ...data.updates.filter(item => item.member_id !== member_id)] : data.updates;
    const before = Boolean(atVote && passage);
    const withheld = data.withheld === "pilot";
    return (
        <section aria-label="Senate office feedback" className="space-y-5">
            <div>
                <p className="dls-eyebrow">U.S. Senate · {data.state} · Office of {data.member_name}</p>
                <h2 className="mt-1">Statewide feedback</h2>
                <p className="dls-muted mt-1 text-sm">
                    {withheld
                        ? "The closed pilot keeps response counts, district results and alignment scores private."
                        : "Each D.L.S. participant counts once. Results represent people who submitted a position."}
                </p>
            </div>
            {!withheld && passage && (
                <div role="group" aria-label="Response period" className="flex flex-wrap gap-2">
                    <button type="button" className="dls-button dls-button-outline" aria-pressed={before}
                        onClick={() => setAtVote(true)}>Before the Senate vote</button>
                    <button type="button" className="dls-button dls-button-outline" aria-pressed={!before}
                        onClick={() => setAtVote(false)}>Current responses</button>
                </div>
            )}
            {!withheld && <div aria-live="polite">
                <StateSnapshot view={atVote && passage ? passage : data.current} minimum={minimum} historical={before} />
            </div>}
            {passage ? (
                <section className="space-y-3 border-t pt-4" aria-label="Senate passage and alignment">
                    <div>
                        <h3>Senate passage vote</h3>
                        <p className="mt-1 text-sm">
                            <time dateTime={passage.cutoff_at}>{time.format(new Date(passage.cutoff_at))}</time>
                            {" · "}Congress {passage.congress} · Session {passage.session}
                        </p>
                        <a href={passage.source} className="dls-link inline-flex min-h-11 items-center text-sm">
                            View official Senate roll call #{passage.number}
                        </a>
                        {!withheld && <p className="dls-muted text-sm">
                            Alignment uses the last response before the vote, even when current responses are selected. Undecided responses count toward participation only.
                        </p>}
                    </div>
                    {passage.senators.length === 0 && <p>No senators from this state appear on the roll.</p>}
                    <div className="grid gap-3 lg:grid-cols-2">
                        {passage.senators.map(vote => (
                            <RecordedVote key={vote.member_id ?? vote.name} vote={vote} own={vote.member_id === member_id} withheld={withheld}
                                eligible={Boolean(passage.totals && passage.totals.total_responses >= minimum)} />
                        ))}
                    </div>
                </section>
            ) : <>
                <p className="dls-muted border-t pt-4 text-sm">No verified Senate passage vote is available for this bill.</p>
                {updates.map(item => <OfficeStatement key={item.member_id} update={item} chamber="Senate" voted={false} />)}
                {editOffice && <OfficeEditorPanel chamber="Senate" externalId={externalId} onPublish={onPublish} onReload={onReload} />}
            </>}
        </section>
    );
}
