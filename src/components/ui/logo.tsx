import Link from "next/link";
import { cn } from "@/lib/utils";
import { BRAND } from "@/lib/brand";

export function LogoMark({
  size = 40,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative grid shrink-0 place-items-center overflow-hidden rounded-[14px]",
        "bg-[linear-gradient(140deg,#6fa4ff_0%,#4f8cff_45%,#1f9d84_100%)]",
        "shadow-[0_10px_30px_-10px_rgba(79,140,255,0.7)] ring-1 ring-white/20",
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.45),transparent_60%)]" />
      <svg
        viewBox="0 0 32 32"
        width={size * 0.62}
        height={size * 0.62}
        className="relative"
        fill="none"
      >
        <path d="M9 24V8.5h12" stroke="#04121f" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M9 15.5h8.5" stroke="#04121f" strokeWidth="3.2" strokeLinecap="round" />
        <path
          d="M18.5 20.5l3.2-3.2 2.6 2.6"
          stroke="#04121f"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.85"
        />
      </svg>
    </span>
  );
}

export function Logo({
  href = "/",
  size = 38,
  showWordmark = true,
  className,
  subtitle,
}: {
  href?: string;
  size?: number;
  showWordmark?: boolean;
  className?: string;
  subtitle?: string;
}) {
  return (
    <Link href={href} className={cn("group inline-flex items-center gap-3", className)}>
      <LogoMark size={size} />
      {showWordmark && (
        <span className="leading-tight">
          <span className="block font-display text-[1.05rem] font-extrabold tracking-tight text-white">
            {BRAND.name}
          </span>
          <span className="block text-[0.62rem] font-medium uppercase tracking-[0.22em] text-muted">
            {subtitle ?? BRAND.tagline}
          </span>
        </span>
      )}
    </Link>
  );
}
