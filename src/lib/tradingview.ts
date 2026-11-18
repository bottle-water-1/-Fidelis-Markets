/**
 * Shared configuration for the TradingView embed widgets.
 *
 * `backgroundColor` mirrors the `--color-panel` token declared in
 * src/app/globals.css (#0a111e) — the same colour used by the dashboard
 * cards (`bg-panel/80`). Reading it from the stylesheet rather than guessing
 * keeps the embeds visually consistent with the existing dark theme.
 */
export const TRADINGVIEW_BASE_CONFIG = {
  colorTheme: "dark",
  isTransparent: true,
  locale: "en",
  backgroundColor: "#0a111e",
} as const;

/** Official TradingView external-embedding endpoints. */
export const TRADINGVIEW_SCRIPTS = {
  tickerTape: "https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js",
  advancedChart: "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js",
  marketQuotes: "https://s3.tradingview.com/external-embedding/embed-widget-market-quotes.js",
  timeline: "https://s3.tradingview.com/external-embedding/embed-widget-timeline.js",
} as const;
