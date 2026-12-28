// language: JavaScript (ESM), file: server/services/cleanup.js, runtime: Node.js 20
// 60-day retention cleanup cron + expired links cleanup

import cron from 'node-cron';
import { deleteOldData, deleteExpiredLinks } from './store.js';

/**
 * Cleanup cron start karo.
 * Roz raat 3 baje chalta hai (server time).
 * - RETENTION_DAYS (default 60) se purana data delete
 * - Expired links delete
 */
export function startCleanupCron() {
  const retentionDays = parseInt(process.env.RETENTION_DAYS ?? '60', 10);

  // daily 3:00 AM
  cron.schedule('0 3 * * *', async () => {
    await runCleanup(retentionDays);
  });

  console.log(`[CLEANUP] cron scheduled — daily 3:00 AM, retention ${retentionDays} days`);

  // startup pe ek baar chalao — agar purana data pada hai
  runCleanup(retentionDays).catch((err) =>
    console.error('[CLEANUP] startup run failed:', err.message)
  );
}

/**
 * Cleanup run karo — manual ya cron se.
 */
export async function runCleanup(retentionDays = 60) {
  try {
    const deletedOld = await deleteOldData(retentionDays);
    const deletedExpired = await deleteExpiredLinks();

    console.log(
      `[CLEANUP] done — old: ${deletedOld}, expired: ${deletedExpired}, retention: ${retentionDays}d`
    );

    return { deletedOld, deletedExpired };
  } catch (err) {
    console.error('[CLEANUP] failed:', err.message);
    throw err;
  }
}
