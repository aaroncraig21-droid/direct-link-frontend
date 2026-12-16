"use client";

import { FormEvent, useEffect, useState } from "react";

import { apiGet, apiPost } from "@/lib/api";

import { choicesFor, complete, isOptional, submission, TEXT_TYPES, type SavedSurvey, type SurveyQuestion } from "@/lib/survey-answers";

const MAX_RESPONSE_LENGTH = 500;
interface Survey {
    id: string;
    title: string;
    description?: string | null;
    type?: string | null;
    bill_id?: string | null;
}
interface SurveyDetail extends SavedSurvey { survey: Survey; questions: SurveyQuestion[] }
interface UserResponse { role: string }

export default function SurveysPage() {
    const [survey, setSurvey] = useState<SurveyDetail | null>(null);
    const [role, setRole] = useState<string | null>(null);
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [saved, setSaved] = useState<SavedSurvey>({ my_answers: {}, answer_revision: "" });

    useEffect(() => {
        let active = true;
        Promise.all([apiGet<UserResponse>("/me"), apiGet<Survey[]>("/surveys/active")])
            .then(async ([user, activeSurveys]) => {
                if (!active) return;
                setRole(user.role);
                if (user.role === "constituent" && activeSurveys.length) {
                    const detail = await apiGet<SurveyDetail>(`/surveys/${encodeURIComponent(activeSurveys[0].id)}`);
                    if (!active) return;
                    const responses = detail.my_answers ?? {};
                    setSurvey(detail);
                    setSaved({ my_answers: responses, answer_revision: detail.answer_revision ?? "" });
                    setAnswers(responses);
                    setSubmitted(complete(detail.questions, responses));
                }
            })
            .catch((err: unknown) => {
                if (active) setError(err instanceof Error ? err.message : "Unable to load surveys.");
            })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    const canSubmit = Boolean(survey && complete(survey.questions, answers));
    const hasSaved = Object.keys(saved.my_answers).length > 0;
    const changed = survey?.questions.some(q =>
        (answers[q.id]?.trim() ?? "") !== (saved.my_answers[q.id] ?? ""),
    );

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!survey || !canSubmit || submitting || !changed) return;
        setSubmitting(true);
        setSubmitError(null);
        try {
            const result = await apiPost<SavedSurvey>(
                "/surveys/" + encodeURIComponent(survey.survey.id) + "/responses",
                submission(survey.questions, answers, saved),
            );
            if (!result.my_answers || !result.answer_revision) {
                throw new Error("The server did not confirm the saved answers. Reload to check your response.");
            }
            setSaved(result);
            setAnswers(result.my_answers);
            setSubmitted(true);
        } catch (err) {
            setSubmitError(err instanceof Error ? err.message : "Unable to submit your response.");
        } finally { setSubmitting(false); }
    };

    if (loading) return <p className="p-2 text-sm dls-muted" role="status">Loading active survey…</p>;
    if (error) return <p className="rounded-md bg-red-50 p-4 text-sm text-red-800" role="alert">{error}</p>;
    if (role !== "constituent") return <section className="dls-card text-sm">Survey responses are available to constituent accounts.</section>;
    if (!survey || !survey.questions.length) {
        return (
            <div className="mx-auto max-w-3xl space-y-6">
                <header><p className="dls-eyebrow">Your voice</p><h1 className="mt-2">Surveys</h1></header>
                <section className="dls-card text-sm dls-muted">There is no active survey question right now. Check back when a new survey opens.</section>
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-3xl space-y-6">
            <header><p className="dls-eyebrow">Your voice</p><h1 className="mt-2">Surveys</h1><p className="mt-2 dls-muted">Share your perspective on current issues and legislation.</p></header>
            <section className="dls-card">
                <h2 className="leading-tight">{survey.survey.title}</h2>
                {survey.survey.description && <p className="mt-2 text-sm leading-6 dls-muted">{survey.survey.description}</p>}
                {submitted ? (
                    <div className="mt-5 space-y-4">
                        <div className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-950" role="status">
                            <strong>Response saved</strong>
                            <p className="mt-1">Only your latest answer to each question counts. You can edit while the survey is open.</p>
                        </div>
                        <dl className="divide-y border-y">
                            {survey.questions.map(question => (
                                <div key={question.id} className="py-3">
                                    <dt className="text-sm font-semibold">{question.question_text}</dt>
                                    <dd className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{saved.my_answers[question.id] || "Skipped"}</dd>
                                </div>
                            ))}
                        </dl>
                        <button type="button" className="dls-button dls-button-outline" onClick={() => setSubmitted(false)}>Edit response</button>
                    </div>
                ) : (
                    <form onSubmit={(event) => void submit(event)} className="mt-6 space-y-5">
                        {survey.questions.map((question) => {
                            const options = choicesFor(question);
                            const optional = isOptional(question);
                            return (
                                <fieldset key={question.id} disabled={submitting}>
                                    <legend className="text-base font-medium text-gray-900">{question.question_text}</legend>
                                    {options.length ? (
                                        <div className="mt-3 space-y-2">
                                            {options.map((option) => (
                                                <label key={option} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 hover:bg-gray-50">
                                                    <input
                                                        type="radio"
                                                        name={`survey-${question.id}`}
                                                        value={option}
                                                        checked={answers[question.id] === option}
                                                        onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: event.target.value }))}
                                                        required={!optional}
                                                    />
                                                    <span className="text-sm text-gray-800">{option}</span>
                                                </label>
                                            ))}
                                        </div>
                                    ) : TEXT_TYPES.has(question.question_type) ? (
                                        <div className="mt-3">
                                            <textarea
                                                id={`survey-answer-${question.id}`}
                                                value={answers[question.id] ?? ""}
                                                onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: event.target.value }))}
                                                rows={3}
                                                maxLength={MAX_RESPONSE_LENGTH}
                                                required={!optional}
                                                className="dls-field block w-full rounded-md px-3 py-2 text-sm"
                                                aria-label={optional ? "Optional comment" : "Your response"}
                                            />
                                            <p className="mt-1 text-xs text-gray-500">
                                                {optional ? "Optional comment" : "Response"} · {answers[question.id]?.length ?? 0}/{MAX_RESPONSE_LENGTH} characters
                                            </p>
                                        </div>
                                    ) : (
                                        <p className="mt-2 text-sm text-red-800" role="alert">This survey question type is not supported yet.</p>
                                    )}
                                </fieldset>
                            );
                        })}
                        <div className="flex flex-wrap gap-2">
                            <button type="submit" disabled={submitting || !canSubmit || !changed} className="dls-button">
                                {submitting ? "Saving…" : hasSaved ? "Save changes" : "Submit response"}
                            </button>
                            {hasSaved && complete(survey.questions, saved.my_answers) && (
                                <button type="button" className="dls-button dls-button-outline" disabled={submitting}
                                    onClick={() => { setAnswers(saved.my_answers); setSubmitError(null); setSubmitted(true); }}>
                                    Cancel
                                </button>
                            )}
                        </div>
                    </form>
                )}
                {submitError && <div className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800" role="alert">
                    <p>{submitError}</p>
                    <button type="button" className="dls-link min-h-11" onClick={() => window.location.reload()}>Discard changes and reload</button>
                </div>}
            </section>
        </div>
    );
}
