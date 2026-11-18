import crypto from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { notifications } from "@/db/schema";
import type { Executor } from "@/db/client";

export type NotificationType =
  | "verification"
  | "kyc"
  | "deposit"
  | "withdrawal"
  | "transfer"
  | "trade"
  | "plan"
  | "loan"
  | "referral"
  | "support"
  | "security";

/** Shape consumed by both the header panel and the full notification inbox. */
export type NotificationItem = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
};

/** Creates an in-app notification. Email/SMS delivery is handled by providers. */
export async function notify(
  exec: Executor,
  input: {
    userId: string;
    type: NotificationType;
    title: string;
    body?: string;
  },
): Promise<string> {
  const id = crypto.randomUUID();
  await exec.insert(notifications).values({
    id,
    userId: input.userId,
    type: input.type,
    title: input.title,
    body: input.body ?? "",
  });
  return id;
}

export async function listNotifications(
  exec: Executor,
  userId: string,
  limit = 30,
): Promise<NotificationItem[]> {
  const rows = await exec
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100));
  return rows.map((row) => ({
    id: row.id,
    type: row.type as NotificationType,
    title: row.title,
    body: row.body,
    read: Boolean(row.readAt),
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function unreadNotificationCount(exec: Executor, userId: string): Promise<number> {
  const rows = await exec
    .select({ count: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return Number(rows[0]?.count ?? 0);
}

export async function markNotificationRead(exec: Executor, userId: string, id?: string) {
  const where = id
    ? and(eq(notifications.userId, userId), eq(notifications.id, id))
    : eq(notifications.userId, userId);
  await exec
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(where, isNull(notifications.readAt)));
}
