import Link from "next/link";
import { cn } from "@/lib/utils";
import { BRAND } from "@/lib/brand";

/**
 * The Fidelis seal: two concentric rings around a struck "F", taken from the
 * supplied brand artwork. Rendered as a single-colour SVG so it inherits the
 * current text colour (gold by default) and stays crisp at every size.
 *
 * Small sizes drop the inner ring and thicken the outer stroke so the mark
 * stays legible in sidebars and favicons, mirroring the reference design.
 */
export function LogoMark({
  size = 40,
  className,
}: {
  size?: number;
  className?: string;
}) {
  const detailed = size >= 48;
  const strokeWidth = detailed ? 2.5 : size >= 34 ? 3 : 4;

  return (
    <span
      className={cn("relative inline-grid shrink-0 place-items-center text-gold", className)}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg viewBox="0 0 64 64" width={size} height={size} fill="none">
        <circle cx="32" cy="32" r="29" stroke="currentColor" strokeWidth={strokeWidth} />
        {detailed && <circle cx="32" cy="32" r="24" stroke="currentColor" strokeWidth="1" />}
        <path d="M22 17 H43 V23.5 H29 V29 H39 V35 H29 V47 H22 Z" fill="currentColor" />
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
        <span className="leading-none">
          <span className="block whitespace-nowrap font-display text-[1.02rem] font-semibold uppercase tracking-[0.16em] text-fg">
            {BRAND.short}
          </span>
          <span className="mt-1.5 flex items-center gap-2 whitespace-nowrap">
            <span className="h-px w-3.5 shrink-0 bg-gold/70" aria-hidden />
            <span className="text-[0.6rem] font-semibold uppercase tracking-[0.26em] text-gold">
              {subtitle ?? "Markets"}
            </span>
            <span className="h-px w-3.5 shrink-0 bg-gold/70" aria-hidden />
          </span>
        </span>
      )}
    </Link>
  );
}
