import type { Executor } from "@/db/client";
import { config } from "@/lib/config";
import { isDemoMode } from "@/lib/db";

/**
 * True only when both the runtime mode and the stored site setting allow demo
 * secrets to be shown. Live deployments never expose tokens or codes in API
 * responses, even if an old demo setting remains in the database.
 */
export async function canExposeDemoSecrets(exec: Executor): Promise<boolean> {
  if (!config.demoSinkEnabled) return false;
  return isDemoMode(exec);
}
