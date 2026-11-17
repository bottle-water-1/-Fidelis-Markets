import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/marketing/site-nav";
import { SiteFooter } from "@/components/marketing/site-footer";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="min-h-screen">
      <SiteNav />
      <main className="mx-auto flex min-h-[78vh] max-w-3xl flex-col items-center justify-center px-5 pb-20 pt-32 text-center lg:px-8">
        <span className="grid h-16 w-16 place-items-center rounded-2xl border border-brand/25 bg-brand/10 text-brand-soft">
          <Icon name="Search" size={26} />
        </span>
        <p className="mt-6 text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-brand-soft">
          404 · Page not found
        </p>
        <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          This page isn’t on the map
        </h1>
        <p className="mt-3 max-w-md text-[0.9rem] leading-relaxed text-muted">
          The link may be outdated, or the section may have moved. Start from the homepage or head
          back to your account.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/">Back to home</ButtonLink>
          <ButtonLink href="/dashboard" variant="outline">
            Go to dashboard
          </ButtonLink>
        </div>
        <Link href="/support" className="mt-5 text-[0.8rem] font-semibold text-muted hover:text-white">
          Need help? Contact support
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
