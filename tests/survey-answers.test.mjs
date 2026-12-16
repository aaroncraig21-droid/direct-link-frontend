import assert from "node:assert/strict";
import { test } from "node:test";
import { complete, submission } from "../lib/survey-answers.ts";

const questions = [
    { id: "q", question_type: "yes_no", question_text: "Weekend routes?" },
    { id: "note", question_type: "optional_text", question_text: "Why?" },
];
const existing = { my_answers: { q: "Yes", note: "Longer service" }, answer_revision: "rev-a" };

test("a saved form is ready to display after a reload, incomplete and obsolete values are not", () => {
    assert.ok(complete(questions, existing.my_answers));
    assert.ok(complete(questions, { q: "No" }));
    assert.equal(complete(questions, {}), false);
    assert.equal(complete(questions, { note: "First" }), false);
    assert.equal(complete(questions, { q: "Other" }), false);
    assert.equal(complete(questions, { q: "Yes", note: "x".repeat(501) }), false);
});

test("a deliberate comment removal carries a blank answer and the loaded revision", () => {
    assert.deepEqual(submission(questions, { q: " No ", note: "  " }, existing), {
        base_revision: "rev-a",
        answers: [{ question_id: "q", response: "No" }, { question_id: "note", response: "" }],
    });
    assert.equal(existing.my_answers.note, "Longer service");
});

test("first submission skips an empty optional answer and carries no client identity", () => {
    assert.deepEqual(submission(questions, { q: "Yes", note: "  ", user_id: "ignored" },
        { my_answers: {}, answer_revision: "" }), {
        base_revision: "",
        answers: [{ question_id: "q", response: "Yes" }],
    });
});
