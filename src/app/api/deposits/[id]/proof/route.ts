import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { DepositError, attachDepositProof, getDepositRequest } from "@/lib/deposits";
import { StorageError, uploadDocument } from "@/lib/storage";

export const runtime = "nodejs";

const PROOF_MIME_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
};
const MAX_PROOF_BYTES = 10 * 1024 * 1024;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const { id } = await context.params;
  const ip = clientIp(request);
  const limit = await rateLimit(`deposit:proof:${user.id}`, 20, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many uploads. Please wait a moment." }, { status: 429 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
  }

  const db = await getDb();

  const existing = await getDepositRequest(db, id);
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: "Deposit request not found." }, { status: 404 });
  }
  if (existing.status !== "pending") {
    return NextResponse.json(
      { error: "This deposit can no longer accept proof of payment." },
      { status: 409 },
    );
  }

  const file = form.get("proof");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Select a proof-of-payment file." }, { status: 400 });
  }
  if (file.size > MAX_PROOF_BYTES) {
    return NextResponse.json({ error: "File must be 10 MB or smaller." }, { status: 400 });
  }
  const extension = PROOF_MIME_EXTENSIONS[file.type];
  if (!extension) {
    return NextResponse.json({ error: "Upload a PDF, PNG, JPEG, WEBP or GIF file." }, { status: 400 });
  }

  try {
    const path = `deposits/${user.id}/${id}/${crypto.randomUUID()}.${extension}`;
    const buffer = await file.arrayBuffer();
    await uploadDocument({ path, data: buffer, contentType: file.type });

    const deposit = await attachDepositProof(db, {
      requestId: id,
      userId: user.id,
      proofKey: path,
      fileName: file.name || `proof.${extension}`,
      mimeType: file.type,
      sizeBytes: file.size,
    });

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "deposit.proof_uploaded",
      targetType: "deposit_request",
      targetId: id,
      ip,
      after: { proofFileName: deposit.proofFileName, mimeType: file.type },
    });

    return NextResponse.json({ ok: true, deposit });
  } catch (error) {
    if (error instanceof DepositError || error instanceof StorageError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("deposit proof upload failed", error);
    return NextResponse.json({ error: "Could not upload proof." }, { status: 500 });
  }
}
