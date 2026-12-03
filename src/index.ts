import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";

import { launchBrowser } from "./browser.js";
import { config } from "./config.js";

async function main() {
    console.log("====================================");
    console.log("  Plano Swimming Enrollment");
    console.log("====================================");

    console.log(
        "[INFO] Registration:",
        new Date(config.registration.opensAt).toLocaleString("en-US", {
            timeZone: config.registration.timezone,
        }),
    );

    const { context, page } = await launchBrowser();

    const terminal = createInterface({
        input: stdin,
        output: stdout,
    });

    try {
        await page.goto(config.activitySearchUrl, {
            waitUntil: "domcontentloaded",
        });

        console.log("[INFO] Website opened.");
        console.log("[ACTION] Log in manually in Chromium.");
        console.log("[ACTION] Verify your account.");

        await terminal.question(
            "\nPress ENTER here to close the browser safely...",
        );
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
