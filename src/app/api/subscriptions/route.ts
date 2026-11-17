import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { listUserPlanSubscriptions } from "@/lib/plans";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  try {
    const db = await getDb();
    const subscriptions = await listUserPlanSubscriptions(db, user.id);
    return NextResponse.json({ ok: true, subscriptions });
  } catch (error) {
    console.error("plan subscriptions read failed", error);
    return NextResponse.json({ error: "Could not load your subscriptions." }, { status: 500 });
  }
}
