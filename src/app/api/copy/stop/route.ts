import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { copySubscriptions, copyLeaders } from "@/db/schema";
import { getDb, type Executor } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { recordAudit } from "@/lib/audit";
import { ensurePlatformAccount, ensureUserAccount, postTransaction } from "@/lib/ledger";
import { parseJson } from "@/lib/validation";
import { z } from "zod";

export const runtime = "nodejs";

const schema = z.object({ subscriptionId: z.string().uuid() });

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const limit = await rateLimit(`copy:stop:${user.id}`, 20, 10 * 60 * 1000);
  if (!limit.ok) return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });

  const parsed = await parseJson(request, schema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const db = await getDb();
    const [row] = await db
      .select({ sub: copySubscriptions, leaderName: copyLeaders.name })
      .from(copySubscriptions)
      .leftJoin(copyLeaders, eq(copyLeaders.id, copySubscriptions.leaderId))
      .where(and(eq(copySubscriptions.id, parsed.data.subscriptionId), eq(copySubscriptions.userId, user.id)))
      .limit(1);
    if (!row) return NextResponse.json({ error: "Subscription not found." }, { status: 404 });
    if (row.sub.status !== "active") return NextResponse.json({ error: "This subscription is not active." }, { status: 409 });

    const amountCents = Number(row.sub.allocationCents ?? 0);
    const now = new Date();
    await db.transaction(async (tx) => {
      if (amountCents > 0) {
        const cash = await ensureUserAccount(tx as unknown as Executor, user.id, "cash");
        const locked = await ensurePlatformAccount(tx as unknown as Executor, "locked");
        await postTransaction(tx as unknown as Executor, {
          type: "copy_principal_release",
          idempotencyKey: `copy:principal:${row.sub.id}`,
          reference: `COPY-RETURN-${row.sub.id.slice(0, 8).toUpperCase()}`,
          memo: `${row.leaderName ?? "Copy leader"} allocation returned`,
          createdBy: user.id,
          entries: [
            { accountId: locked, direction: "debit", amountCents },
            { accountId: cash, direction: "credit", amountCents },
          ],
        });
      }
      await tx
        .update(copySubscriptions)
        .set({ status: "stopped", stoppedAt: now })
        .where(and(eq(copySubscriptions.id, row.sub.id), eq(copySubscriptions.userId, user.id), eq(copySubscriptions.status, "active")));
    });

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "copy.stopped",
      targetType: "copy_subscription",
      targetId: row.sub.id,
      ip: clientIp(request),
      after: { amountCents },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("copy stop failed", error);
    return NextResponse.json({ error: "Could not stop this subscription." }, { status: 500 });
  }
}
