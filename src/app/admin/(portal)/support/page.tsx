import type { Metadata } from "next";
import { SupportTicketManager, type SupportTicketSummary } from "@/components/admin/support-ticket-manager";
import { requireStaffPermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listAllTickets } from "@/lib/support";

export const metadata: Metadata = { title: "Support" };

export default async function AdminSupportPage() {
  await requireStaffPermission("tickets.manage");
  const db = await getDb();
  const tickets = await listAllTickets(db, "all");
  const summaries: SupportTicketSummary[] = tickets.map((ticket) => ({
    id: ticket.id,
    name: ticket.name,
    email: ticket.email,
    subject: ticket.subject,
    status: ticket.status,
    priority: ticket.priority,
    readAt: ticket.readAt?.toISOString() ?? null,
    updatedAt: ticket.updatedAt.toISOString(),
    createdAt: ticket.createdAt.toISOString(),
  }));
  return <SupportTicketManager tickets={summaries} />;
}
