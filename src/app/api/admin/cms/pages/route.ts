import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { apiError, enforceStepUp, guardApi, intParam } from "@/lib/admin-api";
import { listCmsPages, upsertCmsPage } from "@/lib/cms";
import { recordAudit } from "@/lib/audit";
import { cmsPageSchema, parseJson } from "@/lib/validation";
import { cmsPages } from "@/db/schema";

export const runtime = "nodejs";

const publishSchema = z.object({
  slug: z.string().trim().min(1),
  published: z.coerce.boolean(),
});

export async function GET(request: Request) {
  const guard = await guardApi("cms.manage", request);
  if (!guard.ok) return guard.response;
  const { db, staff, ip } = guard;

  try {
    const limit = intParam(new URL(request.url).searchParams.get("limit"), 100, 200);
    const offset = intParam(new URL(request.url).searchParams.get("offset"), 0, 1_000_000);
    const all = await listCmsPages(db);
    const pages = all.slice(offset, offset + limit);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.cms_pages_viewed",
      targetType: "cms_page",
      ip,
      after: { count: pages.length },
    });

    return NextResponse.json({ ok: true, pages, total: all.length, limit, offset });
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

  const parsed = await parseJson(request, cmsPageSchema);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const input = parsed.data;

  try {
    const [existing] = await db.select().from(cmsPages).where(eq(cmsPages.slug, input.slug)).limit(1);
    await upsertCmsPage(db, input);

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: existing ? "cms_page.updated" : "cms_page.created",
      targetType: "cms_page",
      targetId: input.slug,
      ip,
      before: existing ? { published: existing.published, title: existing.title } : undefined,
      after: { title: input.title, published: input.published },
    });

    return NextResponse.json({ ok: true, page: input });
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
  const { slug, published } = parsed.data;

  try {
    const [existing] = await db.select().from(cmsPages).where(eq(cmsPages.slug, slug)).limit(1);
    if (!existing) {
      return NextResponse.json({ ok: false, error: "CMS page not found." }, { status: 404 });
    }
    await db.update(cmsPages).set({ published, updatedAt: new Date() }).where(eq(cmsPages.slug, slug));

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: published ? "cms_page.published" : "cms_page.unpublished",
      targetType: "cms_page",
      targetId: slug,
      ip,
      before: { published: existing.published },
      after: { published },
    });

    return NextResponse.json({ ok: true, slug, published });
  } catch (error) {
    return apiError(error);
  }
}
