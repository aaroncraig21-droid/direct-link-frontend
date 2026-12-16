// Only compiled into the standalone test file. No session, storage, or transport.
import senateSample from "../browser/fixtures/senate.json";
import smallSample from "../browser/fixtures/state-only.json";
import districtSample from "../browser/fixtures/district.json";

export class ApiRequestError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
const survey = { id: "practice", title: "Weekend bus service" };
const questions = [
    { id: "schedule", question_type: "yes_no", question_text: "Should the last Saturday bus leave an hour later?" },
    { id: "note", question_type: "comment", question_text: "What would you change about the schedule?" },
];
const office = { member_id: "S901", member_name: "One Sample", state: "TN", can_publish: true };
const bill = "119-HR-77";
const feedbackPath = "/representative/feedback/" + bill;
const editorPath = "/representative/bills/" + bill + "/office-update";
const housePath = "/bills/" + bill;
const empty = { totals: null, districts: null };
const choiceKeys = { YAY: "support", NAY: "oppose", UNDECIDED: "neutral" };

let state;
export function reset() {
    state = {
        scene: "pilot", position: "YAY", published: null, loseReceipt: true,
        interruptSurvey: true, revision: 0, answers: {},
    };
}
reset();

export function setScene(scene, sample) {
    state.scene = scene;
    state.sample = sample;
}

function houseOffice() {
    const late = state.sample === "late";
    const n = late ? 5 : Number(state.sample);
    const totals = n >= 5 ? { total_responses: n, support: n - 2, oppose: 1, neutral: 1 } : null;
    const before = late || !totals ? null : {
        ...totals, decided: n - 1, matched: totals.support,
        alignment_percent: (100 * totals.support) / (n - 1), district_result: "aligned",
    };
    return {
        district: districtSample.district, minimum: 5, totals, pre_vote: before,
        official_vote: { ...districtSample.official_vote, source: "#sample-roll" },
        office_update: districtSample.office_update, stated_intent: districtSample.stated_intent,
    };
}

function senate() {
    const { scene, published } = state;
    const sample = scene === "districts" ? smallSample : senateSample;
    const passage = { ...sample.passage, source: "#sample-roll" };
    if (scene === "office") {
        return { ...sample, current: empty, withheld: "pilot", passage: null, updates: published ? [published] : [] };
    }
    if (scene === "pilot") {
        return { ...sample, withheld: "pilot", current: empty,
            passage: { ...passage, ...empty, senators: passage.senators.map(v => ({ ...v, score: null })) } };
    }
    return { ...sample, passage };
}

export async function apiGet(path) {
    if (path === "/me") return { role: "constituent" };
    if (path === "/surveys/active") return [survey];
    if (path === "/surveys/practice") {
        return { survey, questions, my_answers: { ...state.answers }, answer_revision: String(state.revision) };
    }
    if (path === feedbackPath) return state.scene === "house-office" ? houseOffice() : senate();
    if (path === editorPath) return { ...office, published: state.published };
    if (path === housePath + "/my-position") return { choice: state.position };
    if (path === housePath + "/district-comparison") {
        const totals = { ...districtSample.totals };
        totals.support--;
        totals[choiceKeys[state.position]]++;
        return { ...districtSample, totals, official_vote: { ...districtSample.official_vote, source: "#sample-roll" } };
    }
    throw new Error("This view is outside the offline exercise.");
}

export async function apiPost(path, body) {
    if (path === housePath + "/votes" && Object.hasOwn(choiceKeys, body.choice)) {
        state.position = body.choice;
        return { choice: state.position };
    }
    if (path === "/surveys/practice/responses") {
        if (state.interruptSurvey) {
            state.interruptSurvey = false;
            throw new ApiRequestError(503, "Practice interruption. Your answers are still here. Select Submit response again.");
        }
        const answers = { ...state.answers };
        for (const item of body.answers) {
            if (item.response) answers[item.question_id] = item.response;
            else delete answers[item.question_id];
        }
        state.answers = answers;
        return { my_answers: { ...answers }, answer_revision: String(++state.revision) };
    }
    if (path === editorPath && body.member_id === office.member_id) {
        const last = state.published;
        const revision = last?.revision ?? 0;
        const statement = body.statement.trim();
        const same = last && last.intent === body.intent && last.statement === statement;
        if (same && [revision, revision - 1].includes(body.base_revision)) return { ...office, published: last };
        if (revision !== body.base_revision) throw new ApiRequestError(409, "A newer office update is available.");
        state.published = {
            member_id: office.member_id, member_name: office.member_name, revision: revision + 1,
            published_at: "2026-05-20T14:00:00Z", statement, intent: body.intent,
        };
        if (state.loseReceipt) {
            state.loseReceipt = false;
            throw new ApiRequestError(503, "Practice reply interrupted.");
        }
        return { ...office, published: state.published };
    }
    throw new Error("No external requests are available during the exercise.");
}
