import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { parseJson, registerSchema } from "@/lib/validation";
import { hashPassword } from "@/lib/auth/password";
import { createUser, findUserByEmail } from "@/lib/users";
import { attributeReferral, findReferrerByCode } from "@/lib/referrals";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { logger, withTiming } from "@/lib/logger";
import { notify } from "@/lib/notifications";
import { BRAND } from "@/lib/brand";

export const runtime = "nodejs";

/** Registration additionally accepts an optional referral code. */
const registrationSchema = registerSchema.extend({
  ref: z.string().trim().max(40).optional(),
});

export async function POST(request: Request) {
  const ip = clientIp(request);
  const limit = await rateLimit(`register:${ip}`, 8, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Please try again later." },
      { status: 429 },
    );
  }

  const parsed = await parseJson(request, registrationSchema);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { firstName, lastName, email, password, country, ref } = parsed.data;
  const db = await getDb();

  if (await findUserByEmail(db, email)) {
    return NextResponse.json(
      { error: "An account with this email already exists. Try signing in." },
      { status: 409 },
    );
  }

  try {
    const result = await withTiming("auth.register", { email, ip }, async () => {
      const passwordHash = await hashPassword(password);
      // Signup no longer sends the client through an email-verification step.
      const user = await createUser(db, {
        firstName,
        lastName,
        email,
        passwordHash,
        country,
        status: "active",
        locale: "en",
      });

      if (ref) {
        try {
          const referrerId = await findReferrerByCode(db, ref);
          if (referrerId && referrerId !== user.id) {
            await attributeReferral(db, referrerId, user.id);
            await recordAudit(db, {
              actorType: "user",
              actorId: user.id,
              actorEmail: user.email,
              action: "referral.attributed",
              targetType: "user",
              targetId: referrerId,
              ip,
              after: { refereeId: user.id, code: ref },
            });

            try {
              const { users } = await import("@/db/schema");
              const { eq } = await import("drizzle-orm");
              const [refUser] = await db.select({ email: users.email }).from(users).where(eq(users.id, referrerId)).limit(1);
              if (refUser?.email) {
                await notify(db, {
                  userId: referrerId,
                  type: "referral",
                  title: "New referral sign-up",
                  body: `${user.email} registered using your referral link.`,
                }, {
                  email: {
                    to: refUser.email,
                    subject: "You have a new referral",
                    text: `Good news — a new user (${user.email}) just created a ${BRAND.name} account using your referral link.`,
                  },
                });
              }
            } catch {
              // best-effort
            }
          }
        } catch (error) {
          // Attribution is best-effort: a bad or unknown code must not block signup.
          logger.warn("auth.register.referral_failed", {
            userId: user.id,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      // Welcome notification/email (best-effort).
      try {
        await notify(db, {
          userId: user.id,
          type: "security",
          title: "Welcome to " + BRAND.name,
          body: "Your account has been created. You can sign in and complete verification when ready.",
        }, {
          email: {
            to: user.email,
            subject: "Welcome to " + BRAND.name,
            text: `Welcome to ${BRAND.name}.\n\nYour account has been created successfully. You can now sign in to your dashboard.\n\nIf you did not create this account, please contact support.`,
          },
        });
      } catch {
        // best-effort
      }

      await recordAudit(db, {
        actorType: "user",
        actorId: user.id,
        actorEmail: user.email,
        action: "user.registered",
        targetType: "user",
        targetId: user.id,
        ip,
        after: { email: user.email, status: user.status },
      });

      return { user };
    });

    // The account is active immediately; the client is sent to sign in.
    return NextResponse.json(
      {
        ok: true,
        user: {
          id: result.user.id,
          email: result.user.email,
          displayName: result.user.displayName,
          status: result.user.status,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    logger.error("auth.register.failed", {
      email,
      error: error instanceof Error ? error.message : String(error),
    });
    return NextResponse.json(
      { error: "We could not create your account. Please try again." },
      { status: 500 },
    );
  }
}
