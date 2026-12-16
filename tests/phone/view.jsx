import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { BillPositions } from "../../components/bills/BillPositions";
import SurveysPage from "../../app/dashboard/surveys/page";
import { reset, setScene } from "./practice.mjs";
import seal from "../../public/direct-link-seal.png";

const scenes = [
    ["pilot", "Closed pilot", "Review both recorded votes. Staff should see no response counts or percentages."],
    ["senate", "Senate results", "Switch to current responses. Support rises from 7 to 8. Both historical match scores should stay fixed."],
    ["districts", "Small districts", "Choose current responses. You should see six participants statewide and no individual district counts."],
    ["house", "My House vote", "Change Support to Oppose and save. Your pre-vote comparison should still show the original match."],
    ["survey", "Weekly survey", "Choose an answer and type a fictional comment. The first save will pause. Submit again, edit, then reopen the exercise."],
    ["office", "Office update", "Write a sample statement. Preview and publish it, then retry after the simulated interruption. Check for one revision."],
    ["house-office", "House privacy check", "Try each sample below. Four participants keep results private. Five unlock the tally. A late fifth response must leave the pre-vote score hidden. The recorded vote stays visible."],
];

function Practice() {
    const [step, setStep] = useState(0);
    const [sample, setSample] = useState("4");
    const [revision, setRevision] = useState(0);
    const [checks, setChecks] = useState({});
    const [scene, name, note] = scenes[step];
    const [metrics, setMetrics] = useState("");
    const heading = useRef(null);
    const roll = useRef(null);
    const [confirm, setConfirm] = useState(false);
    const completed = Object.values(checks).length;
    const issues = Object.values(checks).filter(v => v === "Issue").length;

    useEffect(() => {
        const resize = () => {
            const viewport = window.visualViewport;
            setMetrics(Math.round(viewport?.width ?? window.innerWidth) + " × " +
                Math.round(viewport?.height ?? window.innerHeight) + " CSS px");
        };
        resize();
        window.visualViewport?.addEventListener("resize", resize);
        window.addEventListener("resize", resize);
        return () => {
            window.visualViewport?.removeEventListener("resize", resize);
            window.removeEventListener("resize", resize);
        };
    }, []);

    function choose(index) {
        setScene(scenes[index][0], "4");
        setSample("4");
        setStep(index);
        setRevision(n => n + 1);
        setConfirm(false);
        requestAnimationFrame(() => {
            heading.current?.focus({ preventScroll: true });
            window.scrollTo(0, 0);
        });
    }
    const record = verdict => {
        setChecks(old => ({ ...old, [scene]: verdict }));
        if (step < scenes.length - 1) choose(step + 1);
    };
    return <>
        <header className="ph-mast"><div className="ph-width">
            <span className="ph-seal" aria-hidden="true" style={{ backgroundImage: "url(" + seal + ")" }} />
            <div className="ph-wordmark">Direct Link Systems<span>Tennessee · Phone rehearsal</span></div>
            <span className="ph-badge">Offline</span>
        </div></header>
        <main className="ph-width dls-dashboard">
            <section className="ph-controls" aria-label="Rehearsal controls">
                <div className="ph-line"><label htmlFor="exercise">Exercise {step + 1} of {scenes.length}</label><span>{metrics}</span></div>
                <select id="exercise" value={step} onChange={e => choose(Number(e.target.value))}>
                    {scenes.map(([id, title], i) => <option key={id} value={i}>{title}{checks[id] ? " · " + checks[id] : ""}</option>)}
                </select>
                <p id="task" ref={heading} tabIndex={-1}>{note}</p>
                {scene === "house-office" && <>
                    <label htmlFor="sample" className="ph-line">Sample outside the closed pilot</label>
                    <select id="sample" value={sample} onChange={e => {
                        setScene(scene, e.target.value);
                        setSample(e.target.value);
                        setRevision(n => n + 1);
                    }}>
                        <option value="4">4 before the vote</option>
                        <option value="5">5 before the vote</option>
                        <option value="6">6 before the vote</option>
                        <option value="late">4 before, 1 after</option>
                    </select>
                </>}
                <div className="ph-line"><strong>Fictional data only</strong>
                    <button className="dls-link" type="button" onClick={() => choose(step)}>Reopen exercise</button>
                </div>
            </section>
            <div className="ph-content" key={revision} onClick={event => {
                const link = event.target.closest("a");
                if (!link) return;
                event.preventDefault();
                if (link.getAttribute("href") === "#sample-roll") roll.current.showModal();
            }}>
                {scene === "survey" ? <SurveysPage /> : <>
                    <p className="dls-eyebrow">Sample bill · 119-HR-77</p>
                    <h1 className="ph-bill">Weekend transit access</h1>
                    <section className="dls-card">
                        <BillPositions externalId="119-HR-77" representative={scene !== "house"}
                            editOffice={scene === "office"} canRespond={scene === "house"} compareDistrict={scene === "house"} />
                    </section>
                </>}
            </div>
            <section className="ph-check" aria-label="Record a result">
                <h2>How did it go?</h2>
                <p>{name} · Check readability and the controls, including the keyboard where you used it.</p>
                <div className="ph-actions">
                    <button className="dls-button" type="button" onClick={() => record("Pass")}>Mark passed</button>
                    <button className="dls-button dls-button-outline" type="button" onClick={() => record("Issue")}>Flag issue</button>
                </div>
                <p role="status">{completed} of {scenes.length} reviewed · {issues} flagged</p>
                <progress max={scenes.length} value={completed} aria-label="Exercises reviewed" />
                <details open={completed === scenes.length || undefined}>
                    <summary>Review results</summary>
                    <ul>{scenes.map(([id,title], i) => <li key={id}>
                        <button type="button" onClick={() => choose(i)} className="dls-link">{title}</button>
                        <b>{checks[id] ?? "Pending"}</b></li>)}</ul>
                </details>
                <p className="ph-note">Nothing is sent. Answers and results last only while this file stays open. Reopening an exercise clears unsaved edits. A full page reload starts over.</p>
                {confirm ? <div className="ph-actions">
                    <button className="dls-button" type="button" onClick={() => { reset(); setChecks({}); choose(0); }}>Clear practice data</button>
                    <button className="dls-link" type="button" onClick={() => setConfirm(false)}>Keep results</button>
                </div> : <button className="dls-link" onClick={() => setConfirm(true)} type="button">Start over</button>}
            </section>
        </main>
        <dialog className="ph-roll" ref={roll} aria-labelledby="roll-title">
            <h2 id="roll-title">Fictional roll call</h2>
            <p>{scene.startsWith("house") ? "House · Fixture Member voted Yea." : "Senate · One Sample voted Yea. Two Sample voted Nay."}</p>
            <p>The practice file stays offline. Official records are available in the connected application.</p>
            <button className="dls-button" type="button" onClick={() => roll.current.close()}>Close</button>
        </dialog>
    </>;
}
createRoot(document.getElementById("phone")).render(<Practice />);
