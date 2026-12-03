import { readFile } from "node:fs/promises";

export interface Activity {
    activityNumber: string;
    name: string;
    priority: number;
    enabled: boolean;
    expectedPriceCents: number;
    startDate: string;
    endDate: string;
    days: string[];
    startTime: string;
    endTime: string;
}

export interface EnrollmentPlan {
    maxBudgetCents: number;
    allowPartialEnrollment: boolean;
    activities: Activity[];
}

export async function loadActivities(): Promise<EnrollmentPlan> {
    const fileUrl = new URL("../config/activities.json", import.meta.url);

    const content = await readFile(fileUrl, "utf-8");

    const plan = JSON.parse(content) as EnrollmentPlan;

    if (!plan || !Array.isArray(plan.activities)) {
        throw new Error("Invalid activity configuration.");
    }

    return plan;
}

export function getEnabledActivities(plan: EnrollmentPlan): Activity[] {
    return plan.activities
        .filter((activity) => activity.enabled)
        .sort((a, b) => a.priority - b.priority);
}

export function calculateTotal(activities: Activity[]): number {
    return activities.reduce(
        (total, activity) => total + activity.expectedPriceCents,
        0,
    );
}

export function formatMoney(cents: number): string {
    return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
    }).format(cents / 100);
}
