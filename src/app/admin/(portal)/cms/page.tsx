import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { requireStaff } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { listAllFaqs, listCmsPages } from "@/lib/cms";
import { CmsManager } from "./cms-manager";

export const metadata: Metadata = { title: "CMS" };

export default async function AdminCmsPage() {
  await requireStaff();
  const db = await getDb();
  const [pages, faqs] = await Promise.all([listCmsPages(db), listAllFaqs(db)]);
  return (
    <div className="space-y-5">
      <div>
        <Badge tone="brand">Content / CMS</Badge>
        <h1 className="mt-3 font-display text-[1.75rem] font-extrabold text-fg">Content management</h1>
        <p className="mt-1 text-[0.85rem] text-muted">Manage public pages, FAQs, and marketing content. Changes apply after save/publish.</p>
      </div>
      <CmsManager
        initialPages={pages.map((p) => ({ slug: p.slug, title: p.title, content: p.content, published: p.published }))}
        initialFaqs={faqs.map((f) => ({ id: f.id, question: f.question, answer: f.answer, category: f.category, sortOrder: f.sortOrder, published: f.published }))}
      />
    </div>
  );
}
