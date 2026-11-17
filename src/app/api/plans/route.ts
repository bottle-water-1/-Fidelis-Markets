import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { listPlans } from "@/lib/plans";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category") || undefined;
  const db = await getDb();
  const plans = await listPlans(db, { category: category || undefined, activeOnly: true });
  return NextResponse.json({ ok: true, plans });
}
