import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

// Use the project's TSX and React versions. Resolve only local imports during this suite.
const root = new URL("../", import.meta.url);
const hooks = registerHooks({
    resolve(specifier, context, next) {
        if (specifier === "next/link") return next("next/link.js", context);
        if (specifier.startsWith("@/lib/")) return next(new URL(specifier.slice(2) + ".ts", root).href, context);
        if (specifier === "./OfficeUpdate") return next("./OfficeUpdate.tsx", context);
        return next(specifier, context);
    },
    load(url, context, next) {
        if (!url.startsWith(root.href + "components/bills/") || !url.endsWith(".tsx")) return next(url, context);
        const source = ts.transpileModule(readFileSync(new URL(url), "utf8"), {
            compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
        }).outputText;
        return { format: "module", shortCircuit: true, source };
    },
});
const { SenateBillPanel, SenateOverview, StateSnapshot } = await import("../components/bills/SenateDashboard.tsx");
const { OfficeStatement } = await import("../components/bills/OfficeUpdate.tsx");
hooks.deregister();

const render = (component, props) => renderToStaticMarkup(createElement(component, props));
const totals = (support, oppose, neutral) => ({ support, oppose, neutral, total_responses: support + oppose + neutral });
const office = { chamber: "senate", state: "TN", member_name: "One Sample", member_id: "S901", minimum: 5 };
const snapshot = {
    totals: totals(7, 6, 2),
    districts: [
        { district: "TN-06", totals: totals(6, 3, 1) },
        { district: "TN-07", totals: totals(1, 3, 1) },
    ],
};
const publication = {
    member_id: "S901", member_name: "One Sample", revision: 2,
    intent: "NAY", statement: "A <script>sample</script> statement.", published_at: "2026-05-22T14:00:00Z",
};
const data = {
    ...office, active: true, current: { totals: totals(8, 5, 2), districts: null }, updates: [],
    passage: {
        ...snapshot, source: "https://www.senate.gov/example.htm", cutoff_at: "2026-05-22T15:00:00Z",
        number: 18, session: 2, congress: 119,
        senators: [
            { member_id: "S901", name: "One Sample", choice: "Yea", office_update: publication,
                score: { decided: 13, matched: 7, alignment_percent: 53.8, district_result: "aligned" } },
            { member_id: "S902", name: "Two Sample", choice: "Nay",
                score: { decided: 13, matched: 6, alignment_percent: 46.2, district_result: "differed" } },
        ],
    },
};
const panel = value => render(SenateBillPanel, { data: value, externalId: "119-HR-77", editOffice: true, published: null });

test("office home links to the bill and excludes any sub-minimum item", () => {
    const html = render(SenateOverview, { data: { ...office, items: [
        { external_id: "119-HR-77", title: "Sample measure", totals: totals(8, 5, 2) },
        { external_id: "119-HR-78", title: "Small group", totals: totals(1, 0, 0) },
    ] } });
    assert.match(html, /href="\/dashboard\/bills\/119-HR-77"/);
    assert.match(html, /15 participants/);
    assert.doesNotMatch(html, /Small group|119-HR-78/);
});

test("an older or lower office minimum cannot release a four-person snapshot", () => {
    for (const value of [undefined, 1, 5, 8]) {
        const minimum = value === 8 ? 8 : 5;
        const small = { totals: totals(minimum - 1, 0, 0), districts: null };
        const html = panel({ ...data, minimum: value, passage: { ...data.passage, ...small } });
        assert.match(html, new RegExp("at least " + minimum + " participants"));
        assert.doesNotMatch(html, /53.8%|46.2%|<dd/);
        const overview = render(SenateOverview, { data: { ...office, minimum: value, items: [
            { external_id: "119-HR-78", title: "Small group", totals: small.totals },
        ] } });
        assert.doesNotMatch(overview, /Small group|119-HR-78/);
    }
});

test("each Senate vote has its own score, exact counts and historical statement", () => {
    const html = panel(data);
    for (const text of ["TN-06", "TN-07", "53.8%", "46.2%", "7 of 13", "6 of 13", "roll call #18",
        "One Sample · Yea", "Two Sample · Nay", "Intended vote · No", "Revision 2", "Current responses",
        "No office statement could be verified", "https://www.senate.gov/example.htm"]) {
        assert.ok(html.includes(text), text);
    }
    assert.equal((html.match(/Your office/g) ?? []).length, 1);
    assert.doesNotMatch(html, /<script>|office approval|Your pre-vote position/);
});

test("current and historical minimums are independent and hidden responses are never zeros", () => {
    const html = panel({ ...data, passage: { ...data.passage, totals: null, districts: null } });
    assert.match(html, /require at least 5 participants/);
    assert.doesNotMatch(html, /53.8%|46.2%|TN-06|0 participants/);
    const partial = render(StateSnapshot, { view: { ...snapshot, districts: snapshot.districts.slice(0, 1) }, minimum: 5, historical: false });
    assert.match(partial, /participants now/);
    assert.match(partial, /District counts stay hidden/);
    assert.doesNotMatch(partial, /TN-06/);
});

test("before passage the pending update is labeled and office text stays plain", () => {
    const html = panel({ ...data, passage: null, updates: [publication] });
    assert.match(html, /Senate office statement/);
    assert.match(html, /&lt;script&gt;/);
    assert.doesNotMatch(html, /<script>|53.8%|before the Senate vote/);
    assert.match(render(OfficeStatement, { update: publication, voted: true }), /before the House vote/);
    assert.doesNotMatch(panel({ ...data, active: false }), /TN-06|53.8%|office approval/);
});

test("closed pilot keeps votes but does not render totals even when a stale snapshot exists", () => {
    const html = panel({ ...data, withheld: "pilot" });
    assert.match(html, /closed pilot/);
    assert.match(html, /One Sample · Yea/);
    assert.match(html, /Two Sample · Nay/);
    assert.doesNotMatch(html, /53.8%|46.2%|TN-06|TN-07|<dd|Current responses|Response period/);
    const home = render(SenateOverview, { data: { ...office, withheld: "pilot",
        items: [{ external_id: "119-HR-77", title: "Sensitive ranking", totals: totals(8, 5, 2) }] } });
    assert.match(home, /private during the closed pilot/);
    assert.doesNotMatch(home, /Sensitive ranking|119-HR-77|15 participants/);
});
