import { type Browser, type Page } from "playwright";
import { config } from "./config.js";
import { getEnabledActivities, loadActivities } from "./activities.js";

const PARTICIPANT_NAME = "Leonardo Shtumpf";

/**
 * TURBO MODE: Parallel enrollment in 4 tabs simultaneously
 *
 * Strategy:
 * 1. Open 4 browser tabs with activity detail pages
 * 2. All tabs refresh at 8:00 AM to get "Enroll Now" button
 * 3. User clicks "Enroll Now" on each tab (or we automate it)
 * 4. All 4 enrollment forms fill in parallel
 * 5. All 4 items added to cart simultaneously
 * 6. Single checkout with all 4 activities
 */

async function navigateToActivityDetail(
	page: Page,
	activityId: string,
): Promise<void> {
	const detailUrl = `${config.baseUrl}/activity/search/detail/${activityId}?onlineSiteId=0`;
	await page.goto(detailUrl, { waitUntil: "domcontentloaded" });
}

async function openParallelTabs(
	browser: Browser,
	activityIds: string[],
): Promise<Page[]> {
	const pages: Page[] = [];

	for (const activityId of activityIds) {
		const page = await browser.newPage();
		await navigateToActivityDetail(page, activityId);
		pages.push(page);
		console.log(`[TAB] Opened activity #${activityId}`);
	}

	return pages;
}

async function refreshAllPages(pages: Page[], delayMs: number = 100): Promise<void> {
	console.log("[REFRESH] Refreshing all 4 tabs...");

	for (let i = 0; i < pages.length; i++) {
		const page = pages[i];
		await page.reload({ waitUntil: "domcontentloaded" });
		console.log(`[REFRESH] Tab ${i + 1} refreshed`);

		if (i < pages.length - 1) {
			await page.waitForTimeout(delayMs);
		}
	}
}

async function clickEnrollNowOnPage(page: Page): Promise<boolean> {
	try {
		const enrollButton = page.locator(
			'button:has-text("Enroll Now"), button:has-text("Add to Cart")',
		);

		if ((await enrollButton.count()) === 0) {
			return false;
		}

		await enrollButton.first().click();
		await page.waitForNavigation({ waitUntil: "domcontentloaded" });
		return true;
	} catch {
		return false;
	}
}

async function selectParticipantOnPage(page: Page): Promise<boolean> {
	try {
		const dropdowns = [
			'select[name*="participant"], select[name*="Participant"]',
			'[data-testid="participant-select"]',
			'.participant-dropdown, .participantDropdown',
			'button:has-text("Select participant")',
		];

		let dropdown = null;
		for (const selector of dropdowns) {
			const found = page.locator(selector).first();
			if ((await found.count()) > 0) {
				dropdown = found;
				break;
			}
		}

		if (!dropdown) {
			return true;
		}

		await dropdown.click();
		await page.waitForTimeout(500);

		const optionSelectors = [
			`button:has-text("${PARTICIPANT_NAME}")`,
			`li:has-text("${PARTICIPANT_NAME}")`,
			`option:has-text("${PARTICIPANT_NAME}")`,
			`[role="option"]:has-text("${PARTICIPANT_NAME}")`,
		];

		let option = null;
		for (const selector of optionSelectors) {
			const found = page.locator(selector).first();
			if ((await found.count()) > 0) {
				option = found;
				break;
			}
		}

		if (!option) {
			return false;
		}

		await option.click();
		await page.waitForTimeout(300);
		return true;
	} catch {
		return false;
	}
}

async function addToCartOnPage(page: Page): Promise<boolean> {
	try {
		const addButton = page.locator(
			'button:has-text("Add to cart"), button:has-text("add to cart")',
		);

		if ((await addButton.count()) === 0) {
			return false;
		}

		await addButton.first().click();

		try {
			await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 5000 });
		} catch {
			await page.waitForTimeout(1000);
		}

		return true;
	} catch {
		return false;
	}
}

export async function enrollParallel(pages: Page[]): Promise<void> {
	const plan = await loadActivities();
	const activities = getEnabledActivities(plan);

	console.log("\n========================================");
	console.log("   PARALLEL ENROLLMENT - TURBO MODE");
	console.log("========================================\n");

	if (activities.length !== pages.length) {
		console.warn(
			`[WARNING] Expected ${activities.length} tabs, got ${pages.length}`,
		);
	}

	// Step 1: Enroll on all tabs in parallel
	const enrollPromises = pages.map(async (page, index) => {
		const activity = activities[index];
		console.log(`[TAB ${index + 1}] Starting enrollment for #${activity.activityNumber}...`);

		try {
			// Click Enroll Now
			const enrollOk = await clickEnrollNowOnPage(page);
			if (!enrollOk) {
				console.log(`[TAB ${index + 1}] ✗ Failed to click Enroll Now`);
				return false;
			}

			// Select participant
			const participantOk = await selectParticipantOnPage(page);
			if (!participantOk) {
				console.log(`[TAB ${index + 1}] ✗ Failed to select participant`);
				return false;
			}

			// Add to cart
			const cartOk = await addToCartOnPage(page);
			if (!cartOk) {
				console.log(`[TAB ${index + 1}] ✗ Failed to add to cart`);
				return false;
			}

			console.log(`[TAB ${index + 1}] ✓ Activity #${activity.activityNumber} added to cart`);
			return true;
		} catch (error) {
			console.log(
				`[TAB ${index + 1}] ✗ Error: ${error instanceof Error ? error.message : String(error)}`,
			);
			return false;
		}
	});

	const results = await Promise.all(enrollPromises);

	// Step 2: Summary
	console.log("\n========================================");
	console.log("   PARALLEL ENROLLMENT RESULTS");
	console.log("========================================\n");

	const successCount = results.filter((r) => r).length;
	console.log(`[RESULTS] ${successCount}/${activities.length} activities enrolled`);

	if (successCount === 0) {
		console.log("[ERROR] No activities were enrolled successfully.");
		return;
	}

	// Step 3: Navigate main tab to cart for checkout
	console.log("\n[ACTION] All activities added to cart!");
	console.log("[ACTION] Navigate to shopping cart to review and complete payment.");
}
