import { isNotNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { depositRequests, kycDocuments } from "@/db/schema";
import { apiError, guardApi } from "@/lib/admin-api";
import { can } from "@/lib/rbac";
import { recordAudit } from "@/lib/audit";
import { StorageError, signedDocumentUrl, storageConfigured } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const guard = await guardApi("users.read", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;
  if (!can(staff.role, "kyc.review") && !can(staff.role, "deposits.review")) {
    return NextResponse.json({ error: "You do not have permission to view documents." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const path = searchParams.get("path")?.trim();
  if (!path) return NextResponse.json({ error: "Missing document path." }, { status: 400 });

  try {
    // Only sign paths that are actually recorded as an uploaded KYC document or
    // deposit proof. Arbitrary object keys must never be signed on request.
    const [kycKeys, depositKeys] = await Promise.all([
      db
        .select({ key: kycDocuments.storageKey })
        .from(kycDocuments)
        .where(isNotNull(kycDocuments.storageKey)),
      db
        .select({ key: depositRequests.proofKey })
        .from(depositRequests)
        .where(isNotNull(depositRequests.proofKey)),
    ]);
    const knownKeys = new Set<string>();
    for (const row of kycKeys) if (row.key) knownKeys.add(row.key);
    for (const row of depositKeys) if (row.key) knownKeys.add(row.key);
    if (!knownKeys.has(path)) {
      return NextResponse.json({ error: "Unknown document path." }, { status: 400 });
    }

    if (!storageConfigured()) {
      return NextResponse.json(
        { error: "Document storage is not configured in this environment." },
        { status: 503 },
      );
    }

    const url = await signedDocumentUrl(path, 300);
    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "document.signed_url_issued",
      targetType: "storage_object",
      targetId: path,
      ip,
    });

    if (searchParams.get("inline") === "1") {
      // Mock-mode document links are relative; route-handler redirects must be absolute.
      return NextResponse.redirect(new URL(url, request.url));
    }
    return NextResponse.json({ ok: true, url, expiresIn: 300 });
  } catch (error) {
    if (error instanceof StorageError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    return apiError(error);
  }
}
