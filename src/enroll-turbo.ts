import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";

import { launchBrowser } from "./browser.js";
import { config } from "./config.js";
import { waitForRegistration } from "./scheduler.js";
import { validatePlan } from "./validation.js";
import { enrollParallel } from "./parallel-enroll.js";

import {
	calculateTotal,
	formatMoney,
	getEnabledActivities,
	loadActivities,
} from "./activities.js";

/**
 * TURBO ENROLLMENT MODE
 *
 * Opens 4 browser tabs simultaneously and enrolls in all 4 activities
 * in parallel for maximum speed at registration open time.
 *
 * Usage: npm run enroll:turbo
 */

async function main(): Promise<void> {
	const testMode = process.argv.includes("--test");

	console.log("========================================");
	console.log("   TURBO ENROLLMENT MODE (4 TABS)");
	console.log("========================================");

	console.log("[MODE]", testMode ? "TEST" : "TURBO REGISTRATION");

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

	// 3. Launch browser and open 4 tabs.

	const { context, page: mainPage } = await launchBrowser();

	const terminal = createInterface({
		input: stdin,
		output: stdout,
	});

	const pages = [mainPage];

	try {
		// 4. Open 4 tabs with activity detail pages (using first tab + 3 new).

		console.log("\n[TURBO] Opening 4 browser tabs...");

		// First tab: navigate main page to first activity
		const firstActivity = activities[0];
		const firstUrl = `${config.baseUrl}/activity/search/detail/${firstActivity.activityNumber}?onlineSiteId=0`;
		await mainPage.goto(firstUrl, { waitUntil: "domcontentloaded" });
		console.log(`  Tab 1: Activity #${firstActivity.activityNumber}`);

		// Remaining 3 tabs: create new pages
		for (let i = 1; i < activities.length; i++) {
			const activity = activities[i];
			const page = await context.newPage();
			const detailUrl = `${config.baseUrl}/activity/search/detail/${activity.activityNumber}?onlineSiteId=0`;
			await page.goto(detailUrl, { waitUntil: "domcontentloaded" });
			pages.push(page);
			console.log(`  Tab ${pages.length}: Activity #${activity.activityNumber}`);
		}

		// 5. User login and preparation.

		console.log("\n[PREPARATION]");
		console.log("1. Log in to your account (use any tab).");
		console.log("2. Verify all 4 activity tabs are loaded.");
		console.log("3. Each tab should show the activity detail page.");
		console.log("4. Wait for countdown - automation will start at 8:00 AM.");

		await terminal.question(
			"\nPress ENTER when preparation is complete...",
		);

		// 6. Start countdown.

		const targetTime = testMode
			? Date.now() + 15_000
			: Date.parse(config.registration.opensAt);

		console.log("[READY] Starting countdown to registration open...");

		await waitForRegistration(targetTime);

		// 6a. REFRESH all 4 tabs at opening time.
		console.log("\n[TURBO] Refreshing all 4 tabs at registration open time...");

		for (let i = 0; i < pages.length; i++) {
			const page = pages[i];
			await page.reload({ waitUntil: "domcontentloaded" });
			console.log(`  Refreshed tab ${i + 1}`);
			if (i < pages.length - 1) {
				await page.waitForTimeout(100);
			}
		}

		// 7. Run parallel enrollment.

		console.log("\n========================================");
		console.log("   REGISTRATION OPEN - TURBO ENROLLMENT");
		console.log("========================================");

		if (testMode) {
			console.log("[TEST] Turbo mode test completed.");
			console.log("[TEST] No registration submitted.");
			await terminal.question(
				"\nPress ENTER when you want to close Chromium...",
			);
		} else {
			await enrollParallel(pages);

			console.log("\n[NEXT] Bring main window to front and complete checkout.");
			console.log("[NEXT] Review cart total and enter payment CVV.");

			await terminal.question(
				"\nPress ENTER when you want to close Chromium...",
			);
		}
	} finally {
		// Close all tabs.
		for (const page of pages) {
			await page.close();
		}

		await context.close();

		console.log("[INFO] Browser closed.");
	}
}

main().catch((error) => {
	console.error("[FATAL]", error);
	process.exitCode = 1;
});
