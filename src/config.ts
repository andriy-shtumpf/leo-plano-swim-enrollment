import path from "node:path";

const localAppData = process.env.LOCALAPPDATA;

if (!localAppData) {
    throw new Error("LOCALAPPDATA is not defined.");
}

export const config = {
    baseUrl: "https://anc.apm.activecommunities.com/planoparksandrec",

    activitySearchUrl:
        "https://anc.apm.activecommunities.com/planoparksandrec/activity/search?onlineSiteId=0&activity_select_param=2&activity_keyword=swim&viewMode=list",

    wishListUrl:
        "https://anc.apm.activecommunities.com/planoparksandrec/wishlist?onlineSiteId=0",

    registration: {
        opensAt: "2026-12-05T08:00:00-06:00",
        timezone: "America/Chicago",
    },

    browser: {
        headless: false,
        profilePath: path.join(
            localAppData,
            "PlanoSwimEnrollment",
            "browser-profile",
        ),
        timeout: 30_000,
    },
} as const;
