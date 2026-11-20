import { and, eq, isNotNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { kycDocuments, depositRequests } from "@/db/schema";
import { getSessionStaff, getSessionUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { readDemoDocument, StorageError } from "@/lib/storage";

export const runtime = "nodejs";

/**
 * Serves documents written by the local mock-mode storage sink. The object key
 * must already be recorded on a KYC document or deposit proof, and clients may
 * only read their own records. Staff can read any recorded document.
 */
export async function GET(request: Request) {
  const [staff, user] = await Promise.all([getSessionStaff(), getSessionUser()]);
  if (!staff && !user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const key = searchParams.get("path")?.trim();
  const expires = Number(searchParams.get("expires"));
  if (!key) return NextResponse.json({ error: "Missing document path." }, { status: 400 });
  if (!Number.isFinite(expires) || expires < Math.floor(Date.now() / 1000)) {
    return NextResponse.json({ error: "This demo document link has expired." }, { status: 410 });
  }

  try {
    const db = await getDb();
    let known = false;

    if (user && !staff) {
      const [kycRows, depositRows] = await Promise.all([
        db
          .select({ key: kycDocuments.storageKey })
          .from(kycDocuments)
          .where(and(eq(kycDocuments.userId, user.id), eq(kycDocuments.storageKey, key)))
          .limit(1),
        db
          .select({ key: depositRequests.proofKey })
          .from(depositRequests)
          .where(and(eq(depositRequests.userId, user.id), eq(depositRequests.proofKey, key)))
          .limit(1),
      ]);
      known = kycRows.length > 0 || depositRows.length > 0;
    } else {
      const [kycRows, depositRows] = await Promise.all([
        db
          .select({ key: kycDocuments.storageKey })
          .from(kycDocuments)
          .where(isNotNull(kycDocuments.storageKey)),
        db
          .select({ key: depositRequests.proofKey })
          .from(depositRequests)
          .where(isNotNull(depositRequests.proofKey)),
      ]);
      known =
        kycRows.some((row) => row.key === key) || depositRows.some((row) => row.key === key);
    }

    if (!known) {
      return NextResponse.json({ error: "Unknown document path." }, { status: 404 });
    }

    const document = await readDemoDocument(key);
    return new NextResponse(new Uint8Array(document.data), {
      headers: {
        "Content-Type": document.contentType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof StorageError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    return NextResponse.json({ error: "Could not read the demo document." }, { status: 500 });
  }
}
