"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Mounts a TradingView embed widget lazily.
 *
 * The embed scripts read their JSON configuration from their own innerHTML,
 * so the <script> is created imperatively and the container is cleared on
 * cleanup. That prevents duplicate widgets when React Strict Mode replays
 * effects in development.
 */
export function TradingViewWidget({
  scriptSrc,
  config,
  height,
}: {
  scriptSrc: string;
  config: Record<string, unknown>;
  height: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const configJson = JSON.stringify(config);

  // Only download and initialise the widget once it is near the viewport.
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
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const container = containerRef.current;
    if (!container) return;

    const script = document.createElement("script");
    script.async = true;
    script.src = scriptSrc;
    script.innerHTML = configJson;
    container.appendChild(script);

    return () => {
      container.innerHTML = "";
    };
  }, [visible, scriptSrc, configJson]);

  return (
    <div className="w-full">
      <div
        ref={containerRef}
        className="tradingview-widget-container w-full overflow-hidden"
        style={{ height }}
      />
      <div className="tradingview-widget-copyright px-1 pt-1 text-right">
        <a
          href="https://www.tradingview.com/"
          target="_blank"
          rel="noopener nofollow"
          className="text-[0.62rem] text-muted/80 transition-colors hover:text-brand-soft"
        >
          Track all markets on TradingView
        </a>
      </div>
    </div>
  );
}
