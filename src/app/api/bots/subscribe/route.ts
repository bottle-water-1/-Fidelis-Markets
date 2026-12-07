import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { botSubscriptions } from "@/db/schema";
import { getDb, type Db, type Executor } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { recordAudit } from "@/lib/audit";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { assertPlatformOperational, PlatformStatusError } from "@/lib/platform-status";
import { KycGateError, requireKycFor } from "@/lib/kyc";
import { notify } from "@/lib/notifications";
import {
  LedgerError,
  assertSufficientFunds,
  ensurePlatformAccount,
  ensureUserAccount,
  postTransaction,
  userCashBalanceCents,
} from "@/lib/ledger";
import { botSubscribeSchema, moneyToCents, parseJson } from "@/lib/validation";
import { listBotProducts, subscribeBotProduct } from "@/lib/bots";
import {
  UPGRADE_SIGNAL_STRENGTH,
  isUpgradeSignalProduct,
} from "@/lib/signal-packages";
import { updateUserControls } from "@/lib/user-controls";

export const runtime = "nodejs";

class BotSubscriptionError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "BotSubscriptionError";
    this.status = status;
    this.code = code;
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

  const ip = clientIp(request);
  const limit = await rateLimit(`bot:subscribe:${user.id}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  const parsed = await parseJson(request, botSubscribeSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const db = await getDb();
    await assertPlatformOperational(db);
    await requireKycFor(db, user.id, "bots");

    const products = await listBotProducts(db);
    const product = products.find((item) => item.id === parsed.data.productId);
    if (!product) {
      throw new BotSubscriptionError(404, "Product not available.");
    }

    // Signal subscriptions are billed at the product's monthly price when the
    // client does not supply an explicit amount.
    const requestedCents = moneyToCents(parsed.data.amount);
    const chargeCents =
      requestedCents === 0 && product.kind === "signal"
        ? Number(product.priceMonthlyCents)
        : requestedCents;

    const clearsUpgradeSignal = product.kind === "signal" && isUpgradeSignalProduct(product);

    const active = await db
      .select({ id: botSubscriptions.id })
      .from(botSubscriptions)
      .where(
        and(
          eq(botSubscriptions.userId, user.id),
          eq(botSubscriptions.productId, parsed.data.productId),
          eq(botSubscriptions.status, "active"),
        ),
      )
      .limit(1);
    if (active[0]) {
      throw new BotSubscriptionError(409, "You already have an active subscription to this product.");
    }

    const subscriptionId = await db.transaction(async (tx) => {
      const id = await subscribeBotProduct(tx as unknown as Db, {
        userId: user.id,
        productId: parsed.data.productId,
        amountCents: chargeCents,
      });

      if (chargeCents > 0) {
        const balance = await userCashBalanceCents(tx as unknown as Executor, user.id);
        try {
          assertSufficientFunds(balance, chargeCents);
        } catch (error) {
          if (error instanceof LedgerError && error.code === "insufficient_funds") {
            throw new BotSubscriptionError(
              409,
              "Insufficient available balance.",
              "insufficient_funds",
            );
          }
          throw error;
        }

        const cash = await ensureUserAccount(tx as unknown as Executor, user.id, "cash");
        const locked = await ensurePlatformAccount(tx as unknown as Executor, "locked");
        await postTransaction(tx as unknown as Executor, {
          type: "bot_subscription",
          idempotencyKey: `bot:${id}`,
          reference: `BOT-${id.slice(0, 8).toUpperCase()}`,
          memo: `Subscription locked — ${product.name}`,
          createdBy: user.id,
          entries: [
            { accountId: cash, direction: "debit", amountCents: chargeCents },
            { accountId: locked, direction: "credit", amountCents: chargeCents },
          ],
        });
      }

      if (clearsUpgradeSignal) {
        await updateUserControls(tx as unknown as Db, user.id, {
          signalStrength: UPGRADE_SIGNAL_STRENGTH,
          upgradeSignal: false,
        });
      }

      return id;
    });

    await recordAudit(db, {
      actorType: "user",
      actorId: user.id,
      actorEmail: user.email,
      action: "bot.subscribed",
      targetType: "bot_subscription",
      targetId: subscriptionId,
      ip,
      after: {
        productId: parsed.data.productId,
        amountCents: chargeCents,
        kind: product.kind,
        clearedUpgradeSignal: clearsUpgradeSignal,
      },
    });

    await notify(db, {
      userId: user.id,
      type: "trade",
      title: "Subscription active",
      body: `Your subscription to ${product.name} is now active.`,
    });

    return NextResponse.json({ ok: true, subscriptionId }, { status: 201 });
  } catch (error) {
    if (error instanceof PlatformStatusError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    if (error instanceof KycGateError) {
      return NextResponse.json({ error: error.message, code: "kyc_required" }, { status: 403 });
    }
    if (error instanceof BotSubscriptionError) {
      return NextResponse.json(
        { error: error.message, ...(error.code ? { code: error.code } : {}) },
        { status: error.status },
      );
    }
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("bot subscribe failed", error);
    return NextResponse.json({ error: "Could not subscribe to this product." }, { status: 500 });
  }
}
