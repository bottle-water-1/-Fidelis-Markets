import { Icon } from "@/components/ui/icon";
import { translate, type Locale } from "@/lib/i18n";

export function DemoBanner({ locale = "en" }: { locale?: Locale }) {
  return (
    <div
      role="note"
      aria-label={translate(locale, "demo.banner")}
      className="border-b border-gold/20 bg-gold/[0.07] px-4 py-1.5 text-center text-[0.68rem] font-medium text-gold/90 sm:text-[0.72rem]"
    >
      <span className="inline-flex items-center justify-center gap-2">
        <Icon name="FlaskConical" size={13} />
        {/* English source text: the client translator applies the selected language. */}
        <span>Demo / Sandbox — no real funds are used. All balances and returns are illustrative.</span>
      </span>
    </div>
  );
}
