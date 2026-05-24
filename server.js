import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, normalize } from "node:path";

function loadLocalEnv() {
  for (const fileName of [".env", ".stanleyterminal.env"]) {
    try {
      const envText = readFileSync(new URL(`./${fileName}`, import.meta.url), "utf8");
      for (const line of envText.split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+?)\s*$/);
        if (match && !process.env[match[1]]) {
          process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
        }
      }
    } catch {
      // Local env files are optional. Voice will report a clear error if the key is absent.
    }
  }
}

loadLocalEnv();

const PORT = Number(process.env.PORT || 5173);
const HOST = process.env.HOST || "127.0.0.1";
const PUBLIC_DIR = new URL("./web/", import.meta.url);

const marketSymbols = [
  { symbol: "^GSPC", yahooSymbol: "^GSPC", stooqSymbol: "^spx", kind: "index", displayName: "S&P 500" },
  { symbol: "^IXIC", yahooSymbol: "^IXIC", stooqSymbol: "^ndq", kind: "index", displayName: "NASDAQ" },
  { symbol: "^DJI", yahooSymbol: "^DJI", stooqSymbol: "^dji", kind: "index", displayName: "DOW" },
  { symbol: "AAPL", yahooSymbol: "AAPL", stooqSymbol: "aapl.us", kind: "stock", displayName: "Apple Inc." },
  { symbol: "NVDA", yahooSymbol: "NVDA", stooqSymbol: "nvda.us", kind: "stock", displayName: "NVIDIA Corp." },
  { symbol: "MSFT", yahooSymbol: "MSFT", stooqSymbol: "msft.us", kind: "stock", displayName: "Microsoft Corp." },
  { symbol: "AMZN", yahooSymbol: "AMZN", stooqSymbol: "amzn.us", kind: "stock", displayName: "Amazon.com Inc." },
  { symbol: "META", yahooSymbol: "META", stooqSymbol: "meta.us", kind: "stock", displayName: "Meta Platforms Inc." },
  { symbol: "TSLA", yahooSymbol: "TSLA", stooqSymbol: "tsla.us", kind: "stock", displayName: "Tesla Inc." },
];

const tickerUniverse = [
  { symbol: "AAPL", yahooSymbol: "AAPL", stooqSymbol: "aapl.us", kind: "stock", displayName: "Apple Inc." },
  { symbol: "MSFT", yahooSymbol: "MSFT", stooqSymbol: "msft.us", kind: "stock", displayName: "Microsoft Corp." },
  { symbol: "NVDA", yahooSymbol: "NVDA", stooqSymbol: "nvda.us", kind: "stock", displayName: "NVIDIA Corp." },
  { symbol: "AMZN", yahooSymbol: "AMZN", stooqSymbol: "amzn.us", kind: "stock", displayName: "Amazon.com Inc." },
  { symbol: "META", yahooSymbol: "META", stooqSymbol: "meta.us", kind: "stock", displayName: "Meta Platforms Inc." },
  { symbol: "GOOGL", yahooSymbol: "GOOGL", stooqSymbol: "googl.us", kind: "stock", displayName: "Alphabet Inc." },
  { symbol: "TSLA", yahooSymbol: "TSLA", stooqSymbol: "tsla.us", kind: "stock", displayName: "Tesla Inc." },
  { symbol: "BRK-B", yahooSymbol: "BRK-B", stooqSymbol: "brk-b.us", kind: "stock", displayName: "Berkshire Hathaway Inc." },
  { symbol: "AVGO", yahooSymbol: "AVGO", stooqSymbol: "avgo.us", kind: "stock", displayName: "Broadcom Inc." },
  { symbol: "JPM", yahooSymbol: "JPM", stooqSymbol: "jpm.us", kind: "stock", displayName: "JPMorgan Chase & Co." },
  { symbol: "LLY", yahooSymbol: "LLY", stooqSymbol: "lly.us", kind: "stock", displayName: "Eli Lilly and Co." },
  { symbol: "WMT", yahooSymbol: "WMT", stooqSymbol: "wmt.us", kind: "stock", displayName: "Walmart Inc." },
  { symbol: "NFLX", yahooSymbol: "NFLX", stooqSymbol: "nflx.us", kind: "stock", displayName: "Netflix Inc." },
  { symbol: "AMD", yahooSymbol: "AMD", stooqSymbol: "amd.us", kind: "stock", displayName: "Advanced Micro Devices Inc." },
  { symbol: "COST", yahooSymbol: "COST", stooqSymbol: "cost.us", kind: "stock", displayName: "Costco Wholesale Corp." },
  { symbol: "XOM", yahooSymbol: "XOM", stooqSymbol: "xom.us", kind: "stock", displayName: "Exxon Mobil Corp." },
  { symbol: "UNH", yahooSymbol: "UNH", stooqSymbol: "unh.us", kind: "stock", displayName: "UnitedHealth Group Inc." },
  { symbol: "MSTR", yahooSymbol: "MSTR", stooqSymbol: "mstr.us", kind: "stock", displayName: "MicroStrategy Inc." },
];

const fallbackQuotes = marketSymbols.map((item, index) => ({
  symbol: item.symbol,
  name: item.displayName,
  kind: item.kind,
  price: [5304.72, 16745.3, 38679.36, 193.42, 1008.5, 415.3, 186.21, 496.11, 177.67][index],
  change: 0,
  changePercent: [0.62, 0.95, 0.35, 1.32, 2.75, 0.41, -0.23, 1.1, -0.4][index],
  previousClose: null,
  dayHigh: null,
  dayLow: null,
  volume: null,
  currency: "USD",
  fallback: true,
}));

const symbolSearchCache = new Map();

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

const realtimeInstructions =
  "You are Stanley, a concise voice-first stock market companion. The user is watching a visual market orb. Use tools for current prices, visible stock changes, chart horizons, market snapshots, computed comparisons, and latest company context. If the user asks to open, show, focus on, bring up, or look at a company, call show_stock even if the ticker is not already visible. If they ask about a time horizon like 5 days, 1 month, YTD, or 1 year, call update_time_horizon. If they ask for biggest winners, biggest losers, best performers, worst performers, who is up or down, or comparisons across multiple stocks, call compute_stock_movers. If they ask broadly what is happening in markets without needing a ranking, call refresh_market_snapshot. If they ask why a stock is moving, what is new, what happened today, headlines, or latest company context, call get_latest_stock_context. Keep spoken answers short. Never say you can only access loaded stocks. Never answer a market data question from memory. If a tool returns stale data or no data, say that clearly.";

const realtimeTools = [
  {
    type: "function",
    name: "show_stock",
    description: "Change the visible stock in the Stanley orb by symbol or company name. This can look up stocks beyond the currently visible set.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Stock symbol or company name, like AAPL, Apple, NVDA, Nvidia, MSFT, Microsoft, Amazon, Meta, or Tesla.",
        },
      },
      required: ["query"],
    },
  },
  {
    type: "function",
    name: "update_time_horizon",
    description: "Change the visible chart horizon for the current stock.",
    parameters: {
      type: "object",
      properties: {
        period: { type: "string", description: "One of 1d, 5d, 1m, ytd, or 1y." },
      },
      required: ["period"],
    },
  },
  {
    type: "function",
    name: "get_market_snapshot",
    description: "Return the current loaded market snapshot, indexes, and loaded stocks.",
    parameters: { type: "object", properties: {} },
  },
  {
    type: "function",
    name: "refresh_market_snapshot",
    description: "Refresh and return the latest loaded market quotes and indexes. Use for current market questions.",
    parameters: { type: "object", properties: {} },
  },
  {
    type: "function",
    name: "compute_stock_movers",
    description:
      "Compute winners, losers, best performers, worst performers, or compare stocks over a period using live chart closes. Use this instead of news tools for ranking or calculation questions.",
    parameters: {
      type: "object",
      properties: {
        symbols: {
          type: "array",
          items: { type: "string" },
          description: "Optional stock symbols or company names to compare, such as Google, Alphabet, GOOGL, Apple, or AAPL. Leave empty to use the loaded watch universe.",
        },
        period: {
          type: "string",
          description: "One of 1d, 5d, 1m, ytd, or 1y. Use the visible period if the user does not specify.",
        },
      },
    },
  },
  {
    type: "function",
    name: "get_latest_stock_context",
    description:
      "Fetch the latest quote, chart points, and recent finance headlines for a stock. Use for questions like why is it moving, what happened today, latest on Apple, or current news.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Stock symbol or company name. If omitted, use the currently visible stock.",
        },
      },
    },
  },
];

const sessionConfig = JSON.stringify({
  type: "realtime",
  model: "gpt-realtime-2",
  output_modalities: ["audio"],
  audio: {
    input: {
      transcription: {
        model: "gpt-realtime-whisper",
        language: "en",
      },
    },
    output: {
      voice: "marin",
    },
  },
  instructions: realtimeInstructions,
  tools: realtimeTools,
  tool_choice: "auto",
});

async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2_000_000) {
        req.destroy();
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function toNumber(value) {
  const parsed = Number(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function parseCsvLine(line) {
  const values = [];
  let value = "";
  let quoted = false;

  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) {
      values.push(value);
      value = "";
    } else value += char;
  }

  values.push(value);
  return values;
}

function resolveMarketSymbol(query) {
  const normalized = String(query || "")
    .trim()
    .toLowerCase()
    .replace(/^the\s+/, "")
    .replace(/\b(stock|shares|company|inc|corp|corporation)\b/g, "")
    .replace(/[.$,]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const aliases = new Map([
    ["apple", "AAPL"],
    ["nvidia", "NVDA"],
    ["microsoft", "MSFT"],
    ["amazon", "AMZN"],
    ["meta", "META"],
    ["facebook", "META"],
    ["google", "GOOGL"],
    ["alphabet", "GOOGL"],
    ["tesla", "TSLA"],
    ["s&p", "^GSPC"],
    ["sp 500", "^GSPC"],
    ["s&p 500", "^GSPC"],
    ["nasdaq", "^IXIC"],
    ["dow", "^DJI"],
    ["dow jones", "^DJI"],
  ]);
  const aliased = aliases.get(normalized);
  const normalizedSymbol = normalized.replace(/^\^/, "");

  return [...marketSymbols, ...tickerUniverse].find((item) => {
    const symbol = item.symbol.toLowerCase().replace(/^\^/, "");
    const name = item.displayName.toLowerCase();
    return item.symbol === aliased || symbol === normalizedSymbol || name.includes(normalized);
  });
}

function stooqFromYahooSymbol(symbol) {
  return `${String(symbol || "").toLowerCase()}.us`;
}

async function searchYahooSymbol(query) {
  const normalized = String(query || "").trim();
  if (!normalized) return null;
  const cacheKey = normalized.toLowerCase();
  if (symbolSearchCache.has(cacheKey)) {
    return symbolSearchCache.get(cacheKey);
  }

  const directSymbol = normalized
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/\./g, "-")
    .replace(/[^A-Z0-9-]/g, "");
  if (normalized === directSymbol && /^[A-Z][A-Z0-9-]{0,8}$/.test(directSymbol)) {
    const direct = {
      symbol: directSymbol,
      yahooSymbol: directSymbol,
      stooqSymbol: stooqFromYahooSymbol(directSymbol),
      kind: "stock",
      displayName: directSymbol,
    };
    symbolSearchCache.set(cacheKey, direct);
    return direct;
  }

  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
    normalized,
  )}&quotesCount=8&newsCount=0`;
  const response = await fetchWithTimeout(url, {
    headers: { "User-Agent": "Mozilla/5.0 Stanley Terminal market prototype" },
  });
  if (!response.ok) {
    throw new Error(`Symbol lookup failed for ${normalized} (${response.status})`);
  }

  const payload = await response.json();
  const quote = (payload.quotes || []).find((item) =>
    ["EQUITY", "ETF"].includes(item.quoteType) && item.symbol && !String(item.symbol).includes("="),
  );
  if (!quote) return null;

  const config = {
    symbol: quote.symbol,
    yahooSymbol: quote.symbol,
    stooqSymbol: stooqFromYahooSymbol(quote.symbol),
    kind: quote.quoteType === "ETF" ? "fund" : "stock",
    displayName: quote.longname || quote.shortname || quote.symbol,
  };
  symbolSearchCache.set(cacheKey, config);
  symbolSearchCache.set(String(config.symbol).toLowerCase(), config);
  return config;
}

async function resolveMarketConfig(query) {
  return resolveMarketSymbol(query) || (await searchYahooSymbol(query));
}

function stockUniverse() {
  const combined = [...marketSymbols, ...tickerUniverse].filter((item) => item.kind === "stock" || item.kind === "fund");
  return [...new Map(combined.map((item) => [item.symbol, item])).values()];
}

async function resolveSymbolListAsync(symbols = "") {
  const text = String(symbols || "").trim();
  const values = Array.isArray(symbols)
    ? symbols
    : text.includes(",")
      ? text.split(",").map((item) => item.trim()).filter(Boolean)
      : text.split(/\s+/).map((item) => item.trim()).filter(Boolean);
  if (!values.length) return stockUniverse();
  const resolved = (await Promise.all(values.map((item) => resolveMarketConfig(item)))).filter((item) =>
    ["stock", "fund"].includes(item?.kind),
  );
  const unique = new Map(resolved.map((item) => [item.symbol, item]));
  return unique.size ? [...unique.values()] : stockUniverse();
}

function parsePeriod(period) {
  const normalized = String(period || "1d").trim().toLowerCase();
  if (normalized.includes("year") || normalized === "1y" || normalized === "12m") {
    return { range: "1y", interval: "1d", label: "1Y" };
  }
  if (normalized === "ytd" || normalized.includes("year to date")) {
    return { range: "ytd", interval: "1d", label: "YTD" };
  }
  if (normalized.includes("month") || normalized === "1m" || normalized === "30d") {
    return { range: "1mo", interval: "1d", label: "1M" };
  }
  if (normalized === "5d" || normalized.includes("five")) {
    return { range: "5d", interval: "15m", label: "5D" };
  }
  return { range: "1d", interval: "5m", label: "1D" };
}

function computeReturnPercent(points = [], fallbackChangePercent = null) {
  const closes = points.map((point) => point.close).filter((value) => typeof value === "number" && Number.isFinite(value));
  const first = closes.find((value) => value > 0);
  const last = closes.at(-1);
  if (typeof first === "number" && typeof last === "number" && first > 0) {
    return ((last - first) / first) * 100;
  }
  return typeof fallbackChangePercent === "number" ? fallbackChangePercent : null;
}

function fallbackMarketStatus(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const weekday = values.weekday;
  const minutes = Number(values.hour) * 60 + Number(values.minute);
  const isWeekday = !["Sat", "Sun"].includes(weekday);
  const isRegular = isWeekday && minutes >= 9 * 60 + 30 && minutes < 16 * 60;
  const isPreMarket = isWeekday && minutes >= 4 * 60 && minutes < 9 * 60 + 30;
  const isAfterHours = isWeekday && minutes >= 16 * 60 && minutes < 20 * 60;
  if (isRegular) return { state: "REGULAR", label: "Market open", isOpen: true };
  if (isPreMarket) return { state: "PRE", label: "Pre-market", isOpen: false };
  if (isAfterHours) return { state: "POST", label: "After hours", isOpen: false };
  return { state: "CLOSED", label: "Market closed", isOpen: false };
}

function marketStatusFromQuotes(quotes = []) {
  const state = quotes.find((quote) => quote?.marketState)?.marketState;
  if (state === "REGULAR") return { state, label: "Market open", isOpen: true };
  if (state === "PRE" || state === "PREPRE") return { state, label: "Pre-market", isOpen: false };
  if (state === "POST" || state === "POSTPOST") return { state, label: "After hours", isOpen: false };
  if (state === "CLOSED") return { state, label: "Market closed", isOpen: false };
  return fallbackMarketStatus();
}

function companyTerms(config) {
  const base = [config.symbol, config.displayName];
  const aliases = {
    AAPL: ["apple", "iphone", "mac"],
    NVDA: ["nvidia", "ai chip", "gpu"],
    MSFT: ["microsoft", "azure", "openai"],
    AMZN: ["amazon", "aws"],
    META: ["meta", "facebook", "instagram", "whatsapp", "threads", "metaverse"],
    TSLA: ["tesla", "elon", "model y", "ev"],
  };
  return [...base, ...(aliases[config.symbol] || [])]
    .flatMap((term) => String(term).toLowerCase().split(/[^a-z0-9]+/))
    .filter((term) => term.length > 2 && !["inc", "corp", "com", "platforms"].includes(term));
}

function scoreNewsRelevance(config, item) {
  const text = `${item.title || ""} ${item.summary || ""}`.toLowerCase();
  return companyTerms(config).reduce((score, term) => score + (text.includes(term) ? 1 : 0), 0);
}

function scoreTitleRelevance(config, item) {
  const text = String(item.title || "").toLowerCase();
  return companyTerms(config).reduce((score, term) => score + (text.includes(term) ? 1 : 0), 0);
}

function decodeXml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/<[^>]*>/g, "")
    .trim();
}

function extractTag(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeXml(match[1]) : "";
}

async function fetchYahooChart(config, period = "1d") {
  const parsed = parsePeriod(period);
  const url = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    config.yahooSymbol,
  )}?range=${parsed.range}&interval=${parsed.interval}`;
  const response = await fetchWithTimeout(url, {
    headers: { "User-Agent": "Mozilla/5.0 Stanley Terminal market prototype" },
  });

  if (!response.ok) {
    throw new Error(`Yahoo request failed for ${config.symbol} (${response.status})`);
  }

  const payload = await response.json();
  const result = payload.chart?.result?.[0];
  const meta = result?.meta;
  const closes = result?.indicators?.quote?.[0]?.close || [];
  const timestamps = result?.timestamp || [];

  if (!meta || typeof meta.regularMarketPrice !== "number") {
    throw new Error(`No Yahoo data returned for ${config.symbol}`);
  }

  const price = meta.regularMarketPrice;
  const previousClose = meta.previousClose ?? meta.chartPreviousClose ?? null;
  const change = typeof previousClose === "number" ? price - previousClose : null;
  const changePercent = previousClose ? (change / previousClose) * 100 : null;
  const points = closes
    .map((close, index) =>
      typeof close === "number"
        ? {
            date: timestamps[index] ? new Date(timestamps[index] * 1000).toISOString() : null,
            close,
          }
        : null,
    )
    .filter(Boolean);

  return {
    symbol: config.symbol,
    name: config.displayName,
    kind: config.kind,
    price,
    change,
    changePercent,
    previousClose,
    dayHigh: meta.regularMarketDayHigh ?? null,
    dayLow: meta.regularMarketDayLow ?? null,
    volume: meta.regularMarketVolume ?? null,
    currency: meta.currency || "USD",
    quoteTime: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
    marketState: meta.marketState || null,
    period: parsed.label,
    points,
    source: "Yahoo chart",
  };
}

async function fetchStooqQuote(config) {
  const url = `https://stooq.com/q/l/?s=${encodeURIComponent(config.stooqSymbol)}&f=sd2t2ohlcv&h&e=csv`;
  const response = await fetchWithTimeout(url, {
    headers: { "User-Agent": "Mozilla/5.0 Stanley Terminal market prototype" },
  });

  if (!response.ok) {
    throw new Error(`Stooq request failed for ${config.symbol} (${response.status})`);
  }

  const rows = (await response.text()).trim().split(/\r?\n/);
  const fields = parseCsvLine(rows[1] || "");
  const open = toNumber(fields[3]);
  const close = toNumber(fields[6]);

  if (close === null) {
    throw new Error(`No Stooq data returned for ${config.symbol}`);
  }

  const change = open === null ? null : close - open;
  return {
    symbol: config.symbol,
    name: config.displayName,
    kind: config.kind,
    price: close,
    change,
    changePercent: open ? (change / open) * 100 : null,
    previousClose: null,
    dayHigh: toNumber(fields[4]),
    dayLow: toNumber(fields[5]),
    volume: toNumber(fields[7]),
    currency: "USD",
    quoteTime: `${fields[1]} ${fields[2]}`.trim(),
    marketState: null,
    points: [],
    source: "Stooq quote CSV",
  };
}

async function fetchMarketQuote(config, period = "1d") {
  try {
    return await fetchYahooChart(config, period);
  } catch {
    return fetchStooqQuote(config);
  }
}

async function fetchMarkets() {
  const results = await Promise.allSettled(marketSymbols.map((config) => fetchMarketQuote(config)));
  const errors = [];
  const quotes = results.map((result, index) => {
    if (result.status === "fulfilled") return result.value;
    errors.push(`${marketSymbols[index].symbol}: ${result.reason.message}`);
    return fallbackQuotes[index];
  });

  return {
    source: errors.length ? "Partial live data with fallback quotes" : "Yahoo chart primary, Stooq backup",
    fetchedAt: new Date().toISOString(),
    stale: errors.length > 0,
    errors,
    marketStatus: marketStatusFromQuotes(quotes),
    quotes,
  };
}

async function fetchTickerTape() {
  const indexResults = await Promise.allSettled(marketSymbols.filter((config) => config.kind === "index").map((config) => fetchMarketQuote(config)));
  const stockResults = await Promise.allSettled(tickerUniverse.map((config) => fetchMarketQuote(config)));
  const errors = [];
  const indexes = indexResults.map((result, index) => {
    if (result.status === "fulfilled") return result.value;
    errors.push(`${marketSymbols[index].symbol}: ${result.reason.message}`);
    return null;
  });
  const stocks = stockResults.map((result, index) => {
    if (result.status === "fulfilled") return result.value;
    errors.push(`${tickerUniverse[index].symbol}: ${result.reason.message}`);
    return null;
  });
  const topStocks = stocks
    .filter((quote) => quote && typeof quote.changePercent === "number")
    .sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent))
    .slice(0, 12);

  return {
    source: "Yahoo chart primary, Stooq backup",
    fetchedAt: new Date().toISOString(),
    stale: errors.length > 0,
    errors,
    marketStatus: marketStatusFromQuotes([...indexes.filter(Boolean), ...topStocks]),
    items: [...indexes.filter(Boolean), ...topStocks],
  };
}

async function fetchHistory(symbolQuery, periodQuery) {
  const config = await resolveMarketConfig(symbolQuery);
  if (!config) {
    throw new Error(`Unknown stock or index: ${symbolQuery}`);
  }

  const quote = await fetchMarketQuote(config, periodQuery);
  return quote;
}

async function fetchComparison(symbolsQuery, periodQuery) {
  const period = parsePeriod(periodQuery);
  const configs = await resolveSymbolListAsync(symbolsQuery);
  const results = await Promise.allSettled(configs.map((config) => fetchMarketQuote(config, periodQuery)));
  const errors = [];
  const quotes = results
    .map((result, index) => {
      if (result.status !== "fulfilled") {
        errors.push(`${configs[index].symbol}: ${result.reason.message}`);
        return null;
      }
      const quote = result.value;
      const returnPercent = computeReturnPercent(quote.points, quote.changePercent);
      return {
        ...quote,
        returnPercent,
        computedFrom: quote.points?.length >= 2 ? "chart closes" : "latest quote change",
      };
    })
    .filter(Boolean)
    .sort((a, b) => (b.returnPercent ?? -Infinity) - (a.returnPercent ?? -Infinity));

  return {
    period: period.label,
    source: "Yahoo chart primary, Stooq backup",
    fetchedAt: new Date().toISOString(),
    stale: errors.length > 0,
    errors,
    ranked: quotes,
    winners: quotes.slice(0, 3),
    losers: quotes.slice(-3).reverse(),
    instruction:
      "Use returnPercent for ranking. The UI already shows the computed winners and losers, so keep the spoken answer concise.",
  };
}

async function fetchNews(symbolQuery) {
  const config = await resolveMarketConfig(symbolQuery);
  if (!config) {
    throw new Error(`Unknown stock or index: ${symbolQuery}`);
  }

  const url = `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(
    config.yahooSymbol,
  )}&region=US&lang=en-US`;
  const response = await fetchWithTimeout(url, {
    headers: { "User-Agent": "Mozilla/5.0 Stanley Terminal market prototype" },
  });

  if (!response.ok) {
    throw new Error(`News request failed for ${config.symbol} (${response.status})`);
  }

  const xml = await response.text();
  const rawItems = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map((match) => ({
    title: extractTag(match[0], "title"),
    summary: extractTag(match[0], "description"),
    link: extractTag(match[0], "link"),
    publishedAt: extractTag(match[0], "pubDate"),
  }));
  const scoredItems = rawItems
    .map((item) => ({
      ...item,
      relevanceScore: scoreNewsRelevance(config, item),
      titleRelevanceScore: scoreTitleRelevance(config, item),
    }))
    .sort((a, b) => b.relevanceScore - a.relevanceScore);
  const titleMatchedItems = scoredItems.filter((item) => item.titleRelevanceScore > 0);
  const relevantItems = titleMatchedItems.length >= 3 ? titleMatchedItems : scoredItems.filter((item) => item.relevanceScore > 1);
  const items = (relevantItems.length ? relevantItems : scoredItems).slice(0, 6);

  return {
    symbol: config.symbol,
    name: config.displayName,
    fetchedAt: new Date().toISOString(),
    source: "Yahoo Finance RSS",
    filtered: relevantItems.length > 0,
    fallback: relevantItems.length === 0,
    items,
  };
}

async function createRealtimeCall(sdp) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not set for the local server.");
  }

  const formData = new FormData();
  formData.set("sdp", sdp);
  formData.set("session", sessionConfig);

  const response = await fetch("https://api.openai.com/v1/realtime/calls", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: formData,
  });
  const answerSdp = await response.text();

  if (!response.ok) {
    throw new Error(`OpenAI Realtime call failed (${response.status}): ${answerSdp}`);
  }

  return answerSdp;
}

async function serveStatic(req, res) {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const requestedPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const safePath = normalize(requestedPath).replace(/^(\.\.[/\\])+/, "");
  const fileUrl = new URL(`.${safePath}`, PUBLIC_DIR);

  if (!fileUrl.href.startsWith(PUBLIC_DIR.href)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const file = await readFile(fileUrl);
    res.writeHead(200, { "Content-Type": contentTypes[extname(fileUrl.pathname)] || "application/octet-stream" });
    res.end(req.method === "HEAD" ? undefined : file);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/api/markets") {
      const markets = await fetchMarkets();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(markets));
      return;
    }

    if (req.method === "GET" && req.url === "/api/ticker") {
      const ticker = await fetchTickerTape();
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(ticker));
      return;
    }

    if (req.method === "GET" && req.url?.startsWith("/api/history")) {
      const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
      const symbol = url.searchParams.get("symbol") || "AAPL";
      const period = url.searchParams.get("period") || "1d";
      const history = await fetchHistory(symbol, period);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(history));
      return;
    }

    if (req.method === "GET" && req.url?.startsWith("/api/compare")) {
      const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
      const symbols = url.searchParams.get("symbols") || "";
      const period = url.searchParams.get("period") || "1d";
      const comparison = await fetchComparison(symbols, period);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(comparison));
      return;
    }

    if (req.method === "GET" && req.url?.startsWith("/api/news")) {
      const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
      const symbol = url.searchParams.get("symbol") || "AAPL";
      const news = await fetchNews(symbol);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(news));
      return;
    }

    if (req.method === "POST" && req.url === "/session") {
      const sdp = await readBody(req);
      const answerSdp = await createRealtimeCall(sdp);
      res.writeHead(200, { "Content-Type": "application/sdp" });
      res.end(answerSdp);
      return;
    }

    await serveStatic(req, res);
  } catch (error) {
    console.error(`[server] ${req.method} ${req.url}: ${error.message}`);
    res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: error.message }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Stanley Terminal web running at http://${HOST}:${PORT}`);
});
