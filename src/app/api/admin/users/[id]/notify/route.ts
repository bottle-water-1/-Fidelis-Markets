import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { SecurityError } from "@/lib/hardening";
import { notificationProvider } from "@/lib/providers";
import { findUserById } from "@/lib/users";
import { firstIssue } from "@/lib/validation";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

const schema = z.object({
  channel: z.enum(["in_app", "email"]).default("in_app"),
  title: z.string().trim().min(3, "Enter a subject of at least 3 characters").max(140),
  body: z.string().trim().min(3, "Enter a message of at least 3 characters").max(2000),
});

/** Sends a demo dashboard notification or logs an email through the dev sink. */
export async function POST(request: Request, context: Context) {
  const guard = await guardApi("users.write", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: firstIssue(parsed.error) }, { status: 400 });
  }

  try {
    const user = await findUserById(db, id);
    if (!user) throw new SecurityError("not_found", "User not found.");

    const { channel, title, body: message } = parsed.data;
    await notificationProvider(db).send({
      userId: id,
      type: channel === "email" ? "support" : "security",
      title: channel === "email" ? `Email: ${title}` : title,
      body: message,
      channel,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: channel === "email" ? "admin.user_email_queued" : "admin.user_notified",
      targetType: "user",
      targetId: id,
      ip,
      after: { channel, title, body: message },
    });

    return NextResponse.json({
      ok: true,
      channel,
      message:
        channel === "email"
          ? "Demo email recorded in the notification sink. No external email was sent."
          : "Dashboard notification created.",
    });
  } catch (error) {
    return apiError(error);
  }
}
