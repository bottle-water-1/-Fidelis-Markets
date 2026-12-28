import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { assertPlatformOperational, PlatformStatusError } from "@/lib/platform-status";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { kycApplicationSchema } from "@/lib/validation";
import {
  KycError,
  getCurrentKycApplication,
  submitKycApplication,
  type KycDocumentInput,
} from "@/lib/kyc";
import { StorageError, storageConfigured, uploadDocument } from "@/lib/storage";

export const runtime = "nodejs";

const DOCUMENT_MIME_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "application/pdf": "pdf",
};
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const db = await getDb();
  const application = await getCurrentKycApplication(db, user.id);
  const status = application?.status ?? "not_started";

  return NextResponse.json({ ok: true, status, application });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const ip = clientIp(request);
  const limit = await rateLimit(`kyc:submit:${user.id}`, 6, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many submission attempts. Please wait before trying again." },
      { status: 429 },
    );
  }

  const db = await getDb();
  try {
    await assertPlatformOperational(db);
  } catch (error) {
    if (error instanceof PlatformStatusError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    throw error;
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form submission." }, { status: 400 });
  }

  const raw: Record<string, unknown> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") raw[key] = value;
  }
  if (raw.confirmAccuracy === "on" || raw.confirmAccuracy === "true") {
    raw.confirmAccuracy = true;
  }

  const parsed = kycApplicationSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid application data." },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const front = form.get("documentFront");
  const back = form.get("documentBack");
  const isPassport = data.documentType === "passport";

  const files: { file: File; side: "front" | "back" | "single" }[] = [];
  if (front instanceof File && front.size > 0) {
    files.push({ file: front, side: isPassport ? "single" : "front" });
  }
  if (!isPassport && back instanceof File && back.size > 0) {
    files.push({ file: back, side: "back" });
  }

  if (files.length === 0) {
    return NextResponse.json(
      { error: "Upload a clear image or PDF of your identity document." },
      { status: 400 },
    );
  }
  if (!isPassport && files.length < 2) {
    return NextResponse.json(
      { error: "Upload both the front and back of your identity document." },
      { status: 400 },
    );
  }

  for (const { file } of files) {
    if (file.size > MAX_DOCUMENT_BYTES) {
      return NextResponse.json({ error: "Each file must be 10 MB or smaller." }, { status: 400 });
    }
    if (!DOCUMENT_MIME_EXTENSIONS[file.type]) {
      return NextResponse.json(
        { error: "Upload PDF, PNG or JPEG files only." },
        { status: 400 },
      );
    }
  }

  const current = await getCurrentKycApplication(db, user.id);
  if (current?.status === "approved") {
    return NextResponse.json({ error: "Your identity is already verified." }, { status: 409 });
  }
  if (current?.status === "submitted" || current?.status === "in_review") {
    return NextResponse.json(
      { error: "Your application is already with our compliance team." },
      { status: 409 },
    );
  }

  if (!storageConfigured()) {
    return NextResponse.json(
      { error: "Supabase Storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY." },
      { status: 400 },
    );
  }

  const applicationId = crypto.randomUUID();
  const documents: KycDocumentInput[] = [];

  try {
    const uploaded = await Promise.all(
      files.map(async ({ file, side }) => {
        const extension = DOCUMENT_MIME_EXTENSIONS[file.type]!;
        const path = `kyc/${user.id}/${applicationId}/${side}-${crypto.randomUUID()}.${extension}`;
        const buffer = await file.arrayBuffer();
        await uploadDocument({ path, data: buffer, contentType: file.type });
        return {
          kind: data.documentType,
          side,
          storageKey: path,
          fileName: file.name || `${data.documentType}-${side}.${extension}`,
          mimeType: file.type,
          sizeBytes: file.size,
        };
      }),
    );
    documents.push(...uploaded);

    const application = await submitKycApplication(db, {
      userId: user.id,
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone,
        dob: data.dob,
        addressLine1: data.addressLine1,
        addressLine2: data.addressLine2 || null,
        city: data.city,
        state: data.state || null,
        country: data.country,
        nationality: data.nationality,
        documentType: data.documentType,
        socialHandle: data.socialHandle || null,
      },
      documents,
    });

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "kyc.submitted",
      targetType: "kyc_application",
      targetId: application.id,
      ip,
      after: { status: application.status, documentType: application.documentType },
    });

    return NextResponse.json({ ok: true, application }, { status: 201 });
  } catch (error) {
    if (error instanceof KycError) {
      const status =
        error.code === "already_approved" || error.code === "already_submitted" ? 409 : 400;
      return NextResponse.json({ error: error.message, code: error.code }, { status });
    }
    if (error instanceof StorageError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("kyc submit failed", error);
    return NextResponse.json({ error: "Could not submit your application." }, { status: 500 });
  }
}
