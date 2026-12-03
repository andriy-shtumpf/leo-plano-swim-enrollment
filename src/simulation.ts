import assert from "node:assert/strict";

import {
    calculateTotal,
    formatMoney,
    getEnabledActivities,
    loadActivities,
} from "./activities.js";

import { evaluateEnrollment, type ActivityQuote } from "./enrollment.js";

async function main(): Promise<void> {
    const plan = await loadActivities();
    const activities = getEnabledActivities(plan);

    const expectedTotal = calculateTotal(activities);

    const first = activities[0];
    const second = activities[1];

    if (!first || !second) {
        throw new Error("Simulation requires at least two activities.");
    }

    function createQuotes(): Record<string, ActivityQuote> {
        return Object.fromEntries(
            activities.map((activity) => [
                activity.activityNumber,
                {
                    availability: "available",
                    priceCents: activity.expectedPriceCents,
                },
            ]),
        );
    }

    // Scenario 1: All activities available.

    {
        const result = evaluateEnrollment(plan, createQuotes());

        assert.equal(result.totalCents, expectedTotal);

        assert.equal(result.readyForCheckout, true);

        console.log(
            "[PASS] All activities available:",
            formatMoney(result.totalCents),
        );
    }

    // Scenario 2: One activity is full.

    {
        const quotes = createQuotes();

        quotes[first.activityNumber].availability = "full";

        const result = evaluateEnrollment(
            { ...plan, allowPartialEnrollment: true },
            quotes,
        );

        assert.equal(
            result.totalCents,
            expectedTotal - first.expectedPriceCents,
        );

        assert.equal(result.readyForCheckout, true);

        console.log(
            "[PASS] Full activity skipped:",
            formatMoney(result.totalCents),
        );
    }

    // Scenario 3: Unexpected price increase.

    {
        const quotes = createQuotes();

        quotes[second.activityNumber].priceCents = plan.maxBudgetCents + 1;

        const result = evaluateEnrollment(plan, quotes);

        assert.equal(
            result.results.find(
                (item) => item.activityNumber === second.activityNumber,
            )?.reason,
            "Budget exceeded",
        );

        assert.ok(result.totalCents <= plan.maxBudgetCents);

        console.log("[PASS] Budget protection");
    }

    // Scenario 4: Existing registration.

    {
        const quotes = createQuotes();

        quotes[first.activityNumber].availability = "already_registered";

        const result = evaluateEnrollment(plan, quotes);

        assert.equal(
            result.results.find(
                (item) => item.activityNumber === first.activityNumber,
            )?.status,
            "skipped",
        );

        console.log("[PASS] Existing registration skipped");
    }

    // Scenario 5: Participant is ineligible.

    {
        const quotes = createQuotes();

        quotes[first.activityNumber].availability = "ineligible";

        const result = evaluateEnrollment(plan, quotes);

        assert.equal(
            result.results.find(
                (item) => item.activityNumber === first.activityNumber,
            )?.reason,
            "ineligible",
        );

        console.log("[PASS] Eligibility protection");
    }

    // Scenario 6: Partial enrollment disabled.

    {
        const quotes = createQuotes();

        quotes[first.activityNumber].availability = "full";

        const result = evaluateEnrollment(
            { ...plan, allowPartialEnrollment: false },
            quotes,
        );

        assert.equal(result.readyForCheckout, false);

        console.log("[PASS] All-or-nothing policy");
    }

    // Scenario 7: Everything is unavailable.

    {
        const quotes = createQuotes();

        for (const quote of Object.values(quotes)) {
            quote.availability = "full";
        }

        const result = evaluateEnrollment(plan, quotes);

        assert.equal(result.totalCents, 0);
        assert.equal(result.readyForCheckout, false);

        console.log("[PASS] Empty checkout prevented");
    }

    // Scenario 8: Availability cannot be verified.

    {
        const quotes = createQuotes();

        delete quotes[first.activityNumber];

        const result = evaluateEnrollment(plan, quotes);

        assert.equal(
            result.results.find(
                (item) => item.activityNumber === first.activityNumber,
            )?.reason,
            "Availability not verified",
        );

        console.log("[PASS] Unknown availability skipped");
    }

    console.log("");
    console.log("================================");
    console.log(" ALL 8 SIMULATION TESTS PASSED");
    console.log("================================");
    console.log("No website requests were made.");
    console.log("No payments were submitted.");
}

main().catch((error) => {
    console.error("[SIMULATION FAILED]", error);
    process.exitCode = 1;
});
