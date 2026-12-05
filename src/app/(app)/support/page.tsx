import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listUserTickets } from "@/lib/support";
import { SupportTicketForm } from "@/components/app/support-ticket-form";
import { SupportTicketThread } from "@/components/app/support-ticket-thread";

export const metadata: Metadata = { title: "Support Center" };

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ ticket?: string }>;
}) {
  const user = await requireUser("/support");
  const { ticket } = await searchParams;
  const db = await getDb();
  const tickets = await listUserTickets(db, user.id);
  const summaries = tickets.map((item) => ({
    id: item.id,
    subject: item.subject,
    status: item.status,
    createdAt: item.createdAt.toISOString(),
  }));
  return (
    <div className="space-y-5">
      <div>
        <Badge tone="brand">Support & help</Badge>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-fg">
          Support center
        </h1>
        <p className="mt-1 text-[0.85rem] text-muted">
          Contact support, submit a ticket, and track responses.
        </p>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Contact support"
            subtitle="We typically respond within 24 hours"
            icon={<Icon name="LifeBuoy" size={16} />}
          />
          <CardBody>
            <div className="mb-4 rounded-xl border border-line bg-ink-2/40 p-3 text-[0.78rem] text-muted">
              <p>
                <span className="font-semibold text-soft">Email:</span> support@fidelismarkets.com
              </p>
              <p className="mt-1">Submit a ticket below and track the conversation here.</p>
            </div>
            <SupportTicketForm
              defaultName={user.displayName || ""}
              defaultEmail={user.email}
            />
          </CardBody>
        </Card>
        <SupportTicketThread tickets={summaries} initialId={ticket} />
      </div>
    </div>
  );
}
