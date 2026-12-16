export interface Bill {
    external_id: string;
    title: string;
    summary: string | null;
    status: string | null;
    introduced_at?: string | null;
    deadline_at?: string | null;
    chamber?: string | null;
    sponsor?: string | null;
    full_text_url?: string | null;
}

export interface BillFeedResponse {
    items: Bill[];
}

export function billPath(externalId: string) {
    return "/bills/" + encodeURIComponent(externalId);
}

// Older House responses omitted the minimum. Never lower the office floor on stale data.
export function officeMinimum(value?: number) {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 5 ? value : 5;
}

const dateFormatter = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

export function formatBillDate(value?: string | null) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : dateFormatter.format(date);
}


export type Position = "YAY" | "NAY" | "UNDECIDED";
export const positionLabels: Record<Position, string> = { YAY: "Support", NAY: "Oppose", UNDECIDED: "Undecided" };
