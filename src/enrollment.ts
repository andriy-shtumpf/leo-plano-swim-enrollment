import { getEnabledActivities, type EnrollmentPlan } from "./activities.js";

import { validatePlan } from "./validation.js";

export type Availability =
    | "available"
    | "full"
    | "closed"
    | "ineligible"
    | "already_registered";

export interface ActivityQuote {
    availability: Availability;
    priceCents: number;
}

export interface EnrollmentResult {
    activityNumber: string;
    status: "selected" | "skipped";
    reason: string;
    priceCents: number;
}

export interface EnrollmentSummary {
    results: EnrollmentResult[];
    totalCents: number;
    remainingBudgetCents: number;
    readyForCheckout: boolean;
}

export function evaluateEnrollment(
    plan: EnrollmentPlan,
    quotes: Record<string, ActivityQuote>,
): EnrollmentSummary {
    const errors = validatePlan(plan);

    if (errors.length > 0) {
        throw new Error(errors.join("; "));
    }

    const activities = getEnabledActivities(plan);

    const results: EnrollmentResult[] = [];

    let totalCents = 0;

    for (const activity of activities) {
        const id = activity.activityNumber;
        const quote = quotes[id];

        let reason = "";

        if (!quote) {
            reason = "Availability not verified";
        } else if (quote.availability !== "available") {
            reason = quote.availability;
        } else if (
            !Number.isSafeInteger(quote.priceCents) ||
            quote.priceCents < 0
        ) {
            reason = "Invalid price";
        } else if (totalCents + quote.priceCents > plan.maxBudgetCents) {
            reason = "Budget exceeded";
        }

        if (reason) {
            results.push({
                activityNumber: id,
                status: "skipped",
                reason,
                priceCents: 0,
            });

            continue;
        }

        totalCents += quote.priceCents;

        results.push({
            activityNumber: id,
            status: "selected",
            reason: "Available within budget",
            priceCents: quote.priceCents,
        });
    }

    const selected = results.filter((result) => result.status === "selected");

    const unresolved = results.filter(
        (result) =>
            result.status === "skipped" &&
            result.reason !== "already_registered",
    );

    const readyForCheckout =
        selected.length > 0 &&
        (plan.allowPartialEnrollment || unresolved.length === 0);

    return {
        results,
        totalCents,
        remainingBudgetCents: plan.maxBudgetCents - totalCents,
        readyForCheckout,
    };
}
