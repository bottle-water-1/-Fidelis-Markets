import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { signalPosts } from "@/db/schema";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { listUserBotSubscriptions } from "@/lib/bots";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const productId = new URL(request.url).searchParams.get("productId")?.trim();
  if (!productId) {
    return NextResponse.json({ error: "A productId is required." }, { status: 400 });
  }

  try {
    const db = await getDb();
    const subscriptions = await listUserBotSubscriptions(db, user.id);
    const entitled = subscriptions.some(
      (subscription) =>
        subscription.productId === productId && subscription.status === "active",
    );
    if (!entitled) {
      return NextResponse.json(
        { error: "An active subscription is required to view these signals." },
        { status: 403 },
      );
    }

    const rows = await db
      .select()
      .from(signalPosts)
      .where(eq(signalPosts.productId, productId))
      .orderBy(desc(signalPosts.createdAt))
      .limit(50);

    const posts = rows.map((post) => ({
      id: post.id,
      productId: post.productId,
      symbol: post.symbol,
      direction: post.direction,
      entryPrice: post.entryPrice,
      targetPrice: post.targetPrice,
      stopPrice: post.stopPrice,
      confidencePct: post.confidencePct,
      body: post.body,
      createdAt: post.createdAt.toISOString(),
    }));

    return NextResponse.json({ ok: true, posts });
  } catch (error) {
    console.error("signals read failed", error);
    return NextResponse.json({ error: "Could not load signals." }, { status: 500 });
  }
}
