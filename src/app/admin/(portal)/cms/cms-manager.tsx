"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field } from "@/components/ui/input";

type Page = { slug: string; title: string; content: string; published: boolean };
type Faq = { id: string; question: string; answer: string; category: string; sortOrder: number; published: boolean };

export function CmsManager({ initialPages, initialFaqs }: { initialPages: Page[]; initialFaqs: Faq[] }) {
  const router = useRouter();
  const [pages, setPages] = useState(initialPages);
  const [faqs, setFaqs] = useState(initialFaqs);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pageForm, setPageForm] = useState<Page>({ slug: "", title: "", content: "", published: true });
  const [faqForm, setFaqForm] = useState({ question: "", answer: "", category: "general", sortOrder: 0, published: true });

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key); setMsg(null);
    try { await fn(); router.refresh(); } catch (e: any) { setMsg(e?.message || "Action failed"); } finally { setBusy(null); }
  }

  async function savePage(e: React.FormEvent) {
    e.preventDefault();
    await run("save-page", async () => {
      const res = await fetch("/api/admin/cms/pages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pageForm) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Failed to save page");
      setMsg("Page saved.");
      setPageForm({ slug: "", title: "", content: "", published: true });
    });
  }
  async function togglePage(p: Page) {
    await run(`page-${p.slug}`, async () => {
      const res = await fetch("/api/admin/cms/pages", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: p.slug, published: !p.published }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Failed");
      setPages((prev) => prev.map((x) => x.slug === p.slug ? { ...x, published: !p.published } : x));
    });
  }
  async function saveFaq(e: React.FormEvent) {
    e.preventDefault();
    await run("save-faq", async () => {
      const res = await fetch("/api/admin/cms/faqs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(faqForm) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Failed to save FAQ");
      setMsg("FAQ added.");
      setFaqForm({ question: "", answer: "", category: "general", sortOrder: 0, published: true });
    });
  }
  async function toggleFaq(f: Faq) {
    await run(`faq-${f.id}`, async () => {
      const res = await fetch("/api/admin/cms/faqs", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: f.id, published: !f.published }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Failed");
      setFaqs((prev) => prev.map((x) => x.id === f.id ? { ...x, published: !f.published } : x));
    });
  }

  return (
    <div className="space-y-4">
      {msg && <div className="rounded-xl border border-line bg-ink-2/50 px-4 py-3 text-[0.8rem] text-soft">{msg}</div>}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="CMS pages" subtitle="Create or update a page by slug" />
          <CardBody className="space-y-3">
            <form onSubmit={savePage} className="space-y-2 rounded-xl border border-line/70 bg-ink-2/30 p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Slug" value={pageForm.slug} onChange={(e)=>setPageForm({...pageForm, slug:e.target.value})} placeholder="about" required />
                <Field label="Title" value={pageForm.title} onChange={(e)=>setPageForm({...pageForm, title:e.target.value})} placeholder="About us" required />
              </div>
              <label className="block text-[0.72rem] font-medium text-soft">Content
                <textarea className="mt-1 min-h-[110px] w-full rounded-xl border border-line bg-ink-2/60 px-3 py-2 text-[0.82rem] text-fg" value={pageForm.content} onChange={(e)=>setPageForm({...pageForm, content:e.target.value})} />
              </label>
              <label className="flex items-center gap-2 text-[0.74rem] text-soft"><input type="checkbox" checked={pageForm.published} onChange={(e)=>setPageForm({...pageForm, published:e.target.checked})} /> Published</label>
              <Button type="submit" size="sm" loading={busy==="save-page"}>Save page</Button>
            </form>
            <div className="space-y-2 max-h-[360px] overflow-auto">
              {pages.length===0?<p className="text-[0.82rem] text-muted">No CMS pages yet.</p>:pages.map((p)=>(
                <div key={p.slug} className="rounded-lg border border-line bg-ink-2/40 px-3 py-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0"><p className="text-[0.8rem] font-semibold text-fg break-words">{p.title}</p><p className="text-[0.66rem] text-muted break-all">/{p.slug}</p></div>
                    <div className="flex items-center gap-2">
                      <Badge tone={p.published?"teal":"neutral"}>{p.published?"Published":"Draft"}</Badge>
                      <Button size="sm" variant="secondary" loading={busy===`page-${p.slug}`} onClick={()=>void togglePage(p)}>{p.published?"Unpublish":"Publish"}</Button>
                      <Button size="sm" variant="ghost" onClick={()=>setPageForm({slug:p.slug,title:p.title,content:p.content,published:p.published})}>Edit</Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="FAQs" subtitle="Add and publish FAQ entries" />
          <CardBody className="space-y-3">
            <form onSubmit={saveFaq} className="space-y-2 rounded-xl border border-line/70 bg-ink-2/30 p-3">
              <Field label="Question" value={faqForm.question} onChange={(e)=>setFaqForm({...faqForm, question:e.target.value})} required />
              <label className="block text-[0.72rem] font-medium text-soft">Answer
                <textarea className="mt-1 min-h-[90px] w-full rounded-xl border border-line bg-ink-2/60 px-3 py-2 text-[0.82rem] text-fg" value={faqForm.answer} onChange={(e)=>setFaqForm({...faqForm, answer:e.target.value})} required />
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Category" value={faqForm.category} onChange={(e)=>setFaqForm({...faqForm, category:e.target.value})} />
                <Field label="Sort order" type="number" value={String(faqForm.sortOrder)} onChange={(e)=>setFaqForm({...faqForm, sortOrder:Number(e.target.value||0)})} />
              </div>
              <label className="flex items-center gap-2 text-[0.74rem] text-soft"><input type="checkbox" checked={faqForm.published} onChange={(e)=>setFaqForm({...faqForm, published:e.target.checked})} /> Published</label>
              <Button type="submit" size="sm" loading={busy==="save-faq"}>Add FAQ</Button>
            </form>
            <div className="space-y-2 max-h-[360px] overflow-auto">
              {faqs.length===0?<p className="text-[0.82rem] text-muted">No FAQs configured.</p>:faqs.map((f)=>(
                <div key={f.id} className="rounded-lg border border-line bg-ink-2/40 px-3 py-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0"><p className="text-[0.78rem] font-semibold text-fg break-words">{f.question}</p><p className="mt-1 text-[0.7rem] text-muted line-clamp-3 break-words">{f.answer}</p><p className="mt-1 text-[0.64rem] text-muted">{f.category} · order {f.sortOrder}</p></div>
                    <div className="flex items-center gap-2">
                      <Badge tone={f.published?"teal":"neutral"}>{f.published?"Published":"Draft"}</Badge>
                      <Button size="sm" variant="secondary" loading={busy===`faq-${f.id}`} onClick={()=>void toggleFaq(f)}>{f.published?"Unpublish":"Publish"}</Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>
      <p className="text-[0.72rem] text-muted">CMS sections are managed via API (/api/admin/cms/sections). This page manages published pages and FAQs.</p>
    </div>
  );
}
