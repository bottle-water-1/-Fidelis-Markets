import { asc, eq } from "drizzle-orm";
import { cmsPages, faqs } from "@/db/schema";
import type { Db, Executor } from "@/db/client";

export async function listPublishedFaqs(exec: Executor) {
  return exec.select().from(faqs).where(eq(faqs.published, true)).orderBy(asc(faqs.sortOrder), asc(faqs.question));
}
export async function listAllFaqs(exec: Executor) {
  return exec.select().from(faqs).orderBy(asc(faqs.sortOrder), asc(faqs.question));
}
export async function getCmsPage(exec: Executor, slug: string) {
  const [row] = await exec.select().from(cmsPages).where(eq(cmsPages.slug, slug)).limit(1);
  return row ?? null;
}
export async function listCmsPages(exec: Executor) {
  return exec.select().from(cmsPages).orderBy(cmsPages.slug);
}
export async function upsertCmsPage(db: Db, input: { slug: string; title: string; content: string; published: boolean }) {
  await db.insert(cmsPages).values({ slug: input.slug, title: input.title, content: input.content, published: input.published, updatedAt: new Date() })
    .onConflictDoUpdate({ target: cmsPages.slug, set: { title: input.title, content: input.content, published: input.published, updatedAt: new Date() } });
}
export async function upsertFaq(db: Db, input: { id: string; question: string; answer: string; category: string; sortOrder: number; published: boolean }) {
  await db.insert(faqs).values(input).onConflictDoUpdate({ target: faqs.id, set: { question: input.question, answer: input.answer, category: input.category, sortOrder: input.sortOrder, published: input.published } });
}
