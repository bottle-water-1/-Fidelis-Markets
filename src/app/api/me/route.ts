import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { userProfiles, users } from "@/db/schema";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { getUserSecurityFlags } from "@/lib/client-2fa";
import { kycStatusForUser } from "@/lib/kyc";
import { userCashBalanceCents } from "@/lib/ledger";
import { findUserById } from "@/lib/users";
import { notify } from "@/lib/notifications";
import { recordAudit } from "@/lib/audit";
import { parseJson } from "@/lib/validation";
import { updateMeSchema } from "@/lib/validation-extended";
import { isLocale } from "@/lib/i18n";
import { clientIp } from "@/lib/rate-limit";
import { withTiming } from "@/lib/logger";

export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const db = await getDb();
  const balanceCents = await userCashBalanceCents(db, user.id);
  const kycStatus = await kycStatusForUser(db, user.id);
  const flags = await getUserSecurityFlags(db, user.id);
  const locale = flags?.locale;

  return NextResponse.json({
    ok: true,
    user,
    balanceCents,
    kycStatus,
    totpEnabled: Boolean(flags?.totpEnabled),
    locale: isLocale(locale) ? locale : "en",
    viewAs: user.viewAs ?? null,
  });
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const parsed = await parseJson(request, updateMeSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  // The shared schema only exposes editable fields, so attempts to change
  // email, username or role are stripped and ignored.
  const { firstName, lastName, displayName, phone, country, locale } = parsed.data;

  const profileUpdate: {
    firstName?: string;
    lastName?: string;
    displayName?: string;
    phone?: string | null;
    country?: string | null;
  } = {};
  if (firstName !== undefined) profileUpdate.firstName = firstName;
  if (lastName !== undefined) profileUpdate.lastName = lastName;
  if (displayName !== undefined) profileUpdate.displayName = displayName;
  if (phone !== undefined) profileUpdate.phone = phone.trim() || null;
  if (country !== undefined) profileUpdate.country = country.trim() || null;

  const db = await getDb();
  const ip = clientIp(request);

  await withTiming("user.profile_updated", { userId: user.id, ip }, async () => {
    if (Object.keys(profileUpdate).length > 0) {
      await db
        .update(userProfiles)
        .set({ ...profileUpdate, updatedAt: new Date() })
        .where(eq(userProfiles.userId, user.id));
    }
    if (locale !== undefined) {
      await db.update(users).set({ locale }).where(eq(users.id, user.id));
    }

    await notify(db, {
      userId: user.id,
      type: "security",
      title: "Profile updated",
      body: "Your account details were changed. Contact support if you did not make this change.",
    });
    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "user.profile_updated",
      targetType: "user",
      targetId: user.id,
      ip,
      after: {
        fields: Object.keys(profileUpdate),
        locale: locale ?? null,
      },
    });
  });

  const updated = await findUserById(db, user.id);
  if (!updated) {
    return NextResponse.json({ error: "Account not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, user: updated });
}
