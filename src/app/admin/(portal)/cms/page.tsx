import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listAllFaqs, listCmsPages } from "@/lib/cms";

export const metadata: Metadata = { title: "CMS" };

export default async function AdminCmsPage() {
  await requireStaff();
  const db = await getDb();
  const pages = await listCmsPages(db);
  const faqs = await listAllFaqs(db);
  return (
    <div className="space-y-5">
      <div><Badge tone="brand">Content / CMS</Badge><h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-white">Content management</h1><p className="mt-1 text-[0.85rem] text-muted">Manage public pages, FAQs, and marketing content (demo CMS).</p></div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card><CardHeader title="CMS pages" subtitle={`${pages.length} pages`} /><CardBody className="space-y-2">{pages.length===0?<p className="text-[0.82rem] text-muted">No CMS pages yet. Seed data or API can populate content.</p>:pages.map((p)=>(<div key={p.slug} className="rounded-lg border border-line bg-ink-2/40 px-3 py-2 flex items-center justify-between"><div><p className="text-[0.8rem] font-semibold text-white">{p.title}</p><p className="text-[0.66rem] text-muted">/{p.slug} · {p.published?'Published':'Draft'}</p></div><Badge tone={p.published?'teal':'neutral'}>{p.published?'Published':'Draft'}</Badge></div>))}</CardBody></Card>
        <Card><CardHeader title="FAQs" subtitle={`${faqs.length} entries`} /><CardBody className="space-y-2 max-h-[420px] overflow-auto">{faqs.length===0?<p className="text-[0.82rem] text-muted">No FAQs configured.</p>:faqs.map((f)=>(<div key={f.id} className="rounded-lg border border-line bg-ink-2/40 px-3 py-2"><p className="text-[0.78rem] font-semibold text-white">{f.question}</p><p className="mt-1 text-[0.7rem] text-muted line-clamp-2">{f.answer}</p></div>))}</CardBody></Card>
      </div>
    </div>
  );
}
