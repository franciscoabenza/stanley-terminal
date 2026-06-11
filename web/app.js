import * as THREE from "https://unpkg.com/three@0.164.1/build/three.module.js";

window.stanleyDebug = { loading: true };

let quotes = [
  {
    symbol: "^DJI",
    company: "Dow Jones Industrial Average",
    price: "38,679.36",
    trend: "+0.35%",
    open: "38,542.21",
    range: "38,420.10 - 38,790.44",
    volume: "n/a",
    thinking: "1D live signal",
    points: [97, 92.5, 101.5, 100, 109, 104.5, 112, 107.5, 115, 106, 110.5, 118, 121, 116.5, 124, 119.5, 127, 122.5, 130, 125.5],
    raw: null,
  },
  {
    symbol: "^GSPC",
    company: "S&P 500",
    price: "5,304.72",
    trend: "+0.62%",
    open: "5,287.33",
    range: "5,281.20 - 5,318.90",
    volume: "n/a",
    thinking: "1D live signal",
    points: [106, 103, 98.5, 100, 91, 94, 88, 86.5, 82, 85, 79, 76, 73, 77.5, 71.5, 68.5, 64, 67, 61, 58],
    raw: null,
  },
  {
    symbol: "^IXIC",
    company: "NASDAQ Composite",
    price: "16,745.30",
    trend: "+0.95%",
    open: "16,689.42",
    range: "16,640.20 - 16,812.10",
    volume: "n/a",
    thinking: "1D live signal",
    points: [118, 113.5, 109, 112, 104.5, 101.5, 95.5, 100, 91, 88, 92.5, 83.5, 79, 73, 76, 68.5, 64, 59.5, 56.5, 52],
    raw: null,
  },
];

const supportedPeriods = new Map([
  ["1D", "1d"],
  ["5D", "5d"],
  ["1M", "1m"],
  ["YTD", "ytd"],
  ["1Y", "1y"],
]);

const periodAliases = new Map([
  ["1", "1d"],
  ["d", "1d"],
  ["day", "1d"],
  ["daily", "1d"],
  ["today", "1d"],
  ["1 day", "1d"],
  ["1d", "1d"],
  ["5", "5d"],
  ["5 day", "5d"],
  ["5 days", "5d"],
  ["five day", "5d"],
  ["five days", "5d"],
  ["5d", "5d"],
  ["month", "1m"],
  ["monthly", "1m"],
  ["1 month", "1m"],
  ["one month", "1m"],
  ["1m", "1m"],
  ["ytd", "ytd"],
  ["year to date", "ytd"],
  ["year-to-date", "ytd"],
  ["year", "1y"],
  ["yearly", "1y"],
  ["1 year", "1y"],
  ["one year", "1y"],
  ["1y", "1y"],
]);

function normalizePeriod(period = currentPeriod) {
  const compact = String(period || currentPeriod)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  return periodAliases.get(compact) || supportedPeriods.get(compact.toUpperCase()) || "1d";
}

function periodDisplayLabel(period = currentPeriod) {
  const normalized = normalizePeriod(period);
  return [...supportedPeriods.entries()].find(([, value]) => value === normalized)?.[0] || "1D";
}

const chartBounds = {
  left: 2,
  width: 358,
  top: 40,
  middle: 88,
  bottom: 136,
  timeY: 162,
  labelX: 376,
};

let marketData = [];
let currentPeriod = "1d";
let marketFetchedAt = "";
let marketSource = "Sample quotes";
let pc;
let dc;
let localStream;
let micMuted = false;
let orbMode = "compact";
let targetOrbScale = 1;

const canvas = document.querySelector("#orb-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0, 7.4);

const ringGroup = new THREE.Group();
scene.add(ringGroup);

const globeGroup = new THREE.Group();
ringGroup.add(globeGroup);

const silhouetteRing = createGradientRing(2.15, 420, 0.58);
ringGroup.add(silhouetteRing);

const glowRing = createGradientRing(2.15, 420, 0.18);
glowRing.scale.setScalar(1.004);
glowRing.material.transparent = true;
glowRing.material.opacity = 0.32;
ringGroup.add(glowRing);

const sweepGroup = new THREE.Group();
ringGroup.add(sweepGroup);

const mainSweepRing = createGradientRing(2.15, 520, 0.82);
sweepGroup.add(mainSweepRing);

const mainSweepGlow = createGradientRing(2.15, 520, 0.22);
mainSweepGlow.scale.setScalar(1.006);
sweepGroup.add(mainSweepGlow);

const mainSweepHalo = createGradientRing(2.15, 520, 0.12);
mainSweepHalo.scale.setScalar(1.016);
sweepGroup.add(mainSweepHalo);

const sweepTrails = Array.from({ length: 3 }, (_, index) => {
  const group = new THREE.Group();
  const trailRing = createGradientRing(2.15, 460, 0.055 - index * 0.012);
  const trailGlow = createGradientRing(2.15, 460, 0.032 - index * 0.006);
  trailGlow.scale.setScalar(1.004 + index * 0.0015);
  group.add(trailGlow);
  group.add(trailRing);
  group.visible = false;
  ringGroup.add(group);
  return group;
});

const meridians = Array.from({ length: 3 }, (_, index) => {
  const ring = createGradientRing(2.15, 420, 0.065);
  ring.rotation.y = Math.PI / 2 + ((index - 1) * Math.PI) / 7;
  globeGroup.add(ring);
  return ring;
});

const latitudeLines = [-0.36, 0.36].map((offset) => {
  const ring = createLatitudeRing(2.15, offset, 320, 0.045);
  globeGroup.add(ring);
  return ring;
});

const brightArc = createArc(2.15, 0.42);
sweepGroup.add(brightArc);

const edgeArc = createArc(2.15, 0.2, 0x8df8ff, 0.72);
sweepGroup.add(edgeArc);

const ambient = new THREE.PointLight(0x9ff8ff, 4.5, 11);
ambient.position.set(0.8, 1.2, 3);
scene.add(ambient);

let width = 0;
let height = 0;
let activeQuote = 0;
let focusedQuote = 0;
let globeAngle = 0;
let sweepAngle = 0;
let lastTime = 0;
let requestMode = false;
let requestStartedAt = 0;
let transitionQueued = false;
let contentRevealed = false;
let requestedQuote = null;
let queuedQuoteRequest = null;
let loadingMode = true;
let loadingStartedAt = performance.now() * 0.001;
let lastChangeAt = 0;
let ambientHoldUntil = 0;
let requestStartAngle = 0;
let idleSweepOffset = 0;
let recovering = false;
let recoveryStartedAt = 0;
let voiceLogEntries = [];

const globeLineSpeed = 0.035;
const ambientChangeSeconds = 5;
const rangeInteractionHoldSeconds = 120;
const requestDurationSeconds = 2.28;
const requestRevealProgress = 0.58;
const requestContentRevealProgress = 0.72;
const requestSpinRevolutions = 2;
const recoveryDurationSeconds = 0.42;
const introWelcomeSeconds = 1;
const firstVisitRevealDelaySeconds = 1.7;

function createGradientRing(radius, segments, opacity) {
  const positions = [];
  const colors = [];

  for (let index = 0; index <= segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2;
    const color = new THREE.Color();
    const coolShift = (Math.sin(angle * 2.0 + 0.8) + 1) / 2;
    color.setHSL(0.52 + coolShift * 0.18, 0.78, 0.72 + coolShift * 0.2);
    positions.push(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    colors.push(color.r, color.g, color.b);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));

  return new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
}

function createLatitudeRing(radius, yOffset, segments, opacity) {
  const latitudeRadius = Math.sqrt(radius * radius - yOffset * yOffset);
  const positions = [];
  const colors = [];

  for (let index = 0; index <= segments; index += 1) {
    const angle = (index / segments) * Math.PI * 2;
    const color = new THREE.Color(0xaeefff);
    positions.push(Math.cos(angle) * latitudeRadius, yOffset, Math.sin(angle) * latitudeRadius);
    colors.push(color.r, color.g, color.b);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));

  return new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
}

function createArc(radius, span, color = 0xffffff, opacity = 0.9) {
  const geometry = new THREE.BufferGeometry();
  const points = new Array(72).fill(null).map((_, index) => {
    const angle = (index / 71) * span;
    return new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, 0.006);
  });
  geometry.setFromPoints(points);

  return new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
}

function resize() {
  width = window.innerWidth;
  height = window.innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  targetOrbScale = targetScaleForMode();
}

function animate(time = 0) {
  const t = time * 0.001;
  const delta = Math.min(t - lastTime, 0.05);
  lastTime = t;

  if (!requestMode && !transitionQueued && t > ambientHoldUntil && t - lastChangeAt > ambientChangeSeconds) {
    startRequest();
  }

  globeAngle += delta * globeLineSpeed;
  let recoveryProgress = 0;

  if (requestMode) {
    const progress = clamp((t - requestStartedAt) / requestDurationSeconds, 0, 1);
    const spinDistance = Math.PI * 2 * requestSpinRevolutions;
    sweepAngle = requestStartAngle + spinDistance * easeInOutCubic(progress);

    if (progress > requestRevealProgress && !transitionQueued) {
      transitionQueued = true;
      const wasAmbientChange = requestedQuote === null;
      activeQuote = requestedQuote ?? (activeQuote + 1) % quotes.length;
      if (wasAmbientChange) {
        focusedQuote = activeQuote;
      }
      requestedQuote = null;
      setQuote(activeQuote, null, { reveal: false });
    }

    if (progress > requestContentRevealProgress && transitionQueued && !contentRevealed) {
      contentRevealed = true;
      revealQuoteContent();
    }

    if (progress >= 1) {
      if (transitionQueued && !contentRevealed) {
        contentRevealed = true;
        revealQuoteContent();
      }
      requestMode = false;
      recovering = true;
      recoveryStartedAt = t;
      idleSweepOffset = sweepAngle - Math.sin(t * 0.46) * 0.075;
      lastChangeAt = t;
    }
  } else if (recovering) {
    const progress = clamp((t - recoveryStartedAt) / recoveryDurationSeconds, 0, 1);
    recoveryProgress = progress;
    sweepAngle = idleSweepOffset + Math.sin(t * 0.46) * 0.075;

    if (progress >= 1) {
      recovering = false;
      transitionQueued = false;
      contentRevealed = false;
      if (queuedQuoteRequest !== null && queuedQuoteRequest !== activeQuote) {
        const nextQuote = queuedQuoteRequest;
        queuedQuoteRequest = null;
        startRequest(nextQuote);
      } else {
        queuedQuoteRequest = null;
      }
    }
  } else {
    sweepAngle = idleSweepOffset + Math.sin(t * 0.46) * 0.075;
  }

  globeGroup.rotation.y = globeAngle;
  sweepGroup.rotation.y = sweepAngle;
  sweepGroup.rotation.z = requestMode || recovering ? 0 : Math.sin(t * 0.32) * 0.012;
  const transitionEnergy = requestMode ? 1 : recovering ? 1 - easeInOutCubic(recoveryProgress) : 0;
  const trailConvergence = requestMode ? 1 : transitionEnergy;
  sweepTrails.forEach((trail, index) => {
    const offset = (index + 1) * 0.045 * easeOutCubic(trailConvergence);
    trail.visible = transitionEnergy > 0.02;
    trail.rotation.y = sweepAngle - offset;
    trail.rotation.z = Math.sin(t * 7 + index) * 0.006 * transitionEnergy;
    trail.scale.setScalar(1 + index * 0.0015 * transitionEnergy);
    trail.children.forEach((line) => {
      line.material.opacity = (0.075 / (index + 1)) * Math.pow(transitionEnergy, 1.35);
    });
  });
  silhouetteRing.material.opacity = 0.08 + Math.sin(t * 0.8) * 0.018;
  glowRing.material.opacity = 0.045 + Math.sin(t * 1.2) * 0.014;
  mainSweepRing.material.opacity = lerp(0.76, 1, transitionEnergy);
  mainSweepGlow.material.opacity = lerp(0.28, 0.58, transitionEnergy);
  mainSweepHalo.material.opacity = lerp(0.13, 0.34, transitionEnergy);
  brightArc.material.opacity = lerp(0.78, 0.98, transitionEnergy);
  edgeArc.material.opacity = lerp(0.56, 0.82, transitionEnergy);
  brightArc.rotation.z = t * 0.95 + 0.55;
  edgeArc.rotation.z = -t * 0.72 + 2.35;

  const loadingPulse = loadingMode ? 0.5 + Math.sin((t - loadingStartedAt) * 2.1) * 0.5 : 0;
  const loadingLineBoost = loadingMode ? 0.24 + loadingPulse * 0.08 : 0;

  meridians.forEach((ring, index) => {
    ring.material.opacity = loadingLineBoost || 0.035 + Math.sin(t * 1.1 + index) * 0.01;
  });

  latitudeLines.forEach((ring, index) => {
    ring.material.opacity = loadingMode ? 0.18 + loadingPulse * 0.06 : 0.03 + Math.sin(t * 1.2 + index) * 0.008;
  });

  const nextScale = lerp(ringGroup.scale.x, targetOrbScale, 0.075);
  ringGroup.scale.setScalar(nextScale);

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

function holdAmbientRotation(seconds = rangeInteractionHoldSeconds) {
  ambientHoldUntil = performance.now() * 0.001 + seconds;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function lerp(start, end, progress) {
  return start + (end - start) * progress;
}

function easeInOutCubic(progress) {
  return progress < 0.5 ? 4 * progress * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
}

function easeOutCubic(progress) {
  return 1 - Math.pow(1 - progress, 3);
}

function buildPath(points) {
  const xStep = chartBounds.width / (points.length - 1);
  return points
    .map((y, index) => `${index === 0 ? "M" : "L"} ${chartBounds.left + index * xStep} ${y}`)
    .join(" ");
}

function formatNumber(value, digits = 2) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "n/a";
  }
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function formatCompact(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "n/a";
  }
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function formatPercent(value) {
  const amount = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return `${amount >= 0 ? "+" : ""}${formatNumber(amount)}%`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function chartYValues(points, fallback) {
  const closes = (points || []).map((point) => point.close).filter((value) => typeof value === "number");
  if (closes.length < 2) {
    return fallback;
  }

  const sample = closes.slice(-24);
  const anchor = sample.find((value) => value > 0) || sample[0];
  const percentMoves = sample.map((close) => ((close - anchor) / anchor) * 100);
  const minMove = Math.min(...percentMoves);
  const maxMove = Math.max(...percentMoves);
  const moveRange = maxMove - minMove;
  const minVisibleRange = 1.1;
  const paddedRange = Math.max(moveRange * 1.35, minVisibleRange);
  const midpoint = (maxMove + minMove) / 2;
  const min = midpoint - paddedRange / 2;
  const max = midpoint + paddedRange / 2;
  const chartHeight = chartBounds.bottom - chartBounds.top;
  return percentMoves.map((move) => chartBounds.bottom - ((move - min) / (max - min)) * chartHeight);
}

function chartPriceScale(points, fallback) {
  const closes = (points || []).map((point) => point.close).filter((value) => typeof value === "number");
  if (closes.length < 2) {
    return fallback?.chartScale || [];
  }

  const sample = closes.slice(-24);
  const min = Math.min(...sample);
  const max = Math.max(...sample);
  const midpoint = min + (max - min) / 2;
  return [
    { y: chartBounds.top, value: max },
    { y: chartBounds.middle, value: midpoint },
    { y: chartBounds.bottom, value: min },
  ];
}

function chartTimeLabels(period = currentPeriod) {
  const normalized = normalizePeriod(period);
  const labels =
    normalized === "1y"
      ? ["1Y AGO", "6M", "NOW"]
      : normalized === "ytd"
        ? ["JAN", "MID", "NOW"]
        : normalized === "1m"
          ? ["30D", "15D", "NOW"]
          : normalized === "5d"
            ? ["5D", "3D", "NOW"]
            : ["OPEN", "MIDDAY", "NOW"];
  return [
    { x: chartBounds.left, anchor: "start", label: labels[0] },
    { x: chartBounds.left + chartBounds.width / 2, anchor: "middle", label: labels[1] },
    { x: chartBounds.left + chartBounds.width, anchor: "end", label: labels[2] },
  ];
}

function toUiQuote(raw, fallback = quotes[0]) {
  const periodLabel = periodDisplayLabel(raw.period || currentPeriod);
  return {
    symbol: raw.symbol,
    displaySymbol: marketLabel(raw.symbol),
    company: raw.name,
    price: formatNumber(raw.price),
    trend: formatPercent(raw.changePercent),
    open: formatNumber(raw.previousClose ?? raw.price - (raw.change ?? 0)),
    range:
      typeof raw.dayLow === "number" && typeof raw.dayHigh === "number"
        ? `${formatNumber(raw.dayLow)} - ${formatNumber(raw.dayHigh)}`
        : fallback.range,
    volume: formatCompact(raw.volume),
    periodLabel,
    thinking: `${periodLabel} live signal`,
    points: chartYValues(raw.points, fallback.points),
    chartScale: chartPriceScale(raw.points, fallback),
    raw,
  };
}

function targetScaleForMode() {
  const mobile = width < 760;
  if (orbMode === "expanded") return mobile ? 0.74 : 1;
  if (orbMode === "context") return mobile ? 0.7 : 0.9;
  return mobile ? 0.56 : 0.74;
}

function setOrbMode(mode) {
  orbMode = mode;
  document.querySelector(".terminal-shell")?.setAttribute("data-orb-size", mode);
  targetOrbScale = targetScaleForMode();
}

function setLoadingMode(active, label = "Getting info") {
  loadingMode = active;
  loadingStartedAt = performance.now() * 0.001;
  document.querySelector(".terminal-shell")?.classList.toggle("is-loading", active);
  document.querySelector("#thinking-label").textContent = label;
}

function revealIntroChrome() {
  document.querySelector(".terminal-shell")?.classList.remove("is-intro");
}

function showStockView() {
  const core = document.querySelector("#market-core");
  core.classList.remove("context-mode");
  document.querySelector("#context-view").hidden = true;
  document.querySelector("#stock-view").hidden = false;
  setOrbMode("compact");
}

function showContextView({ mode = "expanded", kicker, title, summary, rows }) {
  const core = document.querySelector("#market-core");
  document.querySelector("#stock-view").hidden = true;
  document.querySelector("#context-view").hidden = false;
  core.classList.add("context-mode");
  document.querySelector("#context-kicker").textContent = kicker;
  document.querySelector("#context-title").textContent = title;
  document.querySelector("#context-summary").textContent = summary || "";
  document.querySelector("#context-list").innerHTML = rows.join("");
  document.querySelector("#thinking-label").textContent = kicker;
  setOrbMode(mode);
}

function miniChartPath(points = []) {
  const closes = points.map((point) => point.close).filter((value) => typeof value === "number");
  const sample = closes.length >= 2 ? closes.slice(-18) : [0, 1, 0.5, 1.2, 0.9, 1.4, 1.1];
  const min = Math.min(...sample);
  const max = Math.max(...sample);
  const range = max - min || 1;
  return sample
    .map((close, index) => {
      const x = (index / Math.max(sample.length - 1, 1)) * 108 + 2;
      const y = 30 - ((close - min) / range) * 24;
      return `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

function stockContextRow(quote) {
  const change = typeof quote.returnPercent === "number" ? quote.returnPercent : typeof quote.changePercent === "number" ? quote.changePercent : 0;
  const source = quote.computedFrom ? ` · ${quote.computedFrom}` : "";
  return `
    <article class="context-row">
      <div class="context-symbol">
        <strong>${escapeHtml(marketLabel(quote.symbol))}</strong>
        <span class="${change < 0 ? "negative" : ""}">${formatPercent(change)}</span>
      </div>
      <div class="context-detail">
        <strong>${escapeHtml(quote.name)}</strong>
        <p>${formatNumber(quote.price)} USD · Volume ${formatCompact(quote.volume)}${source}</p>
      </div>
      <svg class="mini-chart" viewBox="0 0 112 34" aria-hidden="true">
        <path d="${miniChartPath(quote.points)}"></path>
      </svg>
    </article>
  `;
}

function newsContextRow(item) {
  return `
    <article class="context-row">
      <div class="context-symbol">
        <strong>News</strong>
        <span>${item.publishedAt ? new Date(item.publishedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Latest"}</span>
      </div>
      <div class="context-detail">
        <strong>${escapeHtml(item.title || "Market update")}</strong>
        <p>${escapeHtml(item.summary || "No summary available.")}</p>
      </div>
      <svg class="mini-chart" viewBox="0 0 112 34" aria-hidden="true">
        <path d="${miniChartPath(quotes[activeQuote]?.raw?.points)}"></path>
      </svg>
    </article>
  `;
}

function renderMarketMovers(snapshot = marketSnapshot()) {
  const stocks = (snapshot.stocks || quotes.map((quote) => quote.raw || quote))
    .filter((quote) => quote && typeof quote.changePercent === "number")
    .sort((a, b) => b.changePercent - a.changePercent);
  const winners = stocks.slice(0, 3);
  const losers = stocks.slice(-3).reverse();
  showContextView({
    mode: "expanded",
    kicker: "Market breadth",
    title: "Winners and losers",
    summary: "Top movers from the currently loaded live market list.",
    rows: [...winners.map(stockContextRow), ...losers.map(stockContextRow)],
  });
}

function renderComputedMovers(result) {
  const rows = result?.ranked?.length ? result.ranked : [...(result?.winners || []), ...(result?.losers || [])];
  const period = result?.period || currentPeriod.toUpperCase();
  showContextView({
    mode: "expanded",
    kicker: `${period} computed signal`,
    title: "Winners and losers",
    summary: `Ranked from live chart data across the loaded watch universe. ${result?.stale ? "Some quotes used backup data." : ""}`.trim(),
    rows: rows.map(stockContextRow),
  });
}

function renderNewsContext(result) {
  const quote = result?.quote;
  const news = result?.news;
  showContextView({
    mode: "context",
    kicker: "Latest context",
    title: quote?.symbol ? `${marketLabel(quote.symbol)} headlines` : "Latest headlines",
    summary: quote?.price
      ? `${quote.name} is at ${formatNumber(quote.price)} with a ${formatPercent(quote.changePercent)} move. ${
          news?.fallback ? "No tightly matched headlines came back from the feed." : "Headlines are filtered for this ticker."
        }`
      : "Recent finance headlines from the live context tool.",
    rows: (news?.items || []).slice(0, 5).map(newsContextRow),
  });
}

function findQuoteIndex(query) {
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
    ["tesla", "TSLA"],
  ]);
  const aliased = aliases.get(normalized);

  return quotes.findIndex((quote) => {
    const symbol = quote.symbol.toLowerCase();
    const company = quote.company.toLowerCase();
    return quote.symbol === aliased || symbol === normalized || company.includes(normalized);
  });
}

function marketLabel(symbol) {
  if (symbol === "^GSPC") return "S&P 500";
  if (symbol === "^IXIC") return "NASDAQ";
  if (symbol === "^DJI") return "DOW";
  return symbol;
}

function tickerLabel(quote) {
  return marketLabel(quote.symbol);
}

function tickerItem(quote) {
  const change = typeof quote.changePercent === "number" ? quote.changePercent : 0;
  return `<span>${tickerLabel(quote)} <strong>${formatNumber(quote.price)}</strong> <em class="${change < 0 ? "negative" : ""}">${formatPercent(change)}</em></span>`;
}

function renderTickerTape(items) {
  const track = document.querySelector("#ticker-track");
  if (!track) return;
  const safeItems = items?.length ? items : marketData;
  const html = safeItems.map(tickerItem).join("");
  track.innerHTML = `
    <div class="ticker-group">${html}</div>
    <div class="ticker-group" aria-hidden="true">${html}</div>
    <div class="ticker-group" aria-hidden="true">${html}</div>
  `;
  window.requestAnimationFrame(() => {
    const group = track.querySelector(".ticker-group");
    if (!group) return;
    const distance = group.getBoundingClientRect().width;
    track.style.setProperty("--ticker-distance", `${distance}px`);
    track.style.setProperty("--ticker-duration", `${Math.max(48, distance / 22)}s`);
  });
}

function fallbackMarketStatus() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const minutes = Number(values.hour) * 60 + Number(values.minute);
  const isWeekday = !["Sat", "Sun"].includes(values.weekday);
  if (isWeekday && minutes >= 9 * 60 + 30 && minutes < 16 * 60) {
    return { state: "REGULAR", label: "Market open", isOpen: true };
  }
  if (isWeekday && minutes >= 4 * 60 && minutes < 9 * 60 + 30) {
    return { state: "PRE", label: "Pre-market", isOpen: false };
  }
  if (isWeekday && minutes >= 16 * 60 && minutes < 20 * 60) {
    return { state: "POST", label: "After hours", isOpen: false };
  }
  return { state: "CLOSED", label: "Market closed", isOpen: false };
}

function renderMarketStatus(status = fallbackMarketStatus()) {
  const statusElement = document.querySelector("#ticker-status");
  if (!statusElement) return;
  const state = status.state || "";
  statusElement.querySelector("span").textContent = status.label || "Market status";
  statusElement.classList.toggle("is-closed", !status.isOpen && !["PRE", "PREPRE", "POST", "POSTPOST"].includes(state));
  statusElement.classList.toggle("is-extended", ["PRE", "PREPRE", "POST", "POSTPOST"].includes(state));
}

function renderRangeRail(period = currentPeriod) {
  const activePeriod = normalizePeriod(period);
  document.querySelectorAll(".range-rail button").forEach((button) => {
    const buttonPeriod = supportedPeriods.get(button.textContent.trim()) || "1d";
    const isActive = buttonPeriod === activePeriod;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
}

async function updateTickerTape() {
  try {
    const response = await fetch("/api/ticker");
    const data = await response.json();
    renderTickerTape(data.items || []);
    renderMarketStatus(data.marketStatus || fallbackMarketStatus());
  } catch (error) {
    console.warn("Could not load ticker tape", error);
    renderTickerTape(marketData);
    renderMarketStatus({ state: "UNKNOWN", label: "Market status", isOpen: false });
  }
}

async function loadMarketData() {
  const introStartedAt = performance.now();
  window.setTimeout(() => {
    if (document.querySelector(".terminal-shell")?.classList.contains("is-intro")) {
      document.querySelector("#thinking-label").textContent = "Gathering 1D live signal";
    }
  }, introWelcomeSeconds * 1000);

  try {
    setLoadingMode(true, "Welcome");
    const response = await fetch("/api/markets");
    const data = await response.json();
    marketData = data.quotes || [];
    marketFetchedAt = data.fetchedAt || "";
    marketSource = data.source || "Live data";
    const baseOrder = ["^DJI", "^GSPC", "^IXIC"];
    const indexQuotes = baseOrder.map((symbol) => marketData.find((quote) => quote.symbol === symbol)).filter(Boolean);
    quotes = indexQuotes.map((quote, index) => toUiQuote(quote, quotes[index] || quotes[0]));
    activeQuote = Math.min(activeQuote, quotes.length - 1);
    focusedQuote = activeQuote;
    updateTickerTape();
    if (orbMode === "compact") {
      const introRemaining = Math.max(0, firstVisitRevealDelaySeconds * 1000 - (performance.now() - introStartedAt));
      window.setTimeout(() => {
        setLoadingMode(false, `${quotes[activeQuote]?.periodLabel || "1D"} live signal`);
        revealIntroChrome();
        startRequest(activeQuote);
      }, introRemaining);
    }
  } catch (error) {
    setLoadingMode(false, "Market data unavailable");
    revealIntroChrome();
    console.warn("Could not load live market data", error);
  }
}

async function updateVisibleHistory(period = currentPeriod, symbol = quotes[activeQuote]?.symbol) {
  currentPeriod = normalizePeriod(period);
  renderRangeRail(currentPeriod);
  const loadingTimer = window.setTimeout(() => setLoadingMode(true, "Getting chart"), 420);
  try {
    const response = await fetch(`/api/history?symbol=${encodeURIComponent(symbol)}&period=${encodeURIComponent(currentPeriod)}`);
    const raw = await response.json();
    window.clearTimeout(loadingTimer);
    setLoadingMode(false, raw.period ? `${raw.period} live signal` : "Chart ready");
    const index = upsertQuote(raw);
    if (index === activeQuote) {
      showStockView();
      setQuote(activeQuote);
    }
    return quotes[index];
  } catch (error) {
    window.clearTimeout(loadingTimer);
    setLoadingMode(false, "Chart unavailable");
    console.warn("Could not update chart history", error);
    return null;
  }
}

function currentVisualQuoteIndex() {
  if (focusedQuote !== null && quotes[focusedQuote]) return focusedQuote;
  if (queuedQuoteRequest !== null) return queuedQuoteRequest;
  if (requestedQuote !== null) return requestedQuote;
  return activeQuote;
}

async function updateCurrentVisualHistory(period = currentPeriod) {
  const index = currentVisualQuoteIndex();
  const symbol = quotes[index]?.symbol || quotes[activeQuote]?.symbol;
  const quote = await updateVisibleHistory(period, symbol);
  if (quote?.symbol) {
    const updatedIndex = findQuoteIndex(quote.symbol);
    if (updatedIndex !== -1) {
      focusQuote(updatedIndex, "time_horizon");
      if (updatedIndex !== activeQuote && requestedQuote !== updatedIndex && queuedQuoteRequest !== updatedIndex) {
        startRequest(updatedIndex);
      }
    }
  }
  return quote;
}

function revealQuoteContent() {
  const core = document.querySelector("#market-core");
  if (!core) return;

  window.requestAnimationFrame(() => {
    core.classList.remove("is-exiting", "is-swapping");
    core.classList.add("is-revealing");
    window.setTimeout(() => {
      core.classList.remove("is-revealing");
    }, 820);
  });
}

function setQuote(index, onComplete, options = {}) {
  const quote = quotes[index];
  if (!quote) return;
  showStockView();
  const core = document.querySelector("#market-core");
  const shouldReveal = options.reveal !== false;
  const animatedSwap = shouldReveal && core.classList.contains("is-exiting");

  if (animatedSwap) {
    core.classList.add("is-swapping");
  }

  window.setTimeout(() => {
    updateQuoteContent(quote);

    if (!animatedSwap) {
      onComplete?.();
      return;
    }

    revealQuoteContent();

    onComplete?.();
  }, animatedSwap ? 80 : 0);
}

function updateQuoteContent(quote) {
  document.querySelector("#symbol").textContent = quote.displaySymbol || marketLabel(quote.symbol);
  document.querySelector("#company").textContent = quote.company;
  document.querySelector("#price").textContent = quote.price;
  document.querySelector("#trend").textContent = quote.trend;
  document.querySelector("#open").textContent = quote.open;
  document.querySelector("#range").textContent = quote.range;
  document.querySelector("#volume").textContent = quote.volume;
  if (!document.querySelector(".terminal-shell")?.classList.contains("is-intro")) {
    document.querySelector("#thinking-label").textContent = quote.thinking;
  }
  const chartPath = document.querySelector("#chart-path");
  chartPath.setAttribute("d", buildPath(quote.points));
  document.querySelector("#chart-price-labels").innerHTML = (quote.chartScale || [])
    .map((label) => `<text x="${chartBounds.labelX}" y="${label.y + 3}">${formatNumber(label.value)}</text>`)
    .join("");
  document.querySelector("#chart-time-labels").innerHTML = chartTimeLabels(quote.periodLabel || currentPeriod)
    .map((label) => `<text x="${label.x}" y="${chartBounds.timeY}" text-anchor="${label.anchor}">${label.label}</text>`)
    .join("");
  animateChartPath(chartPath);
}

function animateChartPath(path) {
  if (!path || typeof path.getTotalLength !== "function") return;
  const length = path.getTotalLength();
  path.style.transition = "none";
  path.style.strokeDasharray = `${length}`;
  path.style.strokeDashoffset = `${length}`;
  path.getBoundingClientRect();
  window.requestAnimationFrame(() => {
    path.style.transition = "stroke-dashoffset 980ms cubic-bezier(0.16, 1, 0.3, 1)";
    path.style.strokeDashoffset = "0";
  });
}

function recordVoiceLog(type, detail = {}) {
  const entry = {
    type,
    detail,
    at: new Date().toISOString(),
  };
  voiceLogEntries = [...voiceLogEntries.slice(-79), entry];
  try {
    window.localStorage.setItem("stanleyVoiceLog", JSON.stringify(voiceLogEntries));
  } catch {
    // Ignore private browsing or storage quota issues.
  }
  console.log("[stanley voice]", JSON.stringify(entry));
}

resize();
setQuote(activeQuote);
animate();

window.addEventListener("resize", resize);

function startRequest(nextQuote = null) {
  if (requestMode || recovering || transitionQueued) {
    if (nextQuote !== null && nextQuote !== activeQuote) {
      if (requestMode && !transitionQueued) {
        requestedQuote = nextQuote;
      } else {
        queuedQuoteRequest = nextQuote;
      }
      recordVoiceLog("queued_visual_request", { nextQuote, activeQuote, requestMode, recovering, transitionQueued });
    }
    return false;
  }

  requestMode = true;
  requestedQuote = nextQuote;
  requestStartedAt = performance.now() * 0.001;
  requestStartAngle = sweepAngle;
  contentRevealed = false;
  document.querySelector("#market-core")?.classList.add("is-exiting");
  return true;
}

function upsertQuote(raw) {
  const index = findQuoteIndex(raw.symbol);
  const fallback = quotes[Math.max(0, activeQuote)] || quotes[0];
  const nextQuote = toUiQuote(raw, fallback);
  if (index === -1) {
    quotes.push(nextQuote);
    return quotes.length - 1;
  }
  quotes[index] = nextQuote;
  return index;
}

function focusQuote(index, reason = "user") {
  if (typeof index !== "number" || !quotes[index]) return;
  focusedQuote = index;
  holdAmbientRotation();
  recordVoiceLog("focus_quote", { index, symbol: quotes[index]?.symbol, reason });
}

async function fetchAndShowStock(query) {
  const loadingTimer = window.setTimeout(() => setLoadingMode(true, "Getting info"), 420);
  const response = await fetch(`/api/history?symbol=${encodeURIComponent(query)}&period=${encodeURIComponent(currentPeriod)}`);
  window.clearTimeout(loadingTimer);
  if (!response.ok) {
    setLoadingMode(false, "Could not find symbol");
    return {
      found: false,
      query,
      message: `I could not find live market data for ${query}.`,
    };
  }

  const raw = await response.json();
  setLoadingMode(false, `${marketLabel(raw.symbol)} ready`);
  const quoteIndex = upsertQuote(raw);
  focusQuote(quoteIndex, "show_stock");
  updateTickerTape();

  let visualState = "visible";
  if (quoteIndex !== activeQuote) {
    visualState = startRequest(quoteIndex) ? "transitioning" : "queued";
  } else {
    showStockView();
    setQuote(activeQuote);
  }

  return {
    found: true,
    quote: raw,
    visualState,
    message: `${marketLabel(raw.symbol)} is ${visualState === "queued" ? "queued for the orb" : "loaded"} at ${formatNumber(raw.price)}, ${formatPercent(raw.changePercent)}.`,
  };
}

async function showStock(query) {
  const quoteIndex = findQuoteIndex(query);
  if (quoteIndex === -1) {
    return fetchAndShowStock(query);
  }
  focusQuote(quoteIndex, "show_stock");

  let visualState = "visible";
  if (quoteIndex !== activeQuote) {
    visualState = startRequest(quoteIndex) ? "transitioning" : "queued";
  } else {
    showStockView();
  }

  return {
    found: true,
    quote: quotes[quoteIndex].raw || quotes[quoteIndex],
    visualState,
    message: `${quotes[quoteIndex].displaySymbol || marketLabel(quotes[quoteIndex].symbol)} is ${visualState === "queued" ? "queued for the orb" : "visible"} at ${quotes[quoteIndex].price}, ${quotes[quoteIndex].trend}.`,
  };
}

function marketSnapshot() {
  return {
    fetchedAt: marketFetchedAt,
    source: marketSource,
    visible: quotes[activeQuote]?.raw || quotes[activeQuote],
    stocks: quotes.map((quote) => quote.raw || quote),
    indexes: marketData.filter((quote) => quote.kind === "index"),
  };
}

async function refreshMarketSnapshot() {
  await loadMarketData();
  const snapshot = marketSnapshot();
  renderMarketMovers(snapshot);
  return snapshot;
}

async function computeStockMovers({ symbols = [], period = currentPeriod } = {}) {
  const symbolList = Array.isArray(symbols) ? symbols.filter(Boolean).join(",") : String(symbols || "");
  const loadingTimer = window.setTimeout(() => setLoadingMode(true, "Comparing stocks"), 420);
  const response = await fetch(
    `/api/compare?symbols=${encodeURIComponent(symbolList)}&period=${encodeURIComponent(period || currentPeriod)}`,
  );
  const result = await response.json();
  window.clearTimeout(loadingTimer);
  setLoadingMode(false, "Comparison ready");
  renderComputedMovers(result);
  return result;
}

async function getLatestStockContext(query) {
  const requestedQuery = String(query || "").trim();
  const quoteIndex = findQuoteIndex(requestedQuery || quotes[activeQuote]?.symbol);
  const target = quoteIndex === -1 ? null : quotes[quoteIndex];
  const symbol = target?.symbol || requestedQuery || quotes[activeQuote]?.symbol || "AAPL";

  const loadingTimer = window.setTimeout(() => setLoadingMode(true, "Getting context"), 420);
  const [historyResponse, newsResponse] = await Promise.all([
    fetch(`/api/history?symbol=${encodeURIComponent(symbol)}&period=${encodeURIComponent(currentPeriod)}`),
    fetch(`/api/news?symbol=${encodeURIComponent(symbol)}`),
  ]);
  const [quote, news] = await Promise.all([historyResponse.json(), newsResponse.json()]);
  window.clearTimeout(loadingTimer);
  setLoadingMode(false, "Context ready");

  if (quote?.symbol) {
    const index = upsertQuote(quote);
    if (index === activeQuote) {
      setQuote(activeQuote);
    }
  }

  const result = {
    quote,
    news,
    instruction:
      "Use the quote and news together. Be concise. If the news does not explain the stock move, say that no clear cause is available from the fetched headlines.",
  };

  renderNewsContext(result);
  return result;
}

function sendEvent(event) {
  if (!dc || dc.readyState !== "open") return;
  dc.send(JSON.stringify(event));
}

function setVoiceActive(active) {
  document.querySelector("#voice-button")?.classList.toggle("voice-active", active);
  document.querySelector("#mic-toggle").hidden = !active && !pc;
}

function setMicMuted(muted) {
  micMuted = muted;
  localStream?.getAudioTracks().forEach((track) => {
    track.enabled = !muted;
  });
  const button = document.querySelector("#mic-toggle");
  if (!button) return;
  button.classList.toggle("is-muted", muted);
  button.setAttribute("aria-pressed", String(muted));
  button.setAttribute("aria-label", muted ? "Unmute microphone" : "Mute microphone");
  button.querySelector("span").textContent = muted ? "Muted" : "Mic";
  recordVoiceLog("mic_mute", { muted });
}

function stopVoice(label = "Voice") {
  setMicMuted(false);
  localStream?.getTracks().forEach((track) => track.stop());
  localStream = undefined;
  dc?.close();
  dc = undefined;
  pc?.close();
  pc = undefined;
  const button = document.querySelector("#voice-button");
  button.disabled = false;
  button.title = "";
  document.querySelector("#voice-label").textContent = label;
  setVoiceActive(false);
  document.querySelector("#mic-toggle").hidden = true;
  recordVoiceLog("voice_stopped");
}

function voiceInstructions() {
  return `You are Stanley, a concise voice-first stock market companion. The user is watching a visual market orb. Treat the last explicitly requested stock or company as the current focus for follow-up commands. If the user asks to open, show, focus on, bring up, or look at a company, call show_stock even if the ticker is not already visible. Company names are valid inputs, including Google or Alphabet for GOOGL. If they ask about a time horizon like 5 days, 1 month, YTD, or 1 year, call update_time_horizon for the current focused stock. Do not switch to an index or another stock unless the user asks for it. If the target of a follow-up is genuinely ambiguous, ask a short clarifying question before calling a tool. If they ask for biggest winners, biggest losers, best performers, worst performers, who is up or down, or comparisons across multiple stocks, call compute_stock_movers and pass any mentioned company names or symbols as the symbols array. If they ask broadly what is happening in markets without needing a ranking, call refresh_market_snapshot. If they ask why a stock is moving, what is new, what happened today, headlines, or latest company context, call get_latest_stock_context. Keep spoken answers short. Never say you can only access loaded stocks. Do not invent data. If fetched headlines do not explain the price move, say so.`;
}

function configureVoiceSession() {
  sendEvent({
    type: "session.update",
    session: {
      type: "realtime",
      model: "gpt-realtime-2",
      output_modalities: ["audio"],
      instructions: voiceInstructions(),
      tools: [
        {
          type: "function",
          name: "show_stock",
          description: "Change the visible stock in the Stanley orb by symbol or company name. This can look up stocks beyond the currently visible set.",
          parameters: {
            type: "object",
            properties: {
              query: { type: "string", description: "Stock symbol or company name, like AAPL, Apple, GOOGL, Google, Alphabet, NVDA, Nvidia, MSFT, Microsoft, Amazon, Meta, or Tesla." },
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
                description: "Optional stock symbols or company names to compare. Leave empty to use the loaded watch universe.",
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
      ],
      tool_choice: "auto",
    },
  });
}

async function handleVoiceTool(item) {
  let args = {};
  try {
    args = JSON.parse(item.arguments || "{}");
  } catch {
    args = {};
  }

  let output;
  recordVoiceLog("tool_call", { name: item.name, args });
  if (item.name === "show_stock") {
    output = await showStock(args.query);
  } else if (item.name === "update_time_horizon") {
    holdAmbientRotation();
    output = (await updateCurrentVisualHistory(args.period || currentPeriod)) || { ok: false };
  } else if (item.name === "get_market_snapshot") {
    output = marketSnapshot();
    renderMarketMovers(output);
  } else if (item.name === "refresh_market_snapshot") {
    output = await refreshMarketSnapshot();
  } else if (item.name === "compute_stock_movers") {
    output = await computeStockMovers({ symbols: args.symbols || [], period: args.period || currentPeriod });
  } else if (item.name === "get_latest_stock_context") {
    output = await getLatestStockContext(args.query);
  } else {
    return;
  }
  recordVoiceLog("tool_output", {
    name: item.name,
    found: output?.found,
    visualState: output?.visualState,
    symbol: output?.quote?.symbol || output?.visible?.symbol,
    source: output?.quote?.source || output?.source,
    stale: output?.stale,
    errors: output?.errors,
  });

  sendEvent({
    type: "conversation.item.create",
    item: {
      type: "function_call_output",
      call_id: item.call_id,
      output: JSON.stringify(output),
    },
  });
  sendEvent({ type: "response.create" });
}

function handleVoiceEvent(event) {
  if (event.type === "input_audio_buffer.speech_started") {
    document.querySelector("#voice-label").textContent = "Listening";
    recordVoiceLog("speech_started");
  }
  if (event.type === "input_audio_buffer.speech_stopped") {
    document.querySelector("#voice-label").textContent = "Thinking";
    recordVoiceLog("speech_stopped");
  }
  if (event.type === "conversation.item.input_audio_transcription.completed") {
    recordVoiceLog("user_transcript", { transcript: event.transcript });
  }
  if (event.type === "response.audio_transcript.done") {
    recordVoiceLog("assistant_transcript", { transcript: event.transcript });
  }
  if (event.type === "response.done") {
    recordVoiceLog("response_done", {
      output: (event.response?.output || []).map((item) => ({
        type: item.type,
        name: item.name,
        arguments: item.arguments,
      })),
    });
    for (const item of event.response?.output || []) {
      if (item.type === "function_call") {
        handleVoiceTool(item);
      }
    }
    document.querySelector("#voice-label").textContent = "Live";
  }
  if (event.type === "error") {
    window.__lastVoiceError = event.error?.message || event.error?.code || JSON.stringify(event.error || event);
    recordVoiceLog("error", { message: window.__lastVoiceError });
    document.querySelector("#voice-label").textContent = "Voice error";
    document.querySelector("#voice-button").title = window.__lastVoiceError;
  }
}

async function connectVoice() {
  const button = document.querySelector("#voice-button");
  button.disabled = true;
  document.querySelector("#voice-label").textContent = "Connecting";
  document.querySelector("#mic-toggle").hidden = false;

  if (!window.navigator?.mediaDevices?.getUserMedia) {
    throw new Error("Microphone access is unavailable in this browser. Open Stanley in Chrome or Safari to use voice.");
  }

  pc = new RTCPeerConnection();
  dc = pc.createDataChannel("oai-events");

  pc.ontrack = (event) => {
    document.querySelector("#remote-audio").srcObject = event.streams[0];
  };
  pc.onconnectionstatechange = () => {
    const state = pc?.connectionState;
    if (state === "connected") {
      document.querySelector("#voice-label").textContent = "Live";
      setVoiceActive(true);
      button.disabled = false;
    }
    if (["failed", "disconnected", "closed"].includes(state)) {
      document.querySelector("#voice-label").textContent = "Voice";
      button.disabled = false;
      setVoiceActive(false);
      document.querySelector("#mic-toggle").hidden = true;
    }
  };
  dc.addEventListener("open", configureVoiceSession);
  dc.addEventListener("message", (event) => handleVoiceEvent(JSON.parse(event.data)));

  localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  setMicMuted(micMuted);
  pc.addTrack(localStream.getAudioTracks()[0], localStream);

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  const sdpResponse = await fetch("/session", {
    method: "POST",
    body: offer.sdp,
    headers: { "Content-Type": "application/sdp" },
  });
  if (!sdpResponse.ok) {
    throw new Error(await sdpResponse.text());
  }

  await pc.setRemoteDescription({
    type: "answer",
    sdp: await sdpResponse.text(),
  });
}

document.querySelector("#voice-button")?.addEventListener("click", async () => {
  if (pc && ["connected", "connecting"].includes(pc.connectionState)) {
    stopVoice();
    return;
  }
  try {
    await connectVoice();
  } catch (error) {
    console.error(error);
    window.__lastVoiceError = error.message || String(error);
    document.querySelector("#voice-button").title = window.__lastVoiceError;
    stopVoice(
      error.message?.includes("OPENAI_API_KEY")
        ? "Needs key"
        : error.message?.includes("Microphone") || error.message?.includes("Permission denied")
          ? "Mic blocked"
          : "Voice error",
    );
    document.querySelector("#voice-label").textContent =
      error.message?.includes("OPENAI_API_KEY")
        ? "Needs key"
        : error.message?.includes("Microphone") || error.message?.includes("Permission denied")
          ? "Mic blocked"
          : "Voice error";
  }
});

document.querySelector("#mic-toggle")?.addEventListener("click", () => {
  setMicMuted(!micMuted);
});

document.querySelectorAll(".range-rail button").forEach((button) => {
  button.setAttribute("type", "button");
  button.addEventListener("click", () => {
    holdAmbientRotation();
    updateVisibleHistory(supportedPeriods.get(button.textContent.trim()) || "1d");
  });
});

renderRangeRail(currentPeriod);
loadMarketData();

window.stanleyDebug = {
  renderMarketMovers: () => renderMarketMovers(),
  computeStockMovers: (symbols, period) => computeStockMovers({ symbols, period }),
  renderNewsContext: async (query = quotes[activeQuote]?.symbol) => renderNewsContext(await getLatestStockContext(query)),
  showStock: (query) => showStock(query),
  updateTimeHorizon: (period) => updateCurrentVisualHistory(period),
  voiceLog: () => voiceLogEntries,
  showStockView,
};
