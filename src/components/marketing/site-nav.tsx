"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { NAV_PUBLIC } from "@/lib/brand";
import { cn } from "@/lib/utils";

export function SiteNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-colors duration-200",
        scrolled || open
          ? "border-b border-line bg-ink/95 backdrop-blur"
          : "border-b border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between px-6 lg:px-8">
        <Logo size={34} />

        <nav className="hidden items-center gap-1 lg:flex">
          {NAV_PUBLIC.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-soft transition-colors hover:bg-panel-2 hover:text-fg"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-4 lg:flex">
          <ThemeToggle />
          <Link
            href="/login"
            className="text-sm font-medium text-soft transition-colors hover:text-fg"
          >
            Sign in
          </Link>
          <ButtonLink href="/register" size="md">
            Create account
          </ButtonLink>
        </div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="grid h-10 w-10 place-items-center rounded-lg border border-line bg-panel text-fg lg:hidden"
          aria-label="Toggle menu"
          aria-expanded={open}
        >
          <Icon name={open ? "X" : "Menu"} size={20} />
        </button>
      </div>

      {open && (
        <div className="border-t border-line bg-ink lg:hidden">
          <div className="px-6 py-4">
            <nav className="space-y-1">
              {NAV_PUBLIC.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-soft hover:bg-panel-2 hover:text-fg"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
              <ThemeToggle />
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="text-sm font-medium text-soft hover:text-fg"
              >
                Sign in
              </Link>
            </div>
            <div className="mt-4">
              <ButtonLink href="/register" className="w-full" onClick={() => setOpen(false)}>
                Create account
              </ButtonLink>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
