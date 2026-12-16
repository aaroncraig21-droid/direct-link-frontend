"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { OfficeEditorPanel, OfficeStatement, type OfficePublication } from "./OfficeUpdate";
import { SenateBillPanel, type SenateDetail } from "./SenateDashboard";
import { apiGet, apiPost } from "@/lib/api";
import { billPath, formatBillDate, officeMinimum, positionLabels as labels, type Position } from "@/lib/bills";

interface Sentiment {
    total_responses: number;
    support: number;
    oppose: number;
    neutral: number;
}

interface DistrictComparison {
    district: string | null;
    withheld?: "pilot";
    minimum?: number;
    archived?: boolean;
    upcoming?: boolean;
    district_confirmation_required?: boolean;
    totals: Sentiment | null;
    official_vote: {
        representative_name: string;
        choice: string;
        recorded_at: string;
        cutoff_at?: string;
        source: string;
    } | null;
    stated_intent: string | null;
    office_update?: OfficePublication;
    senate?: {
        state: string;
        updates?: OfficePublication[];
        passage: null | {
            source: string;
            cutoff_at: string;
            senators: Array<{
                name: string;
                member_id?: string;
                office_update?: OfficePublication;
                choice: string;
                pre_vote: Sentiment & {
                    personal_choice: Position | null;
                    personal_match: boolean | null;
                    alignment_percent: number | null;
                    decided: number;
                    matched: number | null;
                };
            }>;
        };
    };
    pre_vote?: null | Sentiment & {
        personal_choice?: Position | null;
        personal_match?: boolean | null;
        district_result: "aligned" | "differed" | "tie" | "no_decided" | "no_binary_vote";
        alignment_percent: number | null;
        decided: number;
        matched: number | null;
    };

}

const rollTime = new Intl.DateTimeFormat("en-US", {
    year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    timeZone: "America/New_York", timeZoneName: "short",
});

const districtResult = {
    aligned: "The representative voted with the majority of decided participants.",
    differed: "The representative voted against the majority of decided participants.",
    tie: "Support and Oppose were tied.",
    no_decided: "No participants chose Support or Oppose before the vote.",
    no_binary_vote: "This roll call has no Yes or No vote for the representative.",
};
const choices = Object.keys(labels) as Position[];

export function BillPositions({
    externalId,
    canRespond,
    active = true,
    compareDistrict = false,
    roll = null,
    representative = false,
    editOffice = false,
}: {
    externalId: string;
    canRespond: boolean;
    active?: boolean;
    compareDistrict?: boolean;
    roll?: string | null;
    representative?: boolean;
    editOffice?: boolean;
}) {
    const path = billPath(externalId);
    const districtView = compareDistrict || representative;
    let summaryPath = path + "/positions";
    if (representative) summaryPath = "/representative/feedback/" + encodeURIComponent(externalId);
    else if (compareDistrict) summaryPath = path + "/district-comparison" + (roll !== null ? "?roll=" + encodeURIComponent(roll) : "");
    const [summary, setSummary] = useState<Sentiment | DistrictComparison | SenateDetail | null>(null);
    const [published, setPublished] = useState<OfficePublication | null>(null);
    const [summaryVersion, setSummaryVersion] = useState(0);
    const comparison = summary && "totals" in summary ? summary : null;
    const minimum = officeMinimum(comparison?.minimum);
    const current = summary && "chamber" in summary ? null : summary && "totals" in summary ? summary.totals : summary;
    const sentiment = !representative || (comparison?.district && current && current.total_responses >= minimum)
        ? current : null;
    const officialVote = comparison?.official_vote;
    const historical = comparison?.pre_vote && (!representative || comparison.pre_vote.total_responses >= minimum)
        ? comparison.pre_vote : null;
    const historicalRegion = useRef<HTMLElement>(null);
    const hasHistory = Boolean(historical);
    useEffect(() => {
        if (roll && hasHistory) historicalRegion.current?.focus();
    }, [roll, hasHistory]);
    const intent = comparison?.stated_intent;
    const intentChoice = choices.find((choice) => choice === intent);
    const isArchive = Boolean(comparison?.archived);
    const needsDistrict = Boolean(comparison?.district_confirmation_required);
    const responseHeading = isArchive ? "Archived comparison" : districtView ? "District responses" : "Constituent responses";
    const [loadError, setLoadError] = useState("");
    const [draft, setDraft] = useState<Position | null>(null);
    const [saved, setSaved] = useState<Position | null>();
    const [positionError, setPositionError] = useState(false);
    const [positionRequest, setPositionRequest] = useState(0);
    const selected = draft ?? saved;
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        if (!active) return;
        let current = true;
        apiGet<Sentiment | DistrictComparison | SenateDetail>(summaryPath)
            .then((totals) => {
                if (current) {
                    setSummary(totals);
                    setLoadError("");
                }
            })
            .catch((error: unknown) => { if (current) setLoadError(error instanceof Error ? error.message : "Feedback is unavailable."); });
        return () => { current = false; };
    }, [active, summaryPath, summaryVersion]);

    useEffect(() => {
        if (!active || !canRespond || saved !== undefined) return;
        let current = true;
        apiGet<{ choice: Position | null }>(path + "/my-position")
            .then(({ choice }) => { if (current) setSaved(choice); })
            .catch(() => { if (current) setPositionError(true); });
        return () => { current = false; };
    }, [active, canRespond, path, positionRequest, saved]);

    const save = async () => {
        if (!selected || saved === undefined) return;
        setSaving(true);
        setSaveError(null);
        try {
            await apiPost(path + "/votes", { choice: selected });
            setSaved(selected);
            setDraft(null);
            try {
                setSummary(await apiGet<Sentiment | DistrictComparison | SenateDetail>(summaryPath));
                setLoadError("");
            } catch {
                setLoadError("Feedback is unavailable.");
            }
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : "Unable to save your position.");
        } finally {
            setSaving(false);
        }
    };

    const reload = () => {
        setPublished(null);
        setSummary(null);
        setLoadError("");
        setSummaryVersion(version => version + 1);
    };

    if (!active && (representative || comparison?.upcoming)) return null;
    if (comparison?.upcoming) return (
        <p className="dls-muted border-t pt-4 text-sm">This bill belongs to a future Congress. Positions open once that Congress begins.</p>
    );
    if (representative && loadError) return (
        <section className="border-t pt-4 text-sm">
            <p role="alert">{loadError}</p>
            <button type="button" onClick={reload} className="dls-link min-h-11">Retry feedback</button>
        </section>
    );
    if (representative && !summary) return <p role="status" className="dls-muted text-sm">Loading office feedback…</p>;
    if (summary && "chamber" in summary) return representative ? (
        <SenateBillPanel data={summary} externalId={externalId} editOffice={editOffice}
            published={published} onPublish={setPublished} onReload={reload} />
    ) : null;

    return (
        <div hidden={!active} className="space-y-4 border-t pt-4">
            <div className={districtView && comparison?.district && !loadError ? "grid gap-3 sm:grid-cols-2" : undefined}>
                <section aria-label={responseHeading} className="dls-responses rounded-md p-3">
                    <h3>{responseHeading}</h3>
                    {loadError ? (
                        <p className="dls-muted mt-1 text-sm" role="status">
                            {districtView ? "District comparison is unavailable." : "Response totals are unavailable."}
                        </p>
                    ) : comparison?.withheld === "pilot" ? (
                        <p className="dls-muted mt-1 text-sm">The closed pilot keeps district results and alignment scores private.</p>
                    ) : isArchive ? (
                        <p className="dls-muted mt-1 text-sm">{comparison?.district
                            ? `This comparison uses ${comparison.district}, your district at the time of the roll call.`
                            : "No eligible House comparison is available for this bill."}</p>
                    ) : sentiment ? (
                        <>
                            {comparison?.district && <p className="dls-muted mt-1 text-sm">{comparison.district} · Current D.L.S. responses</p>}
                            <dl className="mt-2 grid gap-x-3 gap-y-1 text-sm">
                                <div className="flex justify-between gap-2 font-semibold"><dt>{districtView ? "Total participants" : "Total responses"}</dt><dd>{sentiment.total_responses}</dd></div>
                                <div className="flex justify-between gap-2"><dt>Support</dt><dd>{sentiment.support}</dd></div>
                                <div className="flex justify-between gap-2"><dt>Oppose</dt><dd>{sentiment.oppose}</dd></div>
                                <div className="flex justify-between gap-2"><dt>Undecided</dt><dd>{sentiment.neutral}</dd></div>
                            </dl>
                        </>
                    ) : representative && comparison?.district ? (
                        <p className="dls-muted mt-2 text-sm">{comparison.district} · Current results require at least {minimum} district participants.</p>
                    ) : comparison && representative ? (
                        <p className="mt-2 text-sm">A U.S. House district is required on the representative account to display feedback.</p>
                    ) : comparison ? (
                        <Link href="/dashboard/district" className="dls-link inline-flex min-h-11 items-center text-sm">
                            {needsDistrict ? "Confirm your district on the current map" : "Confirm your district to see the comparison"}
                        </Link>
                    ) : <p className="dls-muted mt-1 text-sm" role="status">Loading response totals…</p>}
                </section>
                {comparison?.district && !loadError && (
                    <section aria-label="House passage vote" className="dls-responses rounded-md p-3">
                        <h3>House passage vote</h3>
                        {officialVote ? (
                            <>
                                <p className="mt-1 text-sm font-semibold">{officialVote.representative_name} · {officialVote.choice}</p>
                                <p className="dls-muted mt-1 text-sm">{officialVote.cutoff_at ? rollTime.format(new Date(officialVote.cutoff_at)) : formatBillDate(officialVote.recorded_at)}</p>
                                <a href={officialVote.source} className="dls-link inline-flex min-h-11 items-center text-sm">View House Clerk roll call</a>
                            </>
                        ) : <p className="dls-muted mt-1 text-sm">House passage vote unavailable in D.L.S.</p>}
                        {!isArchive && !officialVote && !published && !comparison.office_update && intent && <p className="mt-2 text-sm"><strong>Previously listed intent</strong> · {intentChoice ? labels[intentChoice] : intent}</p>}
                    </section>
                )}
            </div>
            {comparison?.district && !loadError && (
                <OfficeStatement update={(!officialVote && published) || comparison.office_update} voted={Boolean(officialVote)} />
            )}
            {representative && editOffice && (
                <OfficeEditorPanel externalId={externalId} onPublish={setPublished} onReload={reload} />
            )}
            {officialVote && !comparison?.withheld && !loadError && (
                <section id="pre-vote" tabIndex={-1} ref={historicalRegion} aria-label="Before the House vote" className="space-y-2 border-t pt-4 text-sm">
                    <h3>Before the House vote</h3>
                    {historical ? (
                        <>
                            {!representative && <p><strong>Your position</strong> · {historical.personal_choice ? labels[historical.personal_choice] : "No timestamped response for this district"}</p>}
                            {!representative && typeof historical.personal_match === "boolean" && (
                                <p>{historical.personal_match ? "Your position matched the representative’s vote." : "Your position differed from the representative’s vote."}</p>
                            )}
                            {!representative && historical.personal_choice === "UNDECIDED" && (
                                <p className="dls-muted">Undecided positions have no personal alignment score.</p>
                            )}
                            <p><strong>{comparison.district} · {historical.total_responses} {historical.total_responses === 1 ? "participant" : "participants"}</strong></p>
                            <p>Support {historical.support} · Oppose {historical.oppose} · Undecided {historical.neutral}</p>
                            <p>{districtResult[historical.district_result]}</p>
                            {historical.alignment_percent !== null && (
                                <p><strong>{historical.alignment_percent}% aligned</strong> · {historical.matched} of {historical.decided} participants who chose Support or Oppose.</p>
                            )}
                            <p className="dls-muted">Counts use the last timestamped position before the Clerk’s recorded minute.</p>
                        </>
                    ) : representative && officialVote.cutoff_at ? (
                        <p className="dls-muted">Alignment requires at least {minimum} district participants before the vote.</p>
                    ) : <p className="dls-muted">Pre-vote alignment is unavailable without a verified roll-call time.</p>}
                </section>
            )}
            {(comparison?.district || comparison?.senate?.passage) && !representative && !roll && !loadError && (
                <section aria-label="Senate passage vote" className="space-y-3 border-t pt-4 text-sm">
                    <h3>Senate passage vote</h3>
                    {comparison.senate?.passage ? (
                        <>
                            <p className="dls-muted">{comparison.senate.state} · {rollTime.format(new Date(comparison.senate.passage.cutoff_at))}</p>
                            <a href={comparison.senate.passage.source} className="dls-link inline-flex min-h-11 items-center">View official Senate roll call</a>
                            {comparison.senate.passage.senators.length === 0 && <p>No Senate vote records for this state.</p>}
                            <div className="grid gap-3 sm:grid-cols-2">
                                {comparison.senate.passage.senators.map(({name, member_id, choice, pre_vote, office_update}) => (
                                    <article key={member_id ?? name} className="dls-responses space-y-1 rounded-md p-3">
                                        <h4 className="font-semibold">{name} · {choice}</h4>
                                        <p>Your pre-vote position · {pre_vote.personal_choice ? labels[pre_vote.personal_choice] : "No eligible response"}</p>
                                        {typeof pre_vote.personal_match === "boolean" && (
                                            <p>{pre_vote.personal_match ? "Your position matched this senator’s vote." : "Your position differed from this senator’s vote."}</p>
                                        )}
                                        <p><strong>{pre_vote.total_responses} statewide D.L.S. participants</strong></p>
                                        <p>Support {pre_vote.support} · Oppose {pre_vote.oppose} · Undecided {pre_vote.neutral}</p>
                                        {pre_vote.alignment_percent !== null ? (
                                            <p>{pre_vote.alignment_percent}% aligned · {pre_vote.matched} of {pre_vote.decided} participants who chose Support or Oppose.</p>
                                        ) : <p>No alignment score for this vote.</p>}
                                        <OfficeStatement update={office_update} voted chamber="Senate" />
                                    </article>
                                ))}
                            </div>
                            <p className="dls-muted">Counts use the last timestamped response before the Senate’s recorded minute. Only D.L.S. participants are represented.</p>
                        </>
                    ) : <>
                        <p className="dls-muted">No verified Senate passage vote is available in D.L.S.</p>
                        {comparison.senate?.updates?.map(update => (
                            <OfficeStatement key={update.member_id} update={update} chamber="Senate" voted={false} />
                        ))}
                    </>}
                </section>
            )}
            {isArchive ? (
                <p className="dls-muted text-sm">This bill is archived and is no longer accepting positions.</p>
            ) : needsDistrict ? (
                <p className="dls-muted text-sm">Confirm your district before saving a position. You can still read the bill.</p>
            ) : canRespond ? (
                <div className="space-y-3">
                    {saved === undefined && (
                        positionError ? (
                            <div className="flex flex-wrap items-center gap-x-3">
                                <p className="text-sm text-red-800" role="alert">Unable to load your saved position.</p>
                                <button
                                    type="button"
                                    className="dls-link min-h-11 text-sm"
                                    onClick={() => {
                                        setPositionError(false);
                                        setPositionRequest((count) => count + 1);
                                    }}
                                >
                                    Try again
                                </button>
                            </div>
                        ) : <p className="text-sm dls-muted" role="status">Checking your saved position…</p>
                    )}
                    <fieldset disabled={saved === undefined || saving}>
                        <legend className="text-sm font-semibold">What is your position?</legend>
                        <div className="mt-2 flex flex-wrap gap-2">
                            {choices.map((choice) => (
                                <button
                                    key={choice}
                                    type="button"
                                    className="dls-button dls-button-outline"
                                    aria-pressed={selected === choice}
                                    onClick={() => setDraft(choice)}
                                >
                                    {labels[choice]}
                                </button>
                            ))}
                        </div>
                    </fieldset>
                    <button
                        type="button"
                        className="dls-button"
                        disabled={saved === undefined || !selected || saving || (!summary && !loadError)}
                        onClick={() => void save()}
                    >
                        {saving ? "Saving…" : saved ? "Update my position" : "Save my position"}
                    </button>
                    {saveError && <p className="text-sm text-red-800" role="alert">{saveError}</p>}
                    {saved && <p className="text-sm dls-muted" role="status">Your saved position: {labels[saved]}.</p>}
                </div>
            ) : !representative && <p className="text-sm dls-muted">Position responses are available to constituent accounts.</p>}
        </div>
    );
}
