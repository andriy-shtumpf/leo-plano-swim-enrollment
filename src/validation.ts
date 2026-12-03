import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
    calculateTotal,
    formatMoney,
    getEnabledActivities,
    loadActivities,
    type Activity,
    type EnrollmentPlan,
} from "./activities.js";

const DAYS = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
];

const DAY_MS = 86_400_000;

function isValidDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(value);

    return (
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
    );
}

function isValidTime(value: string): boolean {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function hasConflict(a: Activity, b: Activity): boolean {
    const start = Math.max(Date.parse(a.startDate), Date.parse(b.startDate));

    const end = Math.min(Date.parse(a.endDate), Date.parse(b.endDate));

    if (start > end) return false;

    const timeOverlap = a.startTime < b.endTime && b.startTime < a.endTime;

    if (!timeOverlap) return false;

    for (
        let date = start;
        date <= Math.min(end, start + 6 * DAY_MS);
        date += DAY_MS
    ) {
        const day = DAYS[new Date(date).getUTCDay()];

        if (a.days.includes(day) && b.days.includes(day)) {
            return true;
        }
    }

    return false;
}

export function validatePlan(plan: EnrollmentPlan): string[] {
    const errors: string[] = [];

    if (!Number.isSafeInteger(plan.maxBudgetCents) || plan.maxBudgetCents < 0) {
        errors.push("Invalid maximum budget.");
    }

    if (typeof plan.allowPartialEnrollment !== "boolean") {
        errors.push("Invalid partial enrollment setting.");
    }

    for (const activity of plan.activities) {
        if (!activity || typeof activity.enabled !== "boolean") {
            errors.push("Invalid activity or enabled setting.");
        }
    }

    if (errors.length) return errors;

    const activities = getEnabledActivities(plan);

    const ids = new Set<string>();
    const priorities = new Set<number>();

    if (activities.length === 0) {
        errors.push("No enabled activities.");
    }

    for (const activity of activities) {
        const id = activity.activityNumber;

        if (typeof id !== "string" || !/^\d+$/.test(id)) {
            errors.push("Invalid activity number.");
        }

        if (ids.has(id)) {
            errors.push(`Duplicate activity: ${id}`);
        }

        ids.add(id);

        if (!Number.isSafeInteger(activity.priority) || activity.priority < 1) {
            errors.push(`Invalid priority: ${id}`);
        }

        if (priorities.has(activity.priority)) {
            errors.push(`Duplicate priority: ${activity.priority}`);
        }

        priorities.add(activity.priority);

        if (
            !Number.isSafeInteger(activity.expectedPriceCents) ||
            activity.expectedPriceCents < 0
        ) {
            errors.push(`Invalid price: ${id}`);
        }

        if (
            !isValidDate(activity.startDate) ||
            !isValidDate(activity.endDate) ||
            activity.startDate > activity.endDate
        ) {
            errors.push(`Invalid date range: ${id}`);
        }

        if (
            !isValidTime(activity.startTime) ||
            !isValidTime(activity.endTime) ||
            activity.startTime >= activity.endTime
        ) {
            errors.push(`Invalid time range: ${id}`);
        }

        if (
            !Array.isArray(activity.days) ||
            activity.days.length === 0 ||
            activity.days.some((day) => !DAYS.includes(day))
        ) {
            errors.push(`Invalid schedule days: ${id}`);
        }
    }

    if (errors.length) return errors;

    for (let i = 0; i < activities.length; i++) {
        for (let j = i + 1; j < activities.length; j++) {
            if (hasConflict(activities[i], activities[j])) {
                errors.push(
                    `Schedule conflict: ${activities[i].activityNumber} and ${
                        activities[j].activityNumber
                    }`,
                );
            }
        }
    }

    const total = calculateTotal(activities);

    if (total > plan.maxBudgetCents) {
        errors.push(`Budget exceeded: ${formatMoney(total)}`);
    }

    return errors;
}

async function main(): Promise<void> {
    console.log("[VALIDATION] Loading enrollment plan...");

    const plan = await loadActivities();
    const errors = validatePlan(plan);

    if (errors.length > 0) {
        console.error("[VALIDATION] FAILED");

        for (const error of errors) {
            console.error(` - ${error}`);
        }

        process.exitCode = 1;
        return;
    }

    const activities = getEnabledActivities(plan);

    console.table(
        activities.map((activity) => ({
            priority: activity.priority,
            activity: activity.activityNumber,
            start: activity.startDate,
            end: activity.endDate,
            price: formatMoney(activity.expectedPriceCents),
        })),
    );

    console.log("[PLAN] Activities:", activities.length);
    console.log(
        "[PLAN] Expected total:",
        formatMoney(calculateTotal(activities)),
    );

    console.log("[PLAN] Maximum budget:", formatMoney(plan.maxBudgetCents));

    console.log("[PLAN] Partial enrollment:", plan.allowPartialEnrollment);

    console.log("[VALIDATION] PASSED");
}

if (
    process.argv[1] &&
    import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
    main().catch((error) => {
        console.error("[FATAL]", error);
        process.exitCode = 1;
    });
}
