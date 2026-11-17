import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { listCopyLeaders } from "@/lib/copy-trading";

export const runtime = "nodejs";

export async function GET() {
  const db = await getDb();
  const leaders = await listCopyLeaders(db, "approved");
  return NextResponse.json({ ok: true, leaders });
}
