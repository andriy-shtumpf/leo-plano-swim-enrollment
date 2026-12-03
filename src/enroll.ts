import { type Page } from "playwright";
import { config } from "./config.js";
import { getEnabledActivities, loadActivities } from "./activities.js";

const PARTICIPANT_NAME = "Leonardo Shtumpf";

interface EnrollmentAction {
	activityNumber: string;
	status: "success" | "error" | "already_registered" | "full";
	message: string;
}

async function navigateToActivity(
	page: Page,
	activityNumber: string,
): Promise<void> {
	const detailUrl = `${config.baseUrl}/activity/search/detail/${activityNumber}?onlineSiteId=0`;
	await page.goto(detailUrl, { waitUntil: "domcontentloaded" });
}

async function getActivityAvailability(page: Page): Promise<string> {
	const availableText = await page
		.locator("text=openings remaining")
		.first()
		.textContent()
		.catch(() => null);

	if (!availableText) {
		const fullText = await page.locator("text=Activity is full").count();
		if (fullText > 0) return "full";
		return "unknown";
	}

	return "available";
}

async function clickEnrollNow(page: Page): Promise<void> {
	const enrollButton = page.locator(
		'button:has-text("Enroll Now"), button:has-text("Add to Cart")',
	);
	await enrollButton.first().click();
	await page.waitForNavigation({ waitUntil: "domcontentloaded" });
}

async function selectParticipant(page: Page): Promise<boolean> {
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
		console.log("[INFO] No participant dropdown found (may auto-select)");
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
		console.log(`[ERROR] Participant "${PARTICIPANT_NAME}" not found in dropdown`);
		return false;
	}

	await option.click();
	await page.waitForTimeout(300);

	return true;
}

async function addToCart(page: Page): Promise<boolean> {
	const addButton = page.locator(
		'button:has-text("Add to cart"), button:has-text("add to cart")',
	);

	const count = await addButton.count();
	if (count === 0) {
		console.log("[ERROR] Add to cart button not found");
		return false;
	}

	await addButton.first().click();

	try {
		await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 5000 });
	} catch {
		await page.waitForTimeout(1000);
	}

	return true;
}

async function enrollInActivity(
	page: Page,
	activityNumber: string,
): Promise<EnrollmentAction> {
	try {
		await navigateToActivity(page, activityNumber);

		const availability = await getActivityAvailability(page);

		if (availability === "full") {
			return {
				activityNumber,
				status: "full",
				message: "Activity is full",
			};
		}

		if (availability === "unknown") {
			return {
				activityNumber,
				status: "error",
				message: "Could not determine availability",
			};
		}

		await clickEnrollNow(page);

		const participantOk = await selectParticipant(page);
		if (!participantOk) {
			return {
				activityNumber,
				status: "error",
				message: "Failed to select participant",
			};
		}

		const cartOk = await addToCart(page);
		if (!cartOk) {
			return {
				activityNumber,
				status: "error",
				message: "Failed to add to cart",
			};
		}

		return {
			activityNumber,
			status: "success",
			message: "Successfully added to cart",
		};
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		return {
			activityNumber,
			status: "error",
			message: `Exception: ${message}`,
		};
	}
}

async function acceptWaiver(page: Page): Promise<boolean> {
	const waiverCheckbox = page.locator(
		'input[type="checkbox"][aria-label*="read and agree"], input[type="checkbox"][name*="waiver"]',
	);

	if ((await waiverCheckbox.count()) === 0) {
		return true;
	}

	await waiverCheckbox.first().check();
	return true;
}


export async function enrollAutomatically(page: Page): Promise<void> {
	const plan = await loadActivities();
	const activities = getEnabledActivities(plan);

	console.log("\n========================================");
	console.log("   AUTOMATIC ENROLLMENT STARTING");
	console.log("========================================\n");

	const results: EnrollmentAction[] = [];

	for (const activity of activities) {
		console.log(`[ENROLLING] Activity #${activity.activityNumber}...`);

		const result = await enrollInActivity(page, activity.activityNumber);
		results.push(result);

		console.log(`[${result.status.toUpperCase()}] ${result.message}`);

		if (result.status !== "success") {
			console.log(`[SKIP] Skipping to next activity`);
			await page.waitForTimeout(500);
			continue;
		}

		await page.waitForTimeout(1000);
	}

	console.log("\n========================================");
	console.log("   ENROLLMENT RESULTS");
	console.log("========================================\n");

	const successful = results.filter((r) => r.status === "success");
	const failed = results.filter((r) => r.status === "error");
	const full = results.filter((r) => r.status === "full");

	console.log(`[SUCCESS] ${successful.length}/${activities.length} activities`);
	successful.forEach((r) => console.log(`  ✓ #${r.activityNumber}`));

	if (full.length > 0) {
		console.log(`[FULL] ${full.length} activities`);
		full.forEach((r) => console.log(`  ✗ #${r.activityNumber}`));
	}

	if (failed.length > 0) {
		console.log(`[ERROR] ${failed.length} activities`);
		failed.forEach((r) => console.log(`  ✗ #${r.activityNumber}: ${r.message}`));
	}

	if (successful.length === 0) {
		console.log("\n[WARNING] No activities were successfully enrolled.");
		return;
	}

	console.log("\n========================================");
	console.log("   PROCEEDING TO CHECKOUT");
	console.log("========================================\n");

	await page.goto(config.baseUrl + "/newcart?onlineSiteId=0", {
		waitUntil: "domcontentloaded",
	});

	console.log("[CART] Navigated to shopping cart");
	await page.waitForTimeout(2000);

	console.log("[WAIVER] Accepting waiver...");
	const waiverOk = await acceptWaiver(page);

	if (!waiverOk) {
		console.log("[WARNING] Could not accept waiver automatically");
	}

	console.log("[CHECKOUT] Ready for checkout");
	console.log("[ACTION] Review cart and click 'Check out' to complete payment");
	console.log("[ACTION] Payment must be completed manually for security");
}
