import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { supportTickets, supportMessages, users, userProfiles } from "@/db/schema";
import type { Db, Executor } from "@/db/client";

export async function createSupportTicket(db: Db, input: { userId?: string | null; name: string; email: string; subject: string; message: string }) {
  const id = crypto.randomUUID();
  const now = new Date();
  await db.insert(supportTickets).values({
    id, userId: input.userId ?? null, name: input.name, email: input.email.toLowerCase(), subject: input.subject, status: "open", createdAt: now, updatedAt: now,
  });
  await db.insert(supportMessages).values({
    id: crypto.randomUUID(), ticketId: id, authorType: "user", authorId: input.userId ?? null, body: input.message, createdAt: now,
  });
  return id;
}

export async function listUserTickets(exec: Executor, userId: string) {
  const rows = await exec.select().from(supportTickets).where(eq(supportTickets.userId, userId)).orderBy(desc(supportTickets.updatedAt)).limit(50);
  return rows;
}

export async function listAllTickets(exec: Executor, status?: string) {
  let q = exec.select().from(supportTickets).$dynamic();
  if (status && status !== "all") q = q.where(eq(supportTickets.status, status));
  return q.orderBy(desc(supportTickets.updatedAt)).limit(100);
}

export async function getTicketWithMessages(exec: Executor, ticketId: string) {
  const [ticket] = await exec.select().from(supportTickets).where(eq(supportTickets.id, ticketId)).limit(1);
  if (!ticket) return null;
  const msgs = await exec.select().from(supportMessages).where(eq(supportMessages.ticketId, ticketId)).orderBy(supportMessages.createdAt);
  return { ticket, messages: msgs };
}

export async function addTicketMessage(db: Db, input: { ticketId: string; authorType: "user" | "staff" | "system"; authorId?: string | null; body: string; status?: string }) {
  const now = new Date();
  await db.insert(supportMessages).values({
    id: crypto.randomUUID(), ticketId: input.ticketId, authorType: input.authorType, authorId: input.authorId ?? null, body: input.body, createdAt: now,
  });
  await db.update(supportTickets).set({ updatedAt: now, ...(input.status ? { status: input.status } : {}) }).where(eq(supportTickets.id, input.ticketId));
}
