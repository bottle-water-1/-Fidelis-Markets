import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { and, asc, eq, type SQL } from "drizzle-orm";
import { apiError, enforceStepUp, guardApi, intParam } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { cmsSectionSchema } from "@/lib/validation-extended";
import { cmsSections } from "@/db/schema";

export const runtime = "nodejs";

const publishSchema = z
  .object({
    id: z.string().trim().optional(),
    key: z.string().trim().optional(),
    locale: z.enum(["en", "et"]).default("en"),
    published: z.coerce.boolean(),
  })
  .refine((value) => Boolean(value.id || value.key), {
    message: "Provide a section id or a key",
  });

export async function GET(request: Request) {
  const guard = await guardApi("cms.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const url = new URL(request.url);
    const limit = intParam(url.searchParams.get("limit"), 100, 200);
    const offset = intParam(url.searchParams.get("offset"), 0, 1_000_000);
    const key = url.searchParams.get("key")?.trim();
    const locale = url.searchParams.get("locale")?.trim();

    const conditions: SQL[] = [];
    if (key) conditions.push(eq(cmsSections.key, key));
    if (locale) conditions.push(eq(cmsSections.locale, locale));

    const sections = await db
      .select()
      .from(cmsSections)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(asc(cmsSections.sortOrder), asc(cmsSections.key), asc(cmsSections.locale))
      .limit(limit)
      .offset(offset);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.cms_sections_viewed",
      targetType: "cms_section",
      ip,
      after: { count: sections.length },
    });

    return NextResponse.json({ ok: true, sections, limit, offset });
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

  const parsed = await parseJson(request, cmsSectionSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const input = parsed.data;

  try {
    const existing = await db
      .select()
      .from(cmsSections)
      .where(and(eq(cmsSections.key, input.key), eq(cmsSections.locale, input.locale)))
      .limit(1);
    const id = existing[0]?.id ?? crypto.randomUUID();

    await db
      .insert(cmsSections)
      .values({
        id,
        key: input.key,
        locale: input.locale,
        title: input.title,
        body: input.body,
        sortOrder: input.sortOrder,
        published: input.published,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [cmsSections.key, cmsSections.locale],
        set: {
          title: input.title,
          body: input.body,
          sortOrder: input.sortOrder,
          published: input.published,
          updatedAt: new Date(),
        },
      });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: existing[0] ? "cms_section.updated" : "cms_section.created",
      targetType: "cms_section",
      targetId: id,
      ip,
      before: existing[0] ?? undefined,
      after: input,
    });

    return NextResponse.json({ ok: true, id, section: input });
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
  const { id, key, locale, published } = parsed.data;

  try {
    const where = id
      ? eq(cmsSections.id, id)
      : and(eq(cmsSections.key, key!), eq(cmsSections.locale, locale));
    const [existing] = await db.select().from(cmsSections).where(where).limit(1);
    if (!existing) {
      return NextResponse.json({ ok: false, error: "CMS section not found." }, { status: 404 });
    }

    await db
      .update(cmsSections)
      .set({ published, updatedAt: new Date() })
      .where(eq(cmsSections.id, existing.id));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: published ? "cms_section.published" : "cms_section.unpublished",
      targetType: "cms_section",
      targetId: existing.id,
      ip,
      before: { published: existing.published },
      after: { published },
    });

    return NextResponse.json({ ok: true, id: existing.id, published });
  } catch (error) {
    return apiError(error);
  }
}
