export type AssetClass =
  | "crypto"
  | "stocks"
  | "forex"
  | "commodities"
  | "bonds"
  | "indices";

export type Instrument = {
  symbol: string;
  name: string;
  class: AssetClass;
  base: number;
  decimals: number;
  /** Illustrative 24h notional volume used for display only. */
  volume: number;
};

export const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  crypto: "Cryptocurrency",
  stocks: "Stocks",
  forex: "Foreign Exchange",
  commodities: "Commodities",
  bonds: "Bonds",
  indices: "Indices",
};

type Seed = [symbol: string, name: string, base: number, decimals?: number];

const CRYPTO: Seed[] = [
  ["BTC", "Bitcoin", 64262], ["ETH", "Ethereum", 1798.4], ["SOL", "Solana", 203.41],
  ["XRP", "XRP", 0.582, 4], ["DOGE", "Dogecoin", 0.2147, 4], ["ADA", "Cardano", 0.8259, 4],
  ["LINK", "Chainlink", 22.33], ["WLFI", "World Liberty Financial", 0.0421, 4],
  ["SUI", "Sui", 1.42], ["BNB", "BNB", 848.98], ["TRX", "TRON", 0.1245, 4],
  ["ENA", "Ethena", 0.89, 4], ["WETH", "Wrapped Ethereum", 1798.9],
  ["AVAX", "Avalanche", 24.44], ["BCH", "Bitcoin Cash", 312.5], ["AAVE", "Aave", 142.3],
  ["LTC", "Litecoin", 82.4], ["CBBTC", "Coinbase Wrapped BTC", 64280],
  ["PEPE", "Pepe", 0.0000112, 8], ["APT", "Aptos", 7.32], ["HYPE", "Hyperliquid", 12.4],
  ["WBTC", "Wrapped Bitcoin", 64250], ["UNI", "Uniswap", 11.2],
  ["USDE", "Ethena USDe", 0.9998, 4], ["MNT", "Mantle", 0.82, 4], ["DOT", "Polkadot", 6.34],
  ["FIGR_HELOC", "Figure Heloc", 1.02], ["HBAR", "Hedera", 0.092, 4],
  ["SHIB", "Shiba Inu", 0.0000245, 8], ["XLM", "Stellar", 0.112, 4],
  ["BGB", "Bitget Token", 1.42], ["OKB", "OKB", 42.5], ["NEAR", "NEAR Protocol", 5.12],
  ["TON", "Toncoin", 6.85], ["CRO", "Cronos", 0.182, 4], ["WSTETH", "Wrapped stETH", 2110],
  ["ETC", "Ethereum Classic", 24.6], ["STETH", "Lido Staked ETH", 1797],
  ["ICP", "Internet Computer", 9.4], ["JITOSOL", "Jito Staked SOL", 214],
  ["PI", "Pi Network", 0.18, 4], ["XMR", "Monero", 162], ["TAO", "Bittensor", 312],
  ["WBT", "WhiteBIT Token", 0.98, 4], ["SUSDE", "Ethena sUSDe", 1.08, 4],
  ["TKX", "Token X", 0.42, 4], ["WEETH", "Wrapped eETH", 1880],
  ["WBETH", "Wrapped Beacon ETH", 1180], ["LEO", "LEO Token", 5.6],
  ["BUIDL", "BlackRock USD Institutional Digital Liquidity Fund", 1.0, 4],
];

const STOCKS: Seed[] = [
  ["NVDA", "NVIDIA Corp", 175.1], ["MSFT", "Microsoft Corp", 496.91],
  ["AAPL", "Apple Inc", 239.52], ["AMZN", "Amazon.com Inc", 233.96],
  ["GOOGL", "Alphabet Inc", 178.2], ["META", "Meta Platforms", 582.1],
  ["BRK.B", "Berkshire Hathaway", 462.3], ["TSLA", "Tesla Inc", 324.22],
  ["JPM", "JPMorgan Chase", 212.4], ["WMT", "Walmart Inc", 78.2],
  ["LLY", "Eli Lilly", 812.5], ["V", "Visa Inc", 312.6], ["ORCL", "Oracle Corp", 168.4],
  ["MA", "Mastercard Inc", 512.3], ["NFLX", "Netflix Inc", 712.4], ["XOM", "Exxon Mobil", 118.2],
  ["JNJ", "Johnson & Johnson", 162.4], ["HD", "Home Depot", 412.5], ["PG", "Procter & Gamble", 172.3],
  ["BAC", "Bank of America", 42.1], ["CVX", "Chevron Corp", 152.4], ["KO", "Coca-Cola", 62.3],
  ["WFC", "Wells Fargo", 58.2], ["CSCO", "Cisco Systems", 52.4], ["CRM", "Salesforce", 332.1],
  ["UNH", "UnitedHealth Group", 582.2], ["DIS", "Walt Disney", 92.3], ["MRK", "Merck & Co", 112.4],
  ["T", "AT&T Inc", 21.2], ["PEP", "PepsiCo", 172.5], ["VZ", "Verizon", 42.3],
  ["TMO", "Thermo Fisher Scientific", 612.4], ["C", "Citigroup", 58.2],
  ["BA", "Boeing Co", 182.4], ["AMGN", "Amgen Inc", 312.5], ["ADBE", "Adobe Inc", 512.3],
  ["PFE", "Pfizer Inc", 28.4], ["NKE", "Nike Inc", 78.2], ["INTC", "Intel Corp", 24.6],
];

const FOREX: Seed[] = [
  ["EURUSD", "Euro / US Dollar", 1.10192, 5], ["USDJPY", "US Dollar / Japanese Yen", 156.82, 3],
  ["GBPUSD", "British Pound / US Dollar", 1.32042, 5], ["AUDUSD", "Australian Dollar / US Dollar", 0.6682, 5],
  ["NZDUSD", "New Zealand Dollar / US Dollar", 0.6184, 5], ["EURGBP", "Euro / British Pound", 0.8342, 5],
  ["EURJPY", "Euro / Japanese Yen", 172.42, 3], ["GBPJPY", "British Pound / Japanese Yen", 206.84, 3],
  ["CHFJPY", "Swiss Franc / Japanese Yen", 181.2, 3], ["EURCHF", "Euro / Swiss Franc", 0.9412, 5],
  ["EURAUD", "Euro / Australian Dollar", 1.6482, 5], ["AUDJPY", "Australian Dollar / Yen", 104.82, 3],
  ["CADJPY", "Canadian Dollar / Yen", 114.24, 3], ["AUDCAD", "Australian / Canadian Dollar", 0.9124, 5],
  ["AUDNZD", "Australian / New Zealand Dollar", 1.0812, 5], ["GBPAUD", "British Pound / Australian Dollar", 1.978, 5],
  ["GBPCHF", "British Pound / Swiss Franc", 1.1382, 5], ["EURNZD", "Euro / New Zealand Dollar", 1.7824, 5],
  ["EURCAD", "Euro / Canadian Dollar", 1.5062, 5], ["NZDJPY", "New Zealand Dollar / Yen", 96.82, 3],
  ["USDMXN", "US Dollar / Mexican Peso", 19.42, 4], ["USDZAR", "US Dollar / South African Rand", 18.24, 4],
  ["USDHKD", "US Dollar / Hong Kong Dollar", 7.812, 4], ["USDINR", "US Dollar / Indian Rupee", 84.32, 4],
];

const COMMODITIES: Seed[] = [
  ["WTI", "Crude Oil WTI", 71.28], ["XAUUSD", "Gold Spot", 2651.4], ["BRENT", "Brent Crude Oil", 75.2],
  ["NGAS", "Natural Gas", 2.84, 3], ["COPPER", "Copper", 4.32, 3], ["PLATINUM", "Platinum", 948.2],
  ["PALLADIUM", "Palladium", 1042.5], ["CORN", "Corn", 412.5, 2], ["WHEAT", "Wheat", 542.3, 2],
  ["SOYBEAN", "Soybeans", 1024.5, 2], ["COCOA", "Cocoa", 8240, 2], ["COFFEE", "Coffee", 318.5, 2],
  ["SUGAR", "Sugar", 21.4, 3], ["COTTON", "Cotton", 68.2, 3],
];

const BONDS: Seed[] = [
  ["US10Y", "US 10-Year Treasury", 4.282, 3], ["US2Y", "US 2-Year Treasury", 4.124, 3],
  ["US30Y", "US 30-Year Treasury", 4.512, 3], ["DE10Y", "Germany 10-Year Bund", 2.184, 3],
  ["JP10Y", "Japan 10-Year JGB", 1.082, 3], ["UK10Y", "UK 10-Year Gilt", 4.124, 3],
  ["FR10Y", "France 10-Year OAT", 2.892, 3],
];

function build(className: AssetClass, seeds: Seed[], volumeBase: number): Instrument[] {
  return seeds.map(([symbol, name, base, decimals = 2], index) => ({
    symbol,
    name,
    class: className,
    base,
    decimals,
    volume: Math.round(volumeBase * (1 + ((index * 37) % 100) / 40)),
  }));
}

/** 134 demo instruments across the five specified asset classes. */
export const INSTRUMENTS: Instrument[] = [
  ...build("crypto", CRYPTO, 2_400_000_000),
  ...build("stocks", STOCKS, 840_000_000),
  ...build("forex", FOREX, 1_800_000_000),
  ...build("commodities", COMMODITIES, 320_000_000),
  ...build("bonds", BONDS, 96_000_000),
];

export type Quote = {
  symbol: string;
  name: string;
  class: AssetClass;
  price: number;
  changePct: number;
  changeAbs: number;
  decimals: number;
  volume: number;
};

function symbolSeed(symbol: string) {
  let hash = 2166136261;
  for (let i = 0; i < symbol.length; i += 1) {
    hash ^= symbol.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (Math.abs(hash) % 10000) / 10000;
}

/**
 * Deterministic pseudo-live quote. Prices drift smoothly over time so the demo
 * feels alive without depending on an external feed. A MarketDataProvider can
 * replace this implementation without changing callers.
 */
export function quoteFor(instrument: Instrument, at = Date.now()): Quote {
  const seed = symbolSeed(instrument.symbol);
  const bucket = at / 30000;
  const wave = (t: number) =>
    Math.sin(t * 0.9 + seed * 12) * 0.6 + Math.sin(t * 0.31 + seed * 5) * 0.4;
  const now = wave(bucket);
  const prev = wave(bucket - 1);
  const price = instrument.base * (1 + now * 0.0035);
  const prevPrice = instrument.base * (1 + prev * 0.0035);
  const changeAbs = price - prevPrice;
  const changePct = prevPrice === 0 ? 0 : (changeAbs / prevPrice) * 100;
  return {
    symbol: instrument.symbol,
    name: instrument.name,
    class: instrument.class,
    price,
    changePct,
    changeAbs,
    decimals: instrument.decimals,
    volume: instrument.volume,
  };
}

export function getQuote(symbol: string, at = Date.now()): Quote | null {
  const instrument = INSTRUMENTS.find((item) => item.symbol.toUpperCase() === symbol.toUpperCase());
  return instrument ? quoteFor(instrument, at) : null;
}

export function getQuotes(symbols?: string[]): Quote[] {
  const normalize = (value: string) => value.toUpperCase().replace(/[^A-Z0-9.]/g, "");
  const list = symbols
    ? symbols
        .map((s) => {
          const needle = normalize(s);
          return (
            INSTRUMENTS.find((i) => normalize(i.symbol) === needle) ??
            INSTRUMENTS.find((i) => normalize(`${i.symbol}USD`) === needle) ??
            INSTRUMENTS.find((i) => needle === normalize(`${i.symbol}/USD`))
          );
        })
        .filter((i): i is Instrument => Boolean(i))
    : INSTRUMENTS;
  return list.map((i) => quoteFor(i));
}

/** Deterministic synthetic OHLC candles for the demo charts. */
export function candlesFor(symbol: string, count = 60, intervalMs = 60_000) {
  const instrument = INSTRUMENTS.find((i) => i.symbol.toUpperCase() === symbol.toUpperCase());
  if (!instrument) return [];
  const end = Math.floor(Date.now() / intervalMs) * intervalMs;
  const seed = symbolSeed(symbol);
  let price = instrument.base * (1 - 0.01 * seed);
  return Array.from({ length: count }, (_, index) => {
    const t = end - (count - 1 - index) * intervalMs;
    const drift = Math.sin(index * 0.21 + seed * 9) * 0.0018 + Math.cos(index * 0.07 + seed * 4) * 0.0011;
    const open = price;
    const close = open * (1 + drift);
    const high = Math.max(open, close) * (1 + Math.abs(Math.sin(index + seed * 7)) * 0.0009);
    const low = Math.min(open, close) * (1 - Math.abs(Math.cos(index + seed * 3)) * 0.0009);
    price = close;
    return { time: t, open, high, low, close, volume: Math.round(instrument.volume / 1440) };
  });
}

export function formatPrice(quote: Quote) {
  return quote.price.toLocaleString("en-US", {
    minimumFractionDigits: quote.decimals,
    maximumFractionDigits: quote.decimals,
  });
}

export function formatQuotePrice(price: number, decimals = 2) {
  return price.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatVolume(value: number) {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(2)}K`;
  return String(value);
}
