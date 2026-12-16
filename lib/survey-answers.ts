export interface SurveyQuestion {
    id: string;
    question_text: string;
    question_type: string;
    options?: string[] | null;
}

export interface SavedSurvey {
    my_answers: Record<string, string>;
    answer_revision: string;
}

const OPTIONAL_TEXT_TYPES = new Set(["comment", "optional_text"]);
export const TEXT_TYPES = new Set(["open", "text", "short_text", ...OPTIONAL_TEXT_TYPES]);

export function choicesFor(question: SurveyQuestion): string[] {
    const configured = question.options?.filter((option) => typeof option === "string") ?? [];
    if (configured.length) return configured;
    return question.question_type === "yes_no" ? ["Yes", "No"] : [];
}

export function isOptional(question: SurveyQuestion): boolean {
    return OPTIONAL_TEXT_TYPES.has(question.question_type);
}

export function complete(questions: SurveyQuestion[], answers: Record<string, string>) {
    return questions.some(q => answers[q.id]?.trim()) && questions.every(q => {
        const value = answers[q.id]?.trim() ?? "";
        if (!value) return isOptional(q);
        const options = choicesFor(q);
        if (options.length) return options.includes(value);
        return TEXT_TYPES.has(q.question_type) && Array.from(value).length <= 500;
    });
}

export function submission(questions: SurveyQuestion[], answers: Record<string, string>, saved: SavedSurvey) {
    // Include a cleared optional answer so the server can remove the previous value.
    return {
        base_revision: saved.answer_revision,
        answers: questions.flatMap(question => {
            const response = answers[question.id]?.trim() ?? "";
            return response || (isOptional(question) && saved.my_answers[question.id])
                ? [{ question_id: question.id, response }] : [];
        }),
    };
}
