import Link from "next/link";
import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "outline" | "danger" | "gold" | "success";
type Size = "sm" | "md" | "lg" | "icon";

const base =
  "relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/60 focus-visible:ring-offset-2 focus-visible:ring-offset-ink disabled:pointer-events-none disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary:
    "bg-[linear-gradient(135deg,#5c95ff_0%,#3f7bf0_55%,#2f6ae0_100%)] text-white shadow-[0_12px_30px_-12px_rgba(79,140,255,0.85)] hover:shadow-[0_16px_40px_-12px_rgba(79,140,255,1)] hover:brightness-110 active:scale-[0.985]",
  secondary:
    "bg-panel-2 text-white ring-1 ring-line hover:bg-panel-3 hover:ring-line-2 active:scale-[0.985]",
  ghost: "text-soft hover:bg-white/5 hover:text-white",
  outline:
    "border border-line-2 bg-transparent text-white hover:border-brand/60 hover:bg-brand/10 hover:text-white",
  danger:
    "bg-rose/15 text-rose ring-1 ring-rose/30 hover:bg-rose/25",
  gold:
    "bg-[linear-gradient(135deg,#f0d49b,#e7c27a_55%,#c89b4a)] text-[#2a1d06] shadow-[0_12px_30px_-12px_rgba(231,194,122,0.7)] hover:brightness-105",
  success:
    "bg-teal/15 text-teal ring-1 ring-teal/30 hover:bg-teal/25",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-[0.8rem]",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-[0.95rem]",
  icon: "h-10 w-10",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  loading,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
      )}
      {children}
    </button>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
};

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <Link className={buttonClass(variant, size, className)} {...props}>
      {children}
    </Link>
  );
}
