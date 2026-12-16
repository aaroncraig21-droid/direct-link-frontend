"use client";

import { useEffect, useState } from "react";
import { apiGet, apiPost, ApiRequestError } from "@/lib/api";
import { type Position } from "@/lib/bills";

export interface OfficePublication {
    member_id: string;
    member_name: string;
    revision: number;
    published_at: string;
    intent: Position;
    statement: string;
}

type OfficeEditor = { can_publish: false; reason: string } | {
    can_publish: true;
    member_id: string;
    member_name: string;
    district?: string;
    state?: string;
    published: OfficePublication | null;
};

const intentLabels: Record<Position, string> = { YAY: "Yes", NAY: "No", UNDECIDED: "Undecided" };
const dateFormat = new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York",
});

export function OfficeStatement({ update, voted, chamber = "House" }: { chamber?: "House" | "Senate"; update?: OfficePublication | null; voted: boolean }) {
    return (
        <section aria-label={chamber + " office statement"} className="dls-responses space-y-1 rounded-md p-3 text-sm">
            <h3>{voted ? "Office statement before the " + chamber + " vote" : chamber + " office statement"}</h3>
            {update ? <>
                <p className="font-semibold">{update.member_name} · Intended vote · {intentLabels[update.intent]}</p>
                {update.statement && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{update.statement}</p>}
                <p className="dls-muted">
                    Revision {update.revision} · Published <time dateTime={update.published_at}>{dateFormat.format(new Date(update.published_at))} ET</time>
                </p>
            </> : <p className="dls-muted">{voted
                ? "No office statement could be verified before this roll call."
                : "No published office update is available for this bill."}</p>}
        </section>
    );
}

export function OfficeEditorPanel({ externalId, onPublish, onReload, chamber = "House" }: {
    chamber?: "House" | "Senate";
    externalId: string;
    onPublish: (publication: OfficePublication) => void;
    onReload: () => void;
}) {
    const path = "/representative/bills/" + encodeURIComponent(externalId) + "/office-update";
    const [office, setOffice] = useState<OfficeEditor | null>(null);
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(false);
    const [validation, setValidation] = useState("");
    const [refresh, setRefresh] = useState(0);
    const [intent, setIntent] = useState<Position | "">("");
    const [statement, setStatement] = useState("");
    const [editing, setEditing] = useState(false);
    const [preview, setPreview] = useState(false);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState("");
    useEffect(() => {
        let active = true;
        apiGet<OfficeEditor>(path).then((data) => {
            if (active) {
                setOffice(data);
                if (data.can_publish && Boolean(data.state) !== (chamber === "Senate")) {
                    setOffice(null);
                    setError("Your office has changed. Reload to check access.");
                } else if (data.can_publish && data.published) onPublish(data.published);
            }
        }).catch((err: Error) => { if (active) setError(err.message); });
        return () => { active = false; };
    }, [path, refresh, onPublish, chamber]);

    const publish = async () => {
        if (!office?.can_publish || !intent || busy || !preview || error) return;
        setBusy(true);
        setRetry(false);
        try {
            const data = await apiPost<OfficeEditor>(path, {
                member_id: office.member_id, base_revision: office.published?.revision ?? 0, intent, statement,
            });
            if (!data?.can_publish || !data.published || data.member_id !== office.member_id ||
                data.published.member_id !== office.member_id || data.published.intent !== intent ||
                data.published.statement !== statement.trim()) {
                setError("Publication could not be confirmed. Reload to check the latest office update.");
                return;
            }
            setOffice(data);
            onPublish(data.published);
            setEditing(false);
            setPreview(false);
            setNotice("Your office update is published.");
        } catch (err) {
            // A lost reply can follow a successful write. Keep the same member and revision
            // until the user retries. The API recognizes identical requests without republishing.
            if (err instanceof TypeError || (err instanceof ApiRequestError &&
                (err.status >= 500 || err.status === 408 || err.status === 429))) {
                setRetry(true);
            } else if (err instanceof ApiRequestError && err.status === 400) {
                setValidation(err.message);
                setPreview(false);
            } else {
                setError(err instanceof Error ? err.message : "Unable to publish the office update.");
            }
        } finally { setBusy(false); }
    };

    return (
        <section aria-label="Office publishing" className="space-y-2 border-t pt-4 text-sm">
            {office?.can_publish ? <>
                {!editing && <button className="dls-button dls-button-outline" type="button" onClick={() => {
                    setIntent(office.published?.intent ?? "");
                    setStatement(office.published?.statement ?? "");
                    setEditing(true); setPreview(false); setNotice("");
                }}>{office.published ? "Revise office update" : "Write office update"}</button>}
                {editing && <>
                    <h3>{preview ? "Preview office update" : "Write office update"}</h3>
                    <p className="dls-muted">{office.member_name} · {office.state || office.district}</p>
                    {preview && intent ? <>
                        <p><strong>Intended vote</strong> · {intentLabels[intent]}</p>
                        {statement.trim() && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{statement.trim()}</p>}
                        <p className="dls-muted">Publishing makes this update visible to constituents in your {chamber === "Senate" ? "state" : "district"}.</p>
                        {retry && <p role="alert">Publication is unconfirmed. Your draft is still here. Retry to check or finish this update.</p>}
                        <div className="flex flex-wrap gap-2">
                            <button type="button" className="dls-button" disabled={busy || Boolean(error)} onClick={() => void publish()}>
                                {busy ? "Publishing…" : retry ? "Retry publication" : "Publish office update"}
                            </button>
                            <button type="button" className="dls-button dls-button-outline" disabled={busy} onClick={() => { setRetry(false); setPreview(false); }}>Back to editing</button>
                        </div>
                    </> : <>
                        <fieldset><legend className="font-semibold">Intended {chamber} vote</legend>
                            <div className="mt-1 flex flex-wrap gap-4">
                                {(Object.keys(intentLabels) as Position[]).map((choice) => (
                                    <label key={choice} className="inline-flex min-h-11 items-center gap-2">
                                        <input type="radio" name="office-intent" checked={intent === choice} onChange={() => setIntent(choice)} />
                                        {intentLabels[choice]}
                                    </label>
                                ))}
                            </div>
                        </fieldset>
                        <label className="block"><span className="font-semibold">Office statement (optional)</span>
                            <textarea rows={4} value={statement} onChange={(e) => { setStatement(e.target.value); setValidation(""); }}
                                className="mt-1 block w-full rounded-md border p-2" aria-describedby="office-limit" />
                        </label>
                        {validation && <p role="alert">{validation}</p>}
                        <p className="dls-muted" id="office-limit">{Array.from(statement.trim()).length} / 1,200 characters</p>
                        <div className="flex flex-wrap gap-2">
                            <button type="button" className="dls-button" disabled={!intent || Array.from(statement.trim()).length > 1200 || Boolean(error)}
                                onClick={() => setPreview(true)}>Preview update</button>
                            <button type="button" className="dls-button dls-button-outline" onClick={() => { setEditing(false); setValidation(""); }}>Cancel</button>
                        </div>
                    </>}
                </>}
            </> : office ? <p className="dls-muted">{office.reason}</p>
                : !error && <p className="dls-muted" role="status">Checking office approval…</p>}
            {notice && <p role="status">{notice}</p>}
            {error && <><p role="alert">{error}</p>
                <button className="dls-link min-h-11" type="button" onClick={() => {
                    onReload(); setEditing(false); setIntent(""); setStatement(""); setOffice(null); setError(""); setNotice(""); setPreview(false); setRefresh(n => n + 1);
                }}>{editing ? "Discard draft and reload office update" : "Reload office update"}</button></>}
        </section>
    );
}
