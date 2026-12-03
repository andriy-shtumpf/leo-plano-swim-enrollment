import { launchBrowser } from "./browser.js";
import { enrollAutomatically } from "./enroll.js";

async function main(): Promise<void> {
	console.log("====================================");
	console.log("  Plano Swimming Enrollment");
	console.log("====================================\n");

	const { context, page } = await launchBrowser();

	try {
		await enrollAutomatically(page);
	} finally {
		await context.close();
		console.log("\n[INFO] Browser closed.");
	}
}

main().catch((error) => {
	console.error("[FATAL]", error);
	process.exitCode = 1;
});
