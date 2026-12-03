import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { config } from "./config.js";

export async function launchBrowser() {
    await mkdir(config.browser.profilePath, {
        recursive: true,
    });

    console.log("[BROWSER] Launching Chromium...");
    console.log("[BROWSER] Profile:", config.browser.profilePath);

    const context = await chromium.launchPersistentContext(
        config.browser.profilePath,
        {
            headless: config.browser.headless,
            viewport: null,
            args: ["--start-maximized"],
        },
    );

    context.setDefaultTimeout(config.browser.timeout);

    const page = context.pages()[0] ?? (await context.newPage());

    console.log("[BROWSER] Browser launched successfully.");

    return { context, page };
}
