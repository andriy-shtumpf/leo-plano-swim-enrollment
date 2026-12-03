import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";

import { launchBrowser } from "./browser.js";
import { config } from "./config.js";
import { waitForRegistration } from "./scheduler.js";
import { validatePlan } from "./validation.js";
import { enrollAutomatically } from "./enroll.js";

import {
    calculateTotal,
    formatMoney,
    getEnabledActivities,
    loadActivities,
} from "./activities.js";

async function main(): Promise<void> {
    const testMode = process.argv.includes("--test");

    console.log("========================================");
    console.log("   PLANO SWIMMING ENROLLMENT ASSISTANT");
    console.log("========================================");

    console.log("[MODE]", testMode ? "TEST" : "REGISTRATION PREPARATION");

    // 1. Load and validate enrollment plan.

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

    console.log("[VALIDATION] PASSED");

    const activities = getEnabledActivities(plan);

    // 2. Display enrollment plan.

    console.table(
        activities.map((activity) => ({
            priority: activity.priority,
            activity: activity.activityNumber,
            start: activity.startDate,
            time: activity.startTime,
            price: formatMoney(activity.expectedPriceCents),
        })),
    );

    console.log(
        "[PLAN] Expected total:",
        formatMoney(calculateTotal(activities)),
    );

    console.log("[PLAN] Maximum budget:", formatMoney(plan.maxBudgetCents));

    console.log("[PLAN] Partial enrollment:", plan.allowPartialEnrollment);

    // 3. Launch the browser.

    const { context, page } = await launchBrowser();

    const terminal = createInterface({
        input: stdin,
        output: stdout,
    });

    try {
        await page.goto(config.wishListUrl, {
            waitUntil: "domcontentloaded",
        });

        // 4. Prepare authenticated session.

        console.log("\n[PREPARATION]");
        console.log("1. Log in to your account.");
        console.log("2. Open My Wish List.");
        console.log("3. Select your son in Wishes for.");
        console.log("4. Verify the intended activities.");
        console.log("5. Verify your cart is empty.");

        await terminal.question(
            "\nPress ENTER when preparation is complete...",
        );

        // 5. Start countdown.

        const targetTime = testMode
            ? Date.now() + 15_000
            : Date.parse(config.registration.opensAt);

        console.log("[READY] Starting countdown.");

        await waitForRegistration(targetTime);

        // 5a. REFRESH page at opening time to ensure "Enroll Now" is active.
        console.log("[REFRESH] Page refresh at registration open time...");
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.bringToFront();

        // 5b. Brief delay to ensure page is fully loaded.
        await page.waitForTimeout(500);

        // 6. Run automatic enrollment.

        console.log("\n========================================");
        console.log("   SCHEDULED OPENING TIME REACHED");
        console.log("========================================");

        if (testMode) {
            console.log("[TEST] Preparation test completed.");
            console.log("[TEST] No registration submitted.");
            await terminal.question(
                "\nPress ENTER when you want to close Chromium...",
            );
        } else {
            await enrollAutomatically(page);

            await terminal.question(
                "\nPress ENTER when you want to close Chromium...",
            );
        }
    } finally {
        terminal.close();
        await context.close();

        console.log("[INFO] Browser closed.");
    }
}

main().catch((error) => {
    console.error("[FATAL]", error);
    process.exitCode = 1;
});
