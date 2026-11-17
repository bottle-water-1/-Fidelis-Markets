import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { providers } from "@/lib/providers";

export const runtime = "nodejs";

const walletSchema = z.object({
  walletId: z.string().trim().min(1).max(60),
});

const FORBIDDEN_KEY =
  /^(seed|seedphrase|seed_phrase|phrase|mnemonic|privatekey|private_key|secret|recoveryphrase|recovery_phrase)$/i;

function containsSensitiveKeys(value: unknown): boolean {
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(containsSensitiveKeys);
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEY.test(key)) return true;
    if (containsSensitiveKeys(child)) return true;
  }
  return false;
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const ip = clientIp(request);
  const limit = await rateLimit(`wallet:connect:${user.id}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (containsSensitiveKeys(raw)) {
    return NextResponse.json(
      { error: "Never provide seed phrases, recovery phrases or private keys." },
      { status: 400 },
    );
  }

  const parsed = walletSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Select a wallet." },
      { status: 400 },
    );
  }

  try {
    const connection = await providers().wallet.connect(parsed.data.walletId);

    const db = await getDb();
    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "wallet.connect_demo",
      targetType: "wallet",
      targetId: parsed.data.walletId,
      ip,
      after: { walletId: parsed.data.walletId, chainId: connection.chainId },
    });

    return NextResponse.json({
      ok: true,
      address: connection.address,
      chainId: connection.chainId,
      demo: true,
    });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("wallet connect failed", error);
    return NextResponse.json({ error: "Could not connect the wallet." }, { status: 500 });
  }
}
