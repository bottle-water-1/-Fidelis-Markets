import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { getCurrentKycApplication, kycStatusForUser } from "@/lib/kyc";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const db = await getDb();
  const status = await kycStatusForUser(db, user.id);
  const application = await getCurrentKycApplication(db, user.id);

  // Return review metadata only: no storage keys or internal file details.
  const visibleApplication = application
    ? {
        ...application,
        documents: application.documents.map((document) => ({
          type: document.kind,
          side: document.side,
          // Documents inherit the review state of their parent application.
          status: application.status,
          uploadedAt: document.uploadedAt,
        })),
      }
    : null;

  return NextResponse.json({ ok: true, status, application: visibleApplication });
}
