import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { apiError, enforceStepUp, guardApi, intParam } from "@/lib/admin-api";
import { listAllFaqs, upsertFaq } from "@/lib/cms";
import { recordAudit } from "@/lib/audit";
import { faqSchema, parseJson } from "@/lib/validation";
import { faqs } from "@/db/schema";

export const runtime = "nodejs";

const publishSchema = z.object({
  id: z.string().trim().min(1),
  published: z.coerce.boolean(),
});

export async function GET(request: Request) {
  const guard = await guardApi("cms.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const limit = intParam(new URL(request.url).searchParams.get("limit"), 100, 200);
    const offset = intParam(new URL(request.url).searchParams.get("offset"), 0, 1_000_000);
    const all = await listAllFaqs(db);
    const items = all.slice(offset, offset + limit);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.faqs_viewed",
      targetType: "faq",
      ip,
      after: { count: items.length },
    });

    return NextResponse.json({ ok: true, faqs: items, total: all.length, limit, offset });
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

  const parsed = await parseJson(request, faqSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const input = parsed.data;

  try {
    const id = crypto.randomUUID();
    await upsertFaq(db, { id, ...input });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "faq.created",
      targetType: "faq",
      targetId: id,
      ip,
      after: input,
    });

    return NextResponse.json({ ok: true, id, faq: { id, ...input } });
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
  const { id, published } = parsed.data;

  try {
    const [existing] = await db.select().from(faqs).where(eq(faqs.id, id)).limit(1);
    if (!existing) {
      return NextResponse.json({ ok: false, error: "FAQ not found." }, { status: 404 });
    }
    await db.update(faqs).set({ published }).where(eq(faqs.id, id));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: published ? "faq.published" : "faq.unpublished",
      targetType: "faq",
      targetId: id,
      ip,
      before: { published: existing.published },
      after: { published },
    });

    return NextResponse.json({ ok: true, id, published });
  } catch (error) {
    return apiError(error);
  }
}
