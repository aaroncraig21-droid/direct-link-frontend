/** Production Next build, isolated desktop and mobile Chrome contexts. All API calls use synthetic data. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";

const load = createRequire(import.meta.url);
const { chromium } = load("playwright-core");
const origin = "http://127.0.0.1:3747";
const bill = { external_id: "119-HR-77", title: "Sample bill", status: "Introduced", summary: "Weekend transit access" };
const detailPath = "/dashboard/bills/" + bill.external_id;
const surveyPath = "/dashboard/surveys";
const survey = { id: "weekly", title: "Weekend transit" };
const questions = [
    { id: "q", question_type: "yes_no", question_text: "Extend weekend routes?" },
    { id: "note", question_type: "comment", question_text: "What else should we consider?" },
];
const senate = load("./fixtures/senate.json");
const district = load("./fixtures/district.json");
const overview = load("./fixtures/overview.json");
const stateOnly = load("./fixtures/state-only.json");
const button = (page, name) => page.getByRole("button", { name, exact: true });
const region = (page, name) => page.getByRole("region", { name, exact: true });
const radio = (page, name) => page.getByRole("radio", { name, exact: true });
const seen = (page, text) => page.getByText(text, { exact: true }).waitFor();
const feedback = page => region(page, "Senate office feedback");

let browser;
let server;
before(async () => {
    server = spawn(process.execPath,
        [load.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", "3747"],
        { stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
    for (let attempt = 0; attempt < 100; attempt++) {
        assert.equal(server.exitCode, null, "Next exited before the rehearsal");
        const response = await fetch(origin + "/dashboard", { signal: AbortSignal.timeout(1500) }).catch(() => null);
        if (response?.ok) {
            await response.body.cancel();
            browser = await chromium.launch({ channel: "chrome", headless: true });
            return;
        }
        await wait(150);
    }
    assert.fail("Next did not serve the dashboard");
});
after(async () => {
    try { await browser?.close(); } finally { server?.kill(); }
});

async function start(t, width, role = "representative") {
    const mobile = width < 768;
    const context = await browser.newContext({
        viewport: { width, height: mobile ? 844 : 900 },
        isMobile: mobile, hasTouch: mobile, serviceWorkers: "block",
    });
    const failures = [];
    const state = {
        role, detail: senate, overview, writes: [], revision: 0, answers: {},
        office: { can_publish: true, member_id: "S901", member_name: "One Sample", state: "TN", published: null },
    };
    t.after(async () => {
        await context.close();
        assert.deepEqual(failures, []);
    });
    context.setDefaultTimeout(6500);
    context.on("page", page => page.on("pageerror", e => failures.push(e.message)));
    await context.route("**/*", async route => {
        const req = route.request();
        const url = new URL(req.url());
        if (url.origin !== origin) {
            failures.push("External request blocked at " + url.pathname);
            return route.abort();
        }
        if (!url.pathname.startsWith("/api/v1/")) return route.continue();
        const path = url.pathname.slice("/api/v1".length);
        const reply = (json, status = 200) => route.fulfill({ json, status });
        const error = (message, status) => reply({ error: { message } }, status);
        if (req.method() === "GET") {
            switch (path) {
            case "/me": return reply({ role: state.role });
            case "/auth/csrf": return reply({ csrf_token: "synthetic" });
            case "/house/floor-schedule": return reply({ weeks: [] });
            case "/bills": return reply({ items: [bill] });
            case "/bills/119-HR-77": return reply(bill);
            case "/bills/119-HR-77/my-position": return reply({ choice: "YAY" });
            case "/bills/119-HR-77/district-comparison": return reply(district);
            case "/representative/feedback": return reply(state.overview);
            case "/representative/feedback/119-HR-77":
                return state.denied ? error("Office approval required.", 403) : reply(state.detail);
            case "/representative/bills/119-HR-77/office-update": return reply(state.office);
            case "/surveys/active": return reply([survey]);
            case "/surveys/weekly":
                return reply({ survey, questions, my_answers: state.answers, answer_revision: state.revision ? "r" + state.revision : "" });
            }
        } else if (req.method() === "POST" && req.headers()["x-csrf-token"] === "synthetic") {
            const body = req.postDataJSON();
            state.writes.push({ path, body });
            if (path === "/surveys/weekly/responses") {
                if (state.offline) return error("Save unavailable. Try again.", 503);
                if (body.base_revision !== (state.revision ? "r" + state.revision : "")) {
                    return error("A newer survey response is available.", 409);
                }
                for (const { question_id, response } of body.answers) {
                    if (response) state.answers[question_id] = response;
                    else delete state.answers[question_id];
                }
                return reply({ my_answers: state.answers, answer_revision: "r" + (++state.revision) }, 201);
            }
            if (path === "/representative/bills/119-HR-77/office-update") {
                if (state.officeFailure) return error("Use plain text up to 1,200 characters.", state.officeFailure);
                const previous = state.office.published;
                if (previous && previous.intent === body.intent && previous.statement === body.statement.trim() &&
                    [previous.revision - 1, previous.revision].includes(body.base_revision)) return reply(state.office);
                if (body.base_revision !== (previous?.revision ?? 0)) {
                    return error("A newer office update is available.", 409);
                }
                const published = {
                    member_id: state.office.member_id, member_name: state.office.member_name, intent: body.intent,
                    statement: body.statement.trim(), revision: body.base_revision + 1, published_at: "2026-05-22T14:50:00Z",
                };
                state.office = { ...state.office, published };
                state.detail = { ...state.detail, updates: [published] };
                if (state.dropReceipt) {
                    state.dropReceipt = false;
                    return route.abort("connectionreset");
                }
                return reply(state.office);
            }
        }
        failures.push("Unexpected " + req.method() + " " + path);
        return error("Unexpected test request", 400);
    });
    return { page: await context.newPage(), context, state };
}

// Catch horizontal scrolling, including long answers and text in form controls.
async function fits(page, width) {
    const layout = await page.locator("html").evaluate(node => ({
        viewport: node.clientWidth, content: node.scrollWidth,
        overflow: [...document.querySelectorAll("body *")]
            .filter(el => el.getBoundingClientRect().right > node.clientWidth + 1)
            .slice(0, 4).map(el => el.tagName + "." + el.classList[0]),
    }));
    assert.equal(layout.viewport, width, JSON.stringify(layout));
    assert.ok(layout.content <= width + 1, JSON.stringify(layout));
}

// Only the isolated context and its synthetic responses can reach these screenshots.
async function capture(page, width, name) {
    // Test the actual built page. Return rule IDs and selectors only, never field values.
    if (!await page.evaluate(() => Boolean(window.axe))) {
        await page.addScriptTag({ path: load.resolve("axe-core/axe.min.js") });
    }
    const failures = await page.evaluate(async () => {
        const results = await window.axe.run(document, {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
            resultTypes: ["violations"],
        });
        return results.violations.map(({ id, nodes }) => [id, nodes.slice(0, 3).map(n => n.target)]);
    });
    assert.deepEqual(failures, [], name + " at " + width + "px " + JSON.stringify(failures));
    const folder = process.env.DLS_SCREENSHOTS;
    if (!folder) return;
    await page.screenshot({ fullPage: true, animations: "disabled", path: join(folder, name + "-" + width + ".png") });
}

for (const width of [1366, 390, 320]) {
    test(width + "px • Senate overview, frozen vote, current counts and closed pilot", async t => {
        const { page, state } = await start(t, width);
        await page.goto(origin + "/dashboard");
        const link = region(page, "Statewide feedback").getByRole("link", { name: bill.title });
        await link.waitFor();
        await fits(page, width);
        await link.click();
        const panel = feedback(page);
        const current = button(panel, "Current responses");
        await current.waitFor();
        assert.equal(await button(panel, "Before the Senate vote").getAttribute("aria-pressed"), "true");
        assert.deepEqual(await panel.locator("dd").allTextContents(), ["7", "6", "2", "6", "3", "1", "1", "3", "1"]);
        await seen(panel, "53.8%");
        await seen(panel, "46.2%");
        await seen(panel, "Your office");
        await fits(page, width);
        await capture(page, width, "senate-before-vote");
        await current.press("Space");
        await panel.getByText("statewide participants now").waitFor();
        assert.equal(await current.getAttribute("aria-pressed"), "true");
        assert.deepEqual(await panel.locator("dd").allTextContents(), ["8", "5", "2", "7", "2", "1", "1", "3", "1"]);
        await seen(panel, "53.8%");
        await seen(panel, "46.2%");
        await button(panel, "Before the Senate vote").click();
        await seen(panel, "statewide participants before the vote");
        state.overview = { ...overview, withheld: "pilot", items: [] };
        // Simulate even a stale client payload. A pilot flag must always win.
        state.detail = { ...senate, withheld: "pilot" };
        await page.reload();
        await panel.getByText(/closed pilot/).waitFor();
        await seen(panel, "One Sample · Yea");
        await seen(panel, "Two Sample · Nay");
        await seen(panel, senate.passage.senators[0].office_update.statement);
        assert.equal(await panel.locator("dd, svg, button").count(), 0);
        assert.doesNotMatch(await panel.innerText(), /TN-06|TN-07|%|decided responses/);
        await fits(page, width);
        await capture(page, width, "senate-closed-pilot");
        await page.goto(origin + "/dashboard");
        await page.getByText(/rankings are private/).waitFor();
        assert.equal(await page.locator("dd").count(), 0);
        assert.equal(state.writes.length, 0);
    });

    test(width + "px • navigation, small districts, denial, retry and reopened bill", async t => {
        const { page, state } = await start(t, width);
        state.detail = stateOnly;
        await page.goto(origin + "/dashboard");
        const menu = button(page, "Menu");
        const bills = regionLink(page, "Bills");
        if (width < 768) {
            await menu.tap();
            await bills.focus();
            await page.keyboard.press("Escape");
            assert.equal(await menu.getAttribute("aria-expanded"), "false");
            assert.equal(await menu.evaluate(el => el === document.activeElement), true);
            await menu.tap();
        }
        await bills.click();
        const open = button(page, "View constituent feedback");
        await open.click();
        const panel = feedback(page);
        await panel.getByText(/Statewide totals before/).waitFor();
        await button(panel, "Current responses").click();
        await panel.getByText(/District counts stay hidden/).waitFor();
        assert.deepEqual(await panel.locator("dd").allTextContents(), ["6", "0", "0"]);
        assert.doesNotMatch(await panel.innerText(), /TN-06|TN-07|%/);
        await fits(page, width);
        await capture(page, width, "senate-state-only");
        await button(page, "Hide feedback").click();
        state.denied = true;
        await open.click();
        await seen(page, "Office approval required.");
        assert.equal(await panel.count(), 0);
        state.denied = false;
        state.detail = { ...senate, withheld: "pilot" };
        await button(page, "Retry feedback").click();
        await panel.getByText(/closed pilot/).waitFor();
        assert.equal(await panel.locator("dd").count(), 0);
        await fits(page, width);
    });

    test(width + "px • office preview, publish, stale revision and recovery", async t => {
        const { page, state } = await start(t, width);
        state.detail = { ...senate, passage: null };
        await page.goto(origin + detailPath);
        const editor = region(page, "Office publishing");
        await button(editor, "Write office update").click();
        assert.ok(await button(editor, "Preview update").isDisabled());
        await radio(editor, "Yes").check();
        const note = editor.getByRole("textbox");
        await note.fill("Weekend routes " + "x".repeat(1201));
        assert.ok(await button(editor, "Preview update").isDisabled());
        const statement = "Weekend routes " + "x".repeat(100);
        await note.fill(statement);
        await button(editor, "Preview update").click();
        await seen(editor, statement);
        await fits(page, width);
        await button(editor, "Back to editing").click();
        assert.equal(await note.inputValue(), statement);
        await button(editor, "Preview update").click();
        assert.deepEqual(state.writes, []);
        await button(editor, "Publish office update").click();
        await seen(editor, "Your office update is published.");
        assert.deepEqual(state.writes[0].body, { member_id: "S901", base_revision: 0, intent: "YAY", statement });
        await seen(region(page, "Senate office statement"), statement);
        await button(editor, "Revise office update").click();
        await note.fill("Local revision");
        await button(editor, "Preview update").click();
        state.office.published = { ...state.office.published, revision: 2, statement: "Newer revision" };
        state.detail.updates = [state.office.published];
        await button(editor, "Publish office update").click();
        await seen(editor, "A newer office update is available.");
        assert.ok(await button(editor, "Publish office update").isDisabled());
        await fits(page, width);
        await button(editor, "Discard draft and reload office update").click();
        await seen(region(page, "Senate office statement"), "Newer revision");
        await button(editor, "Revise office update").click();
        assert.equal(await note.inputValue(), "Newer revision");
        assert.equal(state.writes.length, 2);
    });

    test(width + "px • validation, service outage and lost office receipt preserve one publication", async t => {
        const { page, state } = await start(t, width);
        state.detail = { ...senate, passage: null };
        await page.goto(origin + detailPath);
        const editor = region(page, "Office publishing");
        await button(editor, "Write office update").click();
        await radio(editor, "No").check();
        const note = editor.getByRole("textbox");
        await note.fill("First draft");
        await button(editor, "Preview update").click();
        state.officeFailure = 400;
        await button(editor, "Publish office update").click();
        await seen(editor, "Use plain text up to 1,200 characters.");
        assert.equal(await note.inputValue(), "First draft");
        const corrected = "Keep the weekend transfer free.";
        await note.fill(corrected);
        await button(editor, "Preview update").click();
        state.officeFailure = 503;
        await button(editor, "Publish office update").click();
        const retry = button(editor, "Retry publication");
        await retry.waitFor();
        await seen(editor, corrected);
        await fits(page, width);
        assert.equal(state.writes.length, 2);
        assert.equal(state.office.published, null);
        state.officeFailure = null;
        state.dropReceipt = true;
        await retry.click();
        await retry.waitFor();
        assert.equal(state.office.published.revision, 1);
        await seen(editor, corrected);
        await retry.click();
        await seen(editor, "Your office update is published.");
        assert.equal(state.writes.length, 4);
        assert.deepEqual(state.writes[1], state.writes[2]);
        assert.deepEqual(state.writes[2], state.writes[3]);
        assert.equal(state.office.published.revision, 1);
        await seen(region(page, "Senate office statement"), corrected);
        await page.reload();
        await seen(region(page, "Senate office statement"), corrected);
        assert.equal(state.writes.length, 4);
    });

    test(width + "px • House rankings and bill detail respect each participation cutoff", async t => {
        const { page, state } = await start(t, width);
        state.office = { can_publish: false, reason: "This vote is recorded." };
        const home = region(page, "District feedback");
        const responses = region(page, "District responses");
        const past = region(page, "Before the House vote");
        const counts = n => ({ total_responses: n, support: n - 1, oppose: 0, neutral: 1 });
        const snapshot = n => ({
            ...counts(n), district_result: "aligned", alignment_percent: 100, decided: n - 1, matched: n - 1,
        });
        const suppressed = { ...bill, totals: counts(4) };
        const base = { district: district.district, minimum: 5 };
        const visit = async (totals, before) => {
            state.detail = { ...district, ...base, totals, pre_vote: before };
            await page.goto(origin + detailPath);
            await seen(page, "Fixture Member · Yea");
            await seen(page, district.office_update.statement);
            await fits(page, width);
        };

        // An older server could omit the minimum and include a small group.
        state.overview = { district: base.district, items: [suppressed] };
        await page.goto(origin + "/dashboard");
        await seen(home, "No bills meet the minimum yet.");
        assert.equal(await home.getByRole("link").count(), 0);
        assert.doesNotMatch(await home.innerText(), /4 participants|Support|Oppose|Undecided/);
        await fits(page, width);
        await capture(page, width, "house-no-ranking");

        for (const n of [null, 4]) {
            await visit(n && counts(n), n && snapshot(n));
            await seen(responses, "TN-06 · Current results require at least 5 district participants.");
            await seen(past, "Alignment requires at least 5 district participants before the vote.");
            assert.equal(await responses.locator("dd").count(), 0);
            assert.doesNotMatch(await past.innerText(), /%|Support|Oppose|Undecided|majority/);
        }
        await capture(page, width, "house-below-minimum");

        for (const n of [5, 6]) {
            state.overview = { ...base, items: [
                { ...bill, totals: counts(n) }, { ...suppressed, external_id: "119-S-5", title: "Hidden ranking" },
            ] };
            await page.goto(origin + "/dashboard");
            await seen(home, n + " participants");
            assert.deepEqual(await home.getByRole("link").allTextContents(), [bill.title]);
            await fits(page, width);
            await visit(counts(n), snapshot(n));
            assert.deepEqual(await responses.locator("dd").allTextContents(), [String(n), String(n - 1), "0", "1"]);
            await seen(past, "TN-06 · " + n + " participants");
            await seen(past, "100% aligned");
        }
        await visit(counts(5), snapshot(4));
        assert.equal(await responses.locator("dd").first().innerText(), "5");
        assert.doesNotMatch(await past.innerText(), /%|Support|Oppose|Undecided|majority/);
        await visit(counts(4), snapshot(5));
        assert.equal(await responses.locator("dd").count(), 0);
        await seen(past, "100% aligned");

        state.overview = { ...base, withheld: "pilot", items: [{ ...bill, totals: counts(6) }] };
        await page.goto(origin + "/dashboard");
        await seen(home, "Response totals and rankings are private during the closed pilot.");
        assert.equal(await home.getByRole("link").count(), 0);
        assert.equal(state.writes.length, 0);
    });

    test(width + "px • House staff privacy and personal district comparison", async t => {
        const { page, state } = await start(t, width);
        state.detail = { ...district, withheld: "pilot", totals: null, pre_vote: undefined };
        state.office = { can_publish: false, reason: "This vote is recorded." };
        await page.goto(origin + detailPath);
        await seen(page, "Fixture Member · Yea");
        await seen(page, district.office_update.statement);
        await page.getByText(/closed pilot/).waitFor();
        assert.equal(await page.locator("dd").count(), 0);
        assert.equal(await region(page, "Before the House vote").count(), 0);
        await fits(page, width);
        state.role = "constituent";
        await page.goto(origin + "/dashboard/bills");
        await button(page, "View positions and respond").click();
        await seen(page, "77.8% aligned");
        await seen(page, "Your position matched the representative’s vote.");
        await seen(page, "Your saved position: Support.");
        await capture(page, width, "house-personal");
        assert.equal(await region(page, "Office publishing").count(), 0);
        await fits(page, width);
        assert.equal(state.writes.length, 0);
    });

    test(width + "px • survey retry, saved receipt, edit, cancel, clear comment and conflicting tab", async t => {
        const { page, context, state } = await start(t, width, "constituent");
        await page.goto(origin + surveyPath);
        const submit = button(page, "Submit response");
        await submit.waitFor();
        assert.ok(await submit.isDisabled());
        await radio(page, "Yes").check();
        const note = page.getByRole("textbox", { name: "Optional comment" });
        const comment = "Sunday service " + "x".repeat(120);
        await note.fill(comment);
        state.offline = true;
        await submit.click();
        await seen(page, "Save unavailable. Try again.");
        assert.equal(await note.inputValue(), comment);
        assert.equal(state.revision, 0);
        await fits(page, width);
        state.offline = false;
        await submit.click();
        await seen(page, "Response saved");
        await page.reload();
        await seen(page, "Response saved");
        await seen(page, comment);
        await fits(page, width);
        await button(page, "Edit response").click();
        assert.ok(await button(page, "Save changes").isDisabled());
        await radio(page, "No").check();
        await button(page, "Cancel").click();
        await seen(page, "Yes");
        assert.equal(state.writes.length, 2);
        const second = await context.newPage();
        await second.goto(origin + surveyPath);
        await button(second, "Edit response").click();
        await second.getByRole("textbox").fill("Older tab");
        await button(page, "Edit response").click();
        await radio(page, "No").check();
        await note.fill("");
        await button(page, "Save changes").click();
        await seen(page, "Skipped");
        assert.deepEqual(state.writes[2].body, {
            base_revision: "r1", answers: [{ question_id: "q", response: "No" }, { question_id: "note", response: "" }],
        });
        await button(second, "Save changes").click();
        await seen(second, "A newer survey response is available.");
        assert.equal(await second.getByRole("textbox").inputValue(), "Older tab");
        await button(second, "Discard changes and reload").click();
        await seen(second, "Skipped");
        await seen(second, "No");
        await capture(second, width, "survey-receipt");
        assert.equal(state.revision, 2);
        assert.deepEqual(state.answers, { q: "No" });
        await fits(second, width);
    });
}

function regionLink(page, name) {
    return page.getByRole("navigation", { name: "Dashboard" }).getByRole("link", { name, exact: true });
}
