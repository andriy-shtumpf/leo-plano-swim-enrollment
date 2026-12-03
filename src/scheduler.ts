import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { config } from "./config.js";

function formatCountdown(ms: number): string {
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return [hours, minutes, seconds]
        .map((value) => String(value).padStart(2, "0"))
        .join(":");
}

function alert(message: string): void {
    process.stdout.write("\n");
    process.stdout.write("\x07");
    console.log(`[SCHEDULER] ${message}`);
}

export async function waitForRegistration(
    targetTime: number = Date.parse(config.registration.opensAt),
): Promise<void> {
    if (!Number.isFinite(targetTime)) {
        throw new Error("Invalid registration time.");
    }

    const warnings = [
        { ms: 300_000, message: "5 minutes remaining!" },
        { ms: 60_000, message: "1 minute remaining!" },
        { ms: 10_000, message: "10 seconds remaining!" },
    ];

    const initialRemaining = targetTime - Date.now();

    const triggered = new Set<number>(
        warnings
            .filter((warning) => initialRemaining < warning.ms)
            .map((warning) => warning.ms),
    );

    console.log("[SCHEDULER] Registration opening:");

    console.log(
        new Date(targetTime).toLocaleString("en-US", {
            timeZone: config.registration.timezone,
            timeZoneName: "short",
        }),
    );

    while (true) {
        const remaining = targetTime - Date.now();

        if (remaining <= 0) {
            break;
        }

        for (const warning of warnings) {
            if (remaining <= warning.ms && !triggered.has(warning.ms)) {
                triggered.add(warning.ms);
                alert(warning.message);
            }
        }

        process.stdout.write(
            `\r[SCHEDULER] Remaining: ${formatCountdown(remaining)}`,
        );

        await sleep(Math.min(250, remaining));
    }

    alert("REGISTRATION IS OPEN!");
}

async function main(): Promise<void> {
    const testMode = process.argv.includes("--test");

    if (testMode) {
        console.log("[TEST] Starting 15-second countdown.");

        await waitForRegistration(Date.now() + 15_000);
    } else {
        await waitForRegistration();
    }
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
