import type { Executor } from "@/db/client";
import { platformStatus } from "@/lib/db";

export type PlatformStatus = "operational" | "degraded" | "maintenance";

export const PLATFORM_PAUSED_MESSAGE =
  "Trading and withdrawals are temporarily paused. Please try again later.";

export class PlatformStatusError extends Error {
  readonly code = "platform_unavailable";
  readonly status = 503;

  constructor(message = PLATFORM_PAUSED_MESSAGE) {
    super(message);
    this.name = "PlatformStatusError";
  }
}

export function isOperationalStatus(status: string) {
  return status === "operational";
}

export function isReadOnlyStatus(status: string) {
  return status === "degraded" || status === "maintenance";
}

export async function getPlatformStatus(exec: Executor): Promise<PlatformStatus> {
  const raw = await platformStatus(exec);
  return isReadOnlyStatus(raw) ? raw : "operational";
}

export async function assertPlatformOperational(exec: Executor) {
  if (!(await isOperationalStatus(await getPlatformStatus(exec)))) {
    throw new PlatformStatusError();
  }
}
