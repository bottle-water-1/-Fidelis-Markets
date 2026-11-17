import type { Metadata } from "next";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listUserTickets } from "@/lib/support";
import { SupportTicketForm } from "@/components/app/support-ticket-form";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Support Center" };
export default async function SupportPage() {
  const user = await requireUser("/support");
  const db = await getDb();
  const tickets = await listUserTickets(db, user.id);
  return (
    <div className="space-y-5">
      <div><Badge tone="brand">Support & help</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-white">Support center</h1><p className="mt-1 text-[0.85rem] text-muted">Contact support, submit a ticket, and track responses.</p></div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card><CardHeader title="Contact support" subtitle="We typically respond within 24 hours (demo)" icon={<Icon name="LifeBuoy" size={16}/>} /><CardBody><div className="mb-4 rounded-xl border border-line bg-ink-2/40 p-3 text-[0.78rem] text-muted"><p><span className="font-semibold text-soft">Email:</span> support@fidelismarkets.com</p><p className="mt-1">Live chat integration can be added later. For now, submit a ticket below.</p></div><SupportTicketForm defaultName={(user as any).displayName || ""} defaultEmail={user.email} /></CardBody></Card>
        <Card><CardHeader title="Your tickets" subtitle={`${tickets.length} total`} /><CardBody className="px-0 pb-0">{tickets.length===0?<p className="px-5 pb-6 text-[0.82rem] text-muted">No support tickets yet.</p>:<div className="divide-y divide-line/60">{tickets.map((t)=>(<div key={t.id} className="px-5 py-3"><div className="flex items-center justify-between gap-2"><p className="text-[0.82rem] font-semibold text-white">{t.subject}</p><StatusBadge status={t.status} /></div><p className="mt-0.5 text-[0.68rem] text-muted">{formatDateTime(t.createdAt)}</p></div>))}</div>}</CardBody></Card>
      </div>
    </div>
  );
}
