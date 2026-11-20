import { NextResponse } from "next/server";
import { apiError, enforceStepUp, guardApi } from "@/lib/admin-api";
import { recordAudit } from "@/lib/audit";
import { DemoTradeError, placeAdminDemoTrade } from "@/lib/demo-trading";
import { SecurityError } from "@/lib/hardening";
import { notify } from "@/lib/notifications";
import { findUserById } from "@/lib/users";
import { moneyToCents, parseJson } from "@/lib/validation";
import { adminDemoTradeSchema } from "@/lib/validation-extended";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const guard = await guardApi("users.write", request);
  if (!guard.ok) return guard.response;
  const { staff, db, ip } = guard;

  const stepUp = await enforceStepUp(db, staff.id);
  if (stepUp) return stepUp;

  const { id } = await context.params;
  const parsed = await parseJson(request, adminDemoTradeSchema);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.data;

  try {
    const user = await findUserById(db, id);
    if (!user) throw new SecurityError("not_found", "User not found.");

    const trade = await placeAdminDemoTrade(db, {
      userId: id,
      symbol: input.symbol,
      direction: input.direction,
      amountCents: moneyToCents(input.amount),
      leverage: input.leverage,
      durationSeconds: input.durationSeconds,
      outcome: input.outcome,
    });

    await notify(db, {
      userId: id,
      type: "trade",
      title: "Demo trade recorded",
      body: `An administrator entered a simulated ${input.direction} trade on ${trade.symbol} with a ${input.outcome} outcome. No real trade was executed.`,
    });

    await recordAudit(db, {
      actorType: "staff",
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: "admin.demo_trade_entered",
      targetType: "user",
      targetId: id,
      ip,
      after: {
        tradeId: trade.id,
        symbol: trade.symbol,
        direction: trade.direction,
        amountCents: trade.amountCents,
        leverage: trade.leverage,
        outcome: input.outcome,
        profitCents: trade.profitCents,
        simulated: true,
      },
    });

    return NextResponse.json({ ok: true, trade }, { status: 201 });
  } catch (error) {
    if (error instanceof DemoTradeError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return apiError(error);
  }
}
