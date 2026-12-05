import type { Metadata } from "next";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listAllPlansAdmin } from "@/lib/plans";
import { PlanManager } from "./plan-manager";

export const metadata: Metadata = { title: "Plans" };

export default async function AdminPlansPage() {
  await requireStaffPermission("plans.manage");
  const db = await getDb();
  const plans = await listAllPlansAdmin(db);
  return <PlanManager plans={plans} />;
}
