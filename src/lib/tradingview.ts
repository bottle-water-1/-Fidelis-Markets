/**
 * Shared configuration for the TradingView embed widgets.
 *
 * `backgroundColor` matches the dashboard card surface: `--color-panel`
 * (#0a111e) declared in src/app/globals.css. The embeds are deliberately
 * opaque (`isTransparent: false`): TradingView's transparent mode leaves the
 * iframe document's canvas unset, which Chromium paints white — clashing
 * badly with the dark navy theme. An opaque card-coloured surface blends
 * seamlessly instead.
 */
export const TRADINGVIEW_BASE_CONFIG = {
  colorTheme: "dark",
  isTransparent: false,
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
