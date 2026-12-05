"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTheme } from "@/components/ui/theme-provider";
import { cn } from "@/lib/utils";

/**
 * Mounts a TradingView embed widget lazily.
 *
 * The embed scripts read their JSON configuration from their own innerHTML,
 * so the <script> is created imperatively and the container is cleared on
 * cleanup. That prevents duplicate widgets when React Strict Mode replays
 * effects in development.
 *
 * The fixed height lives on the outer wrapper, not on the embed container:
 * TradingView rewrites the container's inline height (usually to `100%`), so
 * giving the wrapper the height keeps the card stable and stops the chart
 * from collapsing to its default 150px. `className` lets a placement scope
 * its own styling (the top-bar ticker tints its hardcoded gray background to
 * the site ink colour).
 */
export function TradingViewWidget({
  scriptSrc,
  config,
  height,
  mobileHeight,
  className,
}: {
  scriptSrc: string;
  config: Record<string, unknown>;
  height: number;
  mobileHeight?: number;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const { theme } = useTheme();
  const configJson = JSON.stringify({
    ...config,
    colorTheme: theme,
    backgroundColor: theme === "light" ? "#ffffff" : "#0a111e",
  });

  // Only download and initialise the widget once it is near the viewport.
  // A generous margin means it is usually ready by the time it is scrolled to.
  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const container = containerRef.current;
    if (!container) return;

    setStatus("loading");

    const script = document.createElement("script");
    script.async = true;
    script.src = scriptSrc;
    script.innerHTML = configJson;
    container.appendChild(script);

    // The embed script replaces itself with an iframe. Detect that swap so
    // the placeholder can fade out instead of leaving an empty dark box.
    const observer = new MutationObserver(() => {
      if (container.querySelector("iframe")) setStatus("ready");
    });
    observer.observe(container, { childList: true, subtree: true });
    if (container.querySelector("iframe")) setStatus("ready");

    const timeout = window.setTimeout(() => {
      setStatus((current) => (current === "loading" ? "error" : current));
    }, 12_000);

    return () => {
      window.clearTimeout(timeout);
      observer.disconnect();
      container.innerHTML = "";
    };
  }, [visible, scriptSrc, configJson]);

  const mobileH = mobileHeight ?? height;
  return (
    <div className={cn("w-full", className)}>
      <div
        className={cn(
          "relative w-full overflow-hidden rounded-lg border border-line/60",
          mobileHeight !== undefined ? "h-[var(--tv-h-m)] sm:h-[var(--tv-h)]" : "",
        )}
        style={
          mobileHeight !== undefined
            ? ({ "--tv-h": `${height}px`, "--tv-h-m": `${mobileH}px` } as CSSProperties)
            : { height }
        }
      >
        {status !== "ready" && status !== "error" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-panel/40">
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-line-2 border-t-brand" />
            <span className="text-[0.64rem] uppercase tracking-[0.14em] text-muted">
              Loading market data
            </span>
          </div>
        )}
        {status === "error" && (
          <div className="absolute inset-0 flex items-center justify-center bg-panel/40 px-4 text-center text-[0.72rem] text-muted">
            Market data is temporarily unavailable.
          </div>
        )}
        <div
          ref={containerRef}
          className="tradingview-widget-container h-full w-full overflow-hidden"
        />
      </div>
    </div>
  );
}
