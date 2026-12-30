import cron from "node-cron";
import { expireRequests } from "../modules/v1/module/matchingModule.js";

// Scheduled jobs, added after deployment (e.g. deleting old rows from otp_codes to keep the database small).
// One line per job (node-cron syntax: minute hour day month weekday), e.g. every day at 3 AM:
//   cron.schedule("0 3 * * *", deleteOldOtps);
const startCronJobs = () => {
    // Every night at 2 AM: requests nobody answered in constant.MATCHING.REQUEST_DAYS become expired
    // (the request APIs also expire a user's own requests when they are read)
    cron.schedule("0 2 * * *", () => {
        expireRequests().catch((error) => console.error("cron: expiring requests failed:", error.message));
    });

    // Keep awake: Render's free plan puts the service to sleep after 15 minutes without a request from outside, and
    // waking takes about 30 s (the first API calls then fail with 502). Every 5 minutes the server calls its own
    // public /health (through Render, so it counts as a visitor). Only on Render: RENDER_EXTERNAL_URL is set there,
    // KEEP_AWAKE_URL overrides it. It can't wake a service that is already asleep; that takes one outside request
    const keepAwakeUrl = (process.env.KEEP_AWAKE_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/+$/, "");
    if (keepAwakeUrl) {
        cron.schedule("*/5 * * * *", () => {
            fetch(`${keepAwakeUrl}/health`, { cache: "no-store", signal: AbortSignal.timeout(20_000) })
                .catch((error) => console.error("cron: keep-awake ping failed:", error.message));
        });
        console.log(`✓ Keep-awake ping every 5 minutes: ${keepAwakeUrl}/health`);
    }
};

export default startCronJobs;
