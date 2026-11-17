import crypto from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { copyLeaders, copySubscriptions } from "@/db/schema";
import type { Db, Executor } from "@/db/client";

export async function listCopyLeaders(exec: Executor, status: string = "approved") {
  const rows = await exec.select().from(copyLeaders).where(eq(copyLeaders.status, status as any)).orderBy(desc(copyLeaders.followers));
  return rows.map((r) => ({
    id: r.id, name: r.name, bio: r.bio, strategy: r.strategy, riskLevel: r.riskLevel,
    minAllocationCents: Number(r.minAllocationCents), performancePct: r.performancePct,
    winRatePct: r.winRatePct, followers: r.followers, status: r.status,
  }));
}

export async function listAllCopyLeaders(exec: Executor) {
  return exec.select().from(copyLeaders).orderBy(desc(copyLeaders.createdAt));
}

export async function subscribeToLeader(db: Db, input: { userId: string; leaderId: string; allocationCents: number }) {
  const [leader] = await db.select().from(copyLeaders).where(eq(copyLeaders.id, input.leaderId)).limit(1);
  if (!leader || leader.status !== "approved") throw new Error("Copy leader not available.");
  if (input.allocationCents < Number(leader.minAllocationCents)) throw new Error("Allocation is below the leader minimum.");
  const id = crypto.randomUUID();
  await db.insert(copySubscriptions).values({
    id, userId: input.userId, leaderId: input.leaderId, allocationCents: input.allocationCents, status: "active",
  });
  await db.update(copyLeaders).set({ followers: sql`${copyLeaders.followers} + 1` }).where(eq(copyLeaders.id, input.leaderId));
  return id;
}

export async function listUserCopySubscriptions(exec: Executor, userId: string) {
  const rows = await exec
    .select({ sub: copySubscriptions, leaderName: copyLeaders.name, riskLevel: copyLeaders.riskLevel, performancePct: copyLeaders.performancePct })
    .from(copySubscriptions)
    .leftJoin(copyLeaders, eq(copyLeaders.id, copySubscriptions.leaderId))
    .where(eq(copySubscriptions.userId, userId))
    .orderBy(desc(copySubscriptions.startedAt));
  return rows.map((r) => ({
    id: r.sub.id, leaderId: r.sub.leaderId, leaderName: r.leaderName, riskLevel: r.riskLevel,
    performancePct: r.performancePct, allocationCents: Number(r.sub.allocationCents),
    status: r.sub.status, startedAt: r.sub.startedAt.toISOString(),
  }));
}

export async function stopCopySubscription(db: Db, userId: string, subId: string) {
  await db.update(copySubscriptions).set({ status: "stopped", stoppedAt: new Date() })
    .where(and(eq(copySubscriptions.id, subId), eq(copySubscriptions.userId, userId), eq(copySubscriptions.status, "active")));
}
