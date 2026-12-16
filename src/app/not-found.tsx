import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/marketing/site-nav";
import { SiteFooter } from "@/components/marketing/site-footer";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="min-h-screen">
      <SiteNav />
      <main className="mx-auto flex min-h-[70vh] max-w-6xl flex-col justify-center px-6 pb-20 pt-32 lg:px-8">
        <p className="text-sm font-medium text-brand">404</p>
        <h1 className="mt-4 font-display text-4xl font-semibold tracking-tight text-fg sm:text-5xl">
          This page isn&apos;t here.
        </h1>
        <p className="mt-4 max-w-md text-base leading-7 text-muted">
          The link may be outdated, or the section may have moved. Start from the homepage or
          head back to your account.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-5">
          <ButtonLink href="/">Back to home</ButtonLink>
          <Link href="/dashboard" className="text-sm font-medium text-fg underline underline-offset-4">
            Go to dashboard
          </Link>
        </div>
        <p className="mt-12 text-sm text-muted">
          Need help?{" "}
          <Link href="/support" className="text-fg underline underline-offset-4">
            Contact support
          </Link>
          .
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
