import { NextResponse } from "next/server";
import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { apiError, enforceStepUp, guardApi, intParam } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { legalDocumentSchema } from "@/lib/validation-extended";
import { legalDocuments } from "@/db/schema";

export const runtime = "nodejs";

const publishSchema = z.object({
  slug: z.string().trim().min(1),
  locale: z.enum(["en", "et"]).default("en"),
  published: z.coerce.boolean(),
});

export async function GET(request: Request) {
  const guard = await guardApi("cms.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 100, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const documents = await db
      .select()
      .from(legalDocuments)
      .orderBy(asc(legalDocuments.slug), asc(legalDocuments.locale))
      .limit(limit)
      .offset(offset);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.legal_documents_viewed",
      targetType: "legal_document",
      ip,
      after: { count: documents.length },
    });

    return NextResponse.json({ ok: true, documents, limit, offset });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  const guard = await guardApi("cms.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, legalDocumentSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const input = parsed.data;

  try {
    const existing = await db
      .select()
      .from(legalDocuments)
      .where(and(eq(legalDocuments.slug, input.slug), eq(legalDocuments.locale, input.locale)))
      .limit(1);

    await db
      .insert(legalDocuments)
      .values({ ...input, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [legalDocuments.slug, legalDocuments.locale],
        set: {
          title: input.title,
          content: input.content,
          version: input.version,
          published: input.published,
          updatedAt: new Date(),
        },
      });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: existing[0] ? "legal_document.updated" : "legal_document.created",
      targetType: "legal_document",
      targetId: `${input.slug}:${input.locale}`,
      ip,
      before: existing[0] ? { version: existing[0].version, published: existing[0].published } : undefined,
      after: { version: input.version, published: input.published },
    });

    return NextResponse.json({ ok: true, document: input });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request) {
  const guard = await guardApi("cms.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const parsed = await parseJson(request, publishSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const { slug, locale, published } = parsed.data;

  try {
    const [existing] = await db
      .select()
      .from(legalDocuments)
      .where(and(eq(legalDocuments.slug, slug), eq(legalDocuments.locale, locale)))
      .limit(1);
    if (!existing) {
      return NextResponse.json({ ok: false, error: "Legal document not found." }, { status: 404 });
    }

    await db
      .update(legalDocuments)
      .set({ published, updatedAt: new Date() })
      .where(and(eq(legalDocuments.slug, slug), eq(legalDocuments.locale, locale)));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: published ? "legal_document.published" : "legal_document.unpublished",
      targetType: "legal_document",
      targetId: `${slug}:${locale}`,
      ip,
      before: { published: existing.published },
      after: { published },
    });

    return NextResponse.json({ ok: true, slug, locale, published });
  } catch (error) {
    return apiError(error);
  }
}
