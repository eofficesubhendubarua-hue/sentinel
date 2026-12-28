/* =====================================================================
   SENTINEL Institutional Quant Terminal v2.0 (Clean-Room Open Suite)
   6 Free-Forever Tabs (Zero login, zero paywall bypass, 100% public data):
     1. Screener Matrix       (Cached NSE/BSE/US multi-factor screener)
     2. Live TV Screener      (Official free TradingView Screener embed)
     3. Mood & Heatmap        (Tickertape-style MMI + breadth + heatmap)
     4. Any Stock / ETF Lab   (Live global search + Deep Quant Signals +
                               official TradingView Technical Gauge,
                               Financials & Profile + Deep-Link Bar)
     5. Mutual Funds & SIP    (ANY Indian MF via official AMFI/MFapi.in:
                               NAV history, CAGR, Sharpe, MDD, SIP calc)
     6. Risk & Stress Desk    (Aladdin-style VaR, CVaR, Beta, Corr, Shocks)
   ===================================================================== */

(function () {
  const ROOT_ID = "sentinel-terminal-root";
  const STORAGE_KEY = "sentinel_tp_portfolio_v1";
  const DEFAULT_PROXY = "https://leafy-granita-bc2649.netlify.app";
  const CUSTOM_PROXY = (localStorage.getItem("SENTINEL_PROXY_URL") || "").replace(/\/$/, "");
  const isProxyHost =
    window.location.hostname.includes("netlify.app") ||
    window.location.hostname.includes("vercel.app");

  function proxyBase() {
    if (CUSTOM_PROXY) return CUSTOM_PROXY;
    return isProxyHost ? "" : DEFAULT_PROXY;
  }

  const path = window.location.pathname;
  const baseDir = path.startsWith("/sentinel")
    ? "/sentinel/"
    : path.substring(0, path.lastIndexOf("/") + 1);

  const STATE = {
    data: null,
    activeTab: "screener",
    preset: "all",
    search: "",
    sortKey: "sc",
    sortDir: "desc",
    minScore: 0,
    maxRsi: 100,
    tvMarket: "india",
    hmPeriod: "d1",
    hmMarket: "IN",
    selectedSym: "^NSEI",
    compareSym: "",
    liveAsset: null, // dynamically loaded Yahoo 1Y chart asset
    tvExchangeOverride: "",
    dossierChart: null,
    mfQuery: "",
    mfResults: [],
    mfSelected: null, // { code, meta, navs }
    mfChart: null,
    sipMonthly: 10000,
    sipYears: 5,
    currency: "INR",
    totalCapital: 1000000,
    riskFreeRate: 6.5,
    portfolio: loadPortfolio(),
  };

  const POPULAR_MFS = [
    { code: 122639, label: "Parag Parikh Flexi Cap" },
    { code: 120503, label: "Axis ELSS Tax Saver" },
    { code: 120716, label: "UTI Nifty 50 Index" },
    { code: 118989, label: "HDFC Mid-Cap Opp." },
    { code: 118778, label: "Nippon Small Cap" },
    { code: 119598, label: "SBI Bluechip Direct" },
    { code: 120828, label: "Quant Small Cap" },
  ];

  const DEFAULT_PORTFOLIOS = {
    india_core: {
      label: "India Core Bluechip",
      currency: "INR",
      rf: 6.5,
      capital: 1000000,
      holdings: [
        { s: "HDFCBANK.NS", w: 18 },
        { s: "RELIANCE.NS", w: 18 },
        { s: "TCS.NS", w: 15 },
        { s: "ICICIBANK.NS", w: 15 },
        { s: "BHARTIARTL.NS", w: 12 },
        { s: "LT.NS", w: 12 },
        { s: "GOLDBEES.NS", w: 10 },
      ],
    },
    global_growth: {
      label: "India + US Tech Growth",
      currency: "INR",
      rf: 6.5,
      capital: 1000000,
      holdings: [
        { s: "MON100.NS", w: 20 },
        { s: "MAFANG.NS", w: 15 },
        { s: "NVDA", w: 15 },
        { s: "MSFT", w: 15 },
        { s: "AAPL", w: 10 },
        { s: "INFY.NS", w: 15 },
        { s: "SILVERBEES.NS", w: 10 },
      ],
    },
    all_weather: {
      label: "All-Weather Risk Parity",
      currency: "USD",
      rf: 4.2,
      capital: 100000,
      holdings: [
        { s: "SPY", w: 30 },
        { s: "QQQ", w: 20 },
        { s: "GLD", w: 20 },
        { s: "SLV", w: 10 },
        { s: "BRK-B", w: 15 },
        { s: "BTC-USD", w: 5 },
      ],
    },
  };

  function loadPortfolio() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return DEFAULT_PORTFOLIOS.india_core.holdings.map((h) => ({ ...h }));
  }

  function savePortfolio() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(STATE.portfolio));
    } catch (_) {}
  }

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtNum(v, dec = 2) {
    if (v === null || v === undefined || isNaN(v)) return "—";
    return Number(v).toFixed(dec);
  }

  function fmtPct(v, dec = 2) {
    if (v === null || v === undefined || isNaN(v)) return "—";
    const n = Number(v);
    return `${n >= 0 ? "+" : ""}${n.toFixed(dec)}%`;
  }

  function fmtMoney(v, cur) {
    const sym = cur === "INR" ? "₹" : "$";
    const loc = cur === "INR" ? "en-IN" : "en-US";
    return `${sym}${Math.round(v).toLocaleString(loc)}`;
  }

  function clsPct(v) {
    if (v === null || v === undefined || isNaN(v)) return "tp-neu";
    return v >= 0 ? "tp-pos" : "tp-neg";
  }

  function scoreClass(sc) {
    if (sc >= 65) return "tp-score-hi";
    if (sc >= 45) return "tp-score-md";
    return "tp-score-lo";
  }

  function hmColor(val) {
    if (val === null || val === undefined || isNaN(val)) return "rgba(100,116,139,0.28)";
    const clamped = Math.max(-8, Math.min(8, val));
    if (clamped >= 0) {
      return `rgba(0, 200, 100, ${(0.16 + (clamped / 8) * 0.62).toFixed(2)})`;
    }
    return `rgba(235, 50, 60, ${(0.16 + (Math.abs(clamped) / 8) * 0.62).toFixed(2)})`;
  }

  function downloadCSV(filename, rows) {
    const csv = rows
      .map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ─── Quant Math Helpers (for live searched stocks & MFs) ───

  function calcSMA(arr, n) {
    if (!arr || arr.length < n) return null;
    let s = 0;
    for (let i = arr.length - n; i < arr.length; i++) s += arr[i];
    return +(s / n).toFixed(2);
  }

  function calcEMAArray(arr, n) {
    if (!arr || arr.length < n) return [];
    const k = 2 / (n + 1);
    let ema = 0;
    for (let i = 0; i < n; i++) ema += arr[i];
    ema /= n;
    const out = [ema];
    for (let i = n; i < arr.length; i++) {
      ema = arr[i] * k + ema * (1 - k);
      out.push(ema);
    }
    return out;
  }

  function calcRSI(arr, period = 14) {
    if (!arr || arr.length <= period) return null;
    let g = 0, l = 0;
    for (let i = 1; i <= period; i++) {
      const d = arr[i] - arr[i - 1];
      if (d >= 0) g += d; else l -= d;
    }
    let ag = g / period, al = l / period;
    for (let i = period + 1; i < arr.length; i++) {
      const d = arr[i] - arr[i - 1];
      ag = (ag * (period - 1) + (d > 0 ? d : 0)) / period;
      al = (al * (period - 1) + (d < 0 ? -d : 0)) / period;
    }
    if (al === 0) return 100;
    return +(100 - 100 / (1 + ag / al)).toFixed(1);
  }

  function calcMACD(arr) {
    if (!arr || arr.length < 35) return { macd: null, signal: null, hist: null };
    const e12 = calcEMAArray(arr, 12);
    const e26 = calcEMAArray(arr, 26);
    const off = e12.length - e26.length;
    const line = e26.map((v, i) => e12[i + off] - v);
    const sig = calcEMAArray(line, 9);
    const macd = line[line.length - 1];
    const s = sig.length ? sig[sig.length - 1] : null;
    return { macd: +macd.toFixed(3), signal: s !== null ? +s.toFixed(3) : null, hist: s !== null ? +(macd - s).toFixed(3) : null };
  }

  function calcAnnualVol(arr) {
    if (!arr || arr.length < 10) return null;
    const rets = [];
    for (let i = 1; i < arr.length; i++) {
      if (arr[i - 1] > 0 && arr[i] > 0) rets.push(Math.log(arr[i] / arr[i - 1]));
    }
    if (rets.length < 5) return null;
    const m = rets.reduce((a, b) => a + b, 0) / rets.length;
    const v = rets.reduce((a, b) => a + (b - m) ** 2, 0) / (rets.length - 1);
    return +(Math.sqrt(v * 252) * 100).toFixed(2);
  }

  function calcMaxDrawdown(arr) {
    if (!arr || arr.length < 2) return 0;
    let peak = arr[0], mdd = 0;
    for (let i = 1; i < arr.length; i++) {
      if (arr[i] > peak) peak = arr[i];
      const dd = ((arr[i] - peak) / peak) * 100;
      if (dd < mdd) mdd = dd;
    }
    return +mdd.toFixed(2);
  }

  function calcBollingerPos(arr, n = 20) {
    if (!arr || arr.length < n) return null;
    const slice = arr.slice(-n);
    const mean = slice.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(slice.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
    if (sd === 0) return { pctB: 50, widthPct: 0 };
    const up = mean + 2 * sd, lo = mean - 2 * sd;
    const last = arr[arr.length - 1];
    return {
      pctB: +(((last - lo) / (up - lo)) * 100).toFixed(1),
      widthPct: +(((up - lo) / mean) * 100).toFixed(1),
    };
  }

  // Convert Yahoo symbol to official TradingView embed symbol (BSE preferred for India embeds to avoid NSE restriction)
  function toTradingViewSymbol(sym) {
    if (STATE.tvExchangeOverride) {
      const bare = sym.replace(/\.(NS|BO)$/, "").replace(/^\^/, "");
      return `${STATE.tvExchangeOverride}:${bare}`;
    }
    if (sym === "^NSEI") return "BSE:SENSEX50";
    if (sym === "^BSESN") return "BSE:SENSEX";
    if (sym === "^NSEBANK") return "BSE:BANKEX";
    if (sym === "^CNXIT") return "BSE:IT";
    if (sym === "^INDIAVIX") return "TVC:INDIAVIX";
    if (sym === "^GSPC") return "FOREXCOM:SPX500";
    if (sym === "^IXIC") return "FOREXCOM:NSXUSD";
    if (sym === "^DJI") return "FOREXCOM:DJI";
    if (sym === "GC=F") return "OANDA:XAUUSD";
    if (sym === "BTC-USD") return "BINANCE:BTCUSDT";
    if (sym.endsWith(".NS")) return "BSE:" + sym.replace(".NS", "");
    if (sym.endsWith(".BO")) return "BSE:" + sym.replace(".BO", "");
    return sym;
  }

  function mountTradingViewWidget(container, scriptSrc, config) {
    if (!container) return;
    container.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "tradingview-widget-container";
    wrap.style.height = "100%";
    wrap.style.width = "100%";
    const inner = document.createElement("div");
    inner.className = "tradingview-widget-container__widget";
    inner.style.height = "100%";
    inner.style.width = "100%";
    wrap.appendChild(inner);
    const sc = document.createElement("script");
    sc.type = "text/javascript";
    sc.src = scriptSrc;
    sc.async = true;
    sc.textContent = JSON.stringify(config);
    wrap.appendChild(sc);
    container.appendChild(wrap);
  }

  function buildDeepLinks(sym) {
    const bare = sym.replace(/\.(NS|BO)$/, "").replace(/^\^/, "");
    const isIndia = sym.endsWith(".NS") || sym.endsWith(".BO") || ["^NSEI", "^BSESN", "^NSEBANK", "^CNXIT", "^CNXINFRA", "^CNXSC", "NIFTY_MIDCAP_100.NS"].includes(sym);
    const tvSym = toTradingViewSymbol(sym);
    const links = [
      { label: "TradingView Chart ↗", url: `https://in.tradingview.com/chart/?symbol=${encodeURIComponent(tvSym)}` },
      { label: "Yahoo Finance ↗", url: `https://finance.yahoo.com/quote/${encodeURIComponent(sym)}` },
    ];
    if (isIndia && !sym.startsWith("^")) {
      links.unshift({ label: "Screener.in (Your Login) ↗", url: `https://www.screener.in/company/${encodeURIComponent(bare)}/consolidated/` });
      links.push({ label: "Tickertape Search ↗", url: `https://www.tickertape.in/search?q=${encodeURIComponent(bare)}` });
      links.push({ label: "Trendlyne Search ↗", url: `https://trendlyne.com/equity/search/?q=${encodeURIComponent(bare)}` });
    } else if (!sym.startsWith("^") && !sym.includes("=") && !sym.includes("-")) {
      links.unshift({ label: "StockAnalysis ↗", url: `https://stockanalysis.com/stocks/${encodeURIComponent(bare.toLowerCase())}/` });
      links.push({ label: "Finviz ↗", url: `https://finviz.com/quote.ashx?t=${encodeURIComponent(bare)}` });
    }
    return links;
  }

  async function fetchJsonWithTimeout(url, ms = 10000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }

  // ─── Boot & Shell ────────────────────────────────────────

  async function initTerminal() {
    const root = document.getElementById(ROOT_ID);
    if (!root) return;
    root.innerHTML = `<div class="tp-shell"><div class="tp-empty">⚡ Initializing SENTINEL Quant Terminal v2.0...</div></div>`;
    try {
      STATE.data = await fetchJsonWithTimeout(`${baseDir}data/terminal-snapshot.json?_=${Date.now()}`, 12000);
    } catch (err) {
      root.innerHTML = `<div class="tp-shell"><div class="tp-empty">⚠️ Terminal snapshot unavailable (${esc(err.message)}). Run <code>npm run market</code> to refresh cache.</div></div>`;
      return;
    }
    if (!STATE.data?.assets?.length) {
      root.innerHTML = `<div class="tp-shell"><div class="tp-empty">No cached asset data found yet. Next automated build will populate it.</div></div>`;
      return;
    }
    if (!STATE.data.assets.some((a) => a.s === STATE.selectedSym)) {
      STATE.selectedSym = STATE.data.assets[0].s;
    }
    renderShell(root);
    renderActiveTab();
  }

  function renderShell(root) {
    const d = STATE.data;
    const genStr = d.generatedAt
      ? new Date(d.generatedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour12: false }) + " IST"
      : "—";

    const tabs = [
      ["screener", "⚡ SCREENER MATRIX"],
      ["tvscreener", "🌐 LIVE TV SCREENER"],
      ["mood", "🌡️ MOOD & HEATMAP"],
      ["dossier", "🔬 ANY STOCK / ETF LAB"],
      ["mf", "🏛️ MUTUAL FUNDS & SIP"],
      ["risk", "🛡️ RISK & STRESS DESK"],
    ];

    root.innerHTML = `
      <div class="tp-shell">
        <div class="tp-topbar">
          <div class="tp-brand">
            <h3 class="tp-title">◈ SENTINEL QUANT TERMINAL v2.0</h3>
            <span class="tp-subtitle">Free Forever · Screener Matrix · Live TradingView · Mood & Heatmap · Any Stock/ETF/MF Lab · Risk & Stress Desk</span>
          </div>
          <div class="tp-tabs" role="tablist">
            ${tabs.map(([id, lbl]) => `<button class="tp-tab-btn ${STATE.activeTab === id ? "active" : ""}" data-tp-tab="${id}">${lbl}</button>`).join("")}
          </div>
        </div>
        <div class="tp-body">
          ${tabs.map(([id]) => `<div id="tp-panel-${id}" class="tp-panel ${STATE.activeTab === id ? "active" : ""}"></div>`).join("")}
        </div>
        <div class="tp-status-bar">
          <span>CACHED UNIVERSE: <strong style="color:#00f0ff">${d.count}</strong> + LIVE GLOBAL SEARCH (ALL STOCKS, ETFs & 10,000+ INDIAN MFs) · $0 FOREVER</span>
          <span>SNAPSHOT: ${esc(genStr)}</span>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-tp-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tp-tab")));
    });
  }

  function switchTab(tabId) {
    STATE.activeTab = tabId;
    const root = document.getElementById(ROOT_ID);
    if (!root) return;
    root.querySelectorAll("[data-tp-tab]").forEach((b) =>
      b.classList.toggle("active", b.getAttribute("data-tp-tab") === tabId)
    );
    root.querySelectorAll(".tp-panel").forEach((p) =>
      p.classList.toggle("active", p.id === `tp-panel-${tabId}`)
    );
    renderActiveTab();
  }

  function renderActiveTab() {
    if (STATE.activeTab === "screener") renderScreener();
    else if (STATE.activeTab === "tvscreener") renderTVScreener();
    else if (STATE.activeTab === "mood") renderMood();
    else if (STATE.activeTab === "dossier") renderDossier();
    else if (STATE.activeTab === "mf") renderMFLab();
    else if (STATE.activeTab === "risk") renderRiskDesk();
  }

  function openInDossier(sym, liveAssetObj = null) {
    STATE.selectedSym = sym;
    STATE.liveAsset = liveAssetObj;
    STATE.tvExchangeOverride = "";
    switchTab("dossier");
  }

  // ─── TAB 1: Screener Matrix (Cached Universe) ────────────

  const PRESETS = [
    { id: "all", label: "All Assets", fn: () => true },
    { id: "india", label: "🇮🇳 India (NSE/BSE)", fn: (a) => a.mkt === "IN" && a.t === "STOCK" },
    { id: "us", label: "🇺🇸 US Mega-Caps", fn: (a) => a.mkt === "US" && a.t === "STOCK" },
    { id: "etf", label: "📦 ETFs & Macro", fn: (a) => a.t !== "STOCK" },
    { id: "momentum", label: "🚀 Strong Momentum", fn: (a) => a.s50 && a.s200 && a.p > a.s50 && a.p > a.s200 && (a.m3 ?? -1) > 0 },
    { id: "nearhigh", label: "🏆 52W Breakout", fn: (a) => a.dh >= -8 },
    { id: "oversold", label: "💎 Oversold (RSI < 40)", fn: (a) => a.rsi !== null && a.rsi < 40 },
    { id: "lowvol", label: "🛡️ Low Volatility", fn: (a) => a.vol !== null && a.vol < 22 },
    { id: "highbeta", label: "⚡ High Beta (>1.2)", fn: (a) => a.beta !== null && a.beta > 1.2 },
  ];

  function getFilteredAssets() {
    const presetObj = PRESETS.find((p) => p.id === STATE.preset) || PRESETS[0];
    const q = STATE.search.trim().toLowerCase();
    return STATE.data.assets
      .filter((a) => presetObj.fn(a))
      .filter((a) => a.sc >= STATE.minScore)
      .filter((a) => a.rsi === null || a.rsi <= STATE.maxRsi)
      .filter((a) => !q || a.s.toLowerCase().includes(q) || a.n.toLowerCase().includes(q) || a.t.toLowerCase().includes(q))
      .sort((a, b) => {
        const va = a[STATE.sortKey], vb = b[STATE.sortKey];
        if (STATE.sortKey === "s" || STATE.sortKey === "n") {
          return STATE.sortDir === "asc" ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
        }
        const na = va === null || va === undefined ? -Infinity : Number(va);
        const nb = vb === null || vb === undefined ? -Infinity : Number(vb);
        return STATE.sortDir === "asc" ? na - nb : nb - na;
      });
  }

  function renderScreener() {
    const panel = document.getElementById("tp-panel-screener");
    if (!panel) return;
    const rows = getFilteredAssets();
    const cols = [
      { key: "s", label: "SYMBOL / NAME" },
      { key: "p", label: "LTP" },
      { key: "d1", label: "1D %" },
      { key: "w1", label: "1W %" },
      { key: "m1", label: "1M %" },
      { key: "m3", label: "3M %" },
      { key: "y1", label: "1Y %" },
      { key: "dh", label: "vs 52W H" },
      { key: "rsi", label: "RSI(14)" },
      { key: "vol", label: "VOL σ%" },
      { key: "beta", label: "BETA" },
      { key: "mdd", label: "MAX DD" },
      { key: "vr", label: "VOL ×" },
      { key: "sc", label: "SCORE" },
    ];

    panel.innerHTML = `
      <div class="tp-chip-row">
        ${PRESETS.map((p) => `<button class="tp-chip ${STATE.preset === p.id ? "active" : ""}" data-tp-preset="${p.id}">${esc(p.label)}</button>`).join("")}
      </div>
      <div class="tp-controls">
        <input type="text" id="tp-search-input" class="tp-input" style="min-width:220px;flex:1" placeholder="Filter ticker or name (e.g. HDFC, NVDA, ETF)..." value="${esc(STATE.search)}" />
        <label style="font-size:11px;color:var(--text-secondary)">Min Score: <strong style="color:#00f0ff">${STATE.minScore}</strong>
          <input type="range" id="tp-minscore" min="0" max="90" step="5" value="${STATE.minScore}" style="vertical-align:middle;width:90px" />
        </label>
        <label style="font-size:11px;color:var(--text-secondary)">Max RSI: <strong style="color:#00f0ff">${STATE.maxRsi}</strong>
          <input type="range" id="tp-maxrsi" min="25" max="100" step="5" value="${STATE.maxRsi}" style="vertical-align:middle;width:90px" />
        </label>
        <button class="tp-btn tp-btn-emerald" id="tp-export-screener">⬇ EXPORT CSV (${rows.length})</button>
      </div>
      <div class="tp-table-wrap">
        <table class="tp-table">
          <thead><tr>${cols.map((c) => `<th data-tp-sort="${c.key}">${c.label}${STATE.sortKey === c.key ? (STATE.sortDir === "asc" ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead>
          <tbody>
            ${
              rows.length === 0
                ? `<tr><td colspan="${cols.length}" style="text-align:center;padding:28px;color:#8b949e">No assets match active filters. Reset sliders or try <b>🌐 LIVE TV SCREENER</b> for all market stocks.</td></tr>`
                : rows.map((a) => `
                  <tr data-tp-open="${esc(a.s)}">
                    <td>
                      <div style="font-weight:800;color:#fff">${esc(a.s)} <span style="font-size:9px;color:#6e7681;border:1px solid rgba(255,255,255,0.12);padding:1px 4px;border-radius:3px;margin-left:4px">${esc(a.t)}</span></div>
                      <div style="font-size:10px;color:#8b949e;max-width:190px;overflow:hidden;text-overflow:ellipsis">${esc(a.n)}</div>
                    </td>
                    <td>${a.cur === "INR" ? "₹" : "$"}${fmtNum(a.p)}</td>
                    <td class="${clsPct(a.d1)}">${fmtPct(a.d1)}</td>
                    <td class="${clsPct(a.w1)}">${fmtPct(a.w1)}</td>
                    <td class="${clsPct(a.m1)}">${fmtPct(a.m1)}</td>
                    <td class="${clsPct(a.m3)}">${fmtPct(a.m3)}</td>
                    <td class="${clsPct(a.y1)}">${fmtPct(a.y1)}</td>
                    <td class="${a.dh >= -5 ? "tp-pos" : a.dh <= -25 ? "tp-neg" : "tp-neu"}">${fmtPct(a.dh, 1)}</td>
                    <td class="${a.rsi !== null && a.rsi > 70 ? "tp-neg" : a.rsi !== null && a.rsi < 35 ? "tp-pos" : "tp-neu"}">${fmtNum(a.rsi, 1)}</td>
                    <td>${fmtNum(a.vol, 1)}%</td>
                    <td>${fmtNum(a.beta, 2)}</td>
                    <td class="tp-neg">${fmtPct(a.mdd, 1)}</td>
                    <td class="${a.vr && a.vr > 1.5 ? "tp-pos" : "tp-neu"}">${a.vr ? fmtNum(a.vr, 2) + "×" : "—"}</td>
                    <td><span class="tp-score-pill ${scoreClass(a.sc)}">${a.sc}</span></td>
                  </tr>`).join("")
            }
          </tbody>
        </table>
      </div>
      <div class="tp-disclaimer">Click any row to open its full Asset Dossier with live TradingView Financials, Technical Gauge, and deep quant diagnostics. Want ALL thousands of Indian/US stocks? Switch to <b>🌐 LIVE TV SCREENER</b> or search any ticker in <b>🔬 ANY STOCK / ETF LAB</b>.</div>
    `;

    panel.querySelectorAll("[data-tp-preset]").forEach((btn) =>
      btn.addEventListener("click", () => { STATE.preset = btn.getAttribute("data-tp-preset"); renderScreener(); })
    );
    const searchEl = document.getElementById("tp-search-input");
    if (searchEl) {
      searchEl.addEventListener("input", (e) => {
        STATE.search = e.target.value;
        const caret = e.target.selectionStart;
        renderScreener();
        const nextEl = document.getElementById("tp-search-input");
        if (nextEl) { nextEl.focus(); try { nextEl.setSelectionRange(caret, caret); } catch (_) {} }
      });
    }
    const msEl = document.getElementById("tp-minscore");
    if (msEl) msEl.addEventListener("input", (e) => { STATE.minScore = Number(e.target.value); renderScreener(); });
    const mrEl = document.getElementById("tp-maxrsi");
    if (mrEl) mrEl.addEventListener("input", (e) => { STATE.maxRsi = Number(e.target.value); renderScreener(); });
    panel.querySelectorAll("[data-tp-sort]").forEach((th) =>
      th.addEventListener("click", () => {
        const key = th.getAttribute("data-tp-sort");
        if (STATE.sortKey === key) STATE.sortDir = STATE.sortDir === "asc" ? "desc" : "asc";
        else { STATE.sortKey = key; STATE.sortDir = key === "s" ? "asc" : "desc"; }
        renderScreener();
      })
    );
    panel.querySelectorAll("[data-tp-open]").forEach((tr) =>
      tr.addEventListener("click", () => openInDossier(tr.getAttribute("data-tp-open")))
    );
    const expBtn = document.getElementById("tp-export-screener");
    if (expBtn) {
      expBtn.addEventListener("click", () => {
        const header = ["Symbol", "Name", "Market", "Type", "Currency", "LTP", "1D%", "1W%", "1M%", "3M%", "6M%", "1Y%", "vs52WH%", "RSI14", "SMA50", "SMA200", "Vol%", "Beta", "MaxDD%", "VolRatio", "Score"];
        downloadCSV(`sentinel_screener_${STATE.preset}_${new Date().toISOString().slice(0, 10)}.csv`, [header, ...rows.map((a) => [a.s, a.n, a.mkt, a.t, a.cur, a.p, a.d1, a.w1, a.m1, a.m3, a.m6, a.y1, a.dh, a.rsi, a.s50, a.s200, a.vol, a.beta, a.mdd, a.vr, a.sc])]);
      });
    }
  }

  // ─── TAB 2: Official Free TradingView Live Screener ──────

  function renderTVScreener() {
    const panel = document.getElementById("tp-panel-tvscreener");
    if (!panel) return;
    const markets = [
      { id: "india", label: "🇮🇳 India Stocks (Live)", defaultScreen: "most_capitalized" },
      { id: "america", label: "🇺🇸 US Stocks (Live)", defaultScreen: "most_capitalized" },
      { id: "crypto", label: "₿ Crypto", defaultScreen: "general" },
      { id: "forex", label: "💱 Forex", defaultScreen: "general" },
    ];
    const active = markets.find((m) => m.id === STATE.tvMarket) || markets[0];

    panel.innerHTML = `
      <div class="tp-chip-row">
        ${markets.map((m) => `<button class="tp-chip ${STATE.tvMarket === m.id ? "active" : ""}" data-tp-tvmkt="${m.id}">${m.label}</button>`).join("")}
      </div>
      <div id="tp-tv-screener-mount" class="tp-tv-screener-wrap"></div>
      <div class="tp-disclaimer">Powered by TradingView's official free embeddable Screener widget — zero login required, live Overview, Performance, Valuation, Dividends, Balance Sheet, Income Statement, Oscillators, and Trend-Following filters across all listed stocks.</div>
    `;

    panel.querySelectorAll("[data-tp-tvmkt]").forEach((btn) =>
      btn.addEventListener("click", () => {
        STATE.tvMarket = btn.getAttribute("data-tp-tvmkt");
        renderTVScreener();
      })
    );

    mountTradingViewWidget(
      document.getElementById("tp-tv-screener-mount"),
      "https://s3.tradingview.com/external-embedding/embed-widget-screener.js",
      {
        width: "100%",
        height: "100%",
        defaultColumn: "overview",
        defaultScreen: active.defaultScreen,
        market: active.id,
        showToolbar: true,
        colorTheme: "dark",
        locale: "en",
        isTransparent: true,
      }
    );
  }

  // ─── TAB 3: Market Mood & Heatmap ────────────────────────

  function renderMood() {
    const panel = document.getElementById("tp-panel-mood");
    if (!panel) return;
    const m = STATE.data.mood;
    const angle = -90 + (m.score / 100) * 180;
    const moodColor = m.score >= 75 ? "#00e676" : m.score >= 50 ? "#a3e635" : m.score >= 30 ? "#ff9800" : "#ff5252";
    const advPct = m.totalInStocks ? (m.adv / m.totalInStocks) * 100 : 50;

    const hmAssets = STATE.data.assets
      .filter((a) => {
        if (STATE.hmMarket === "IN") return a.mkt === "IN" && a.t === "STOCK" && a.s.endsWith(".NS");
        if (STATE.hmMarket === "US") return a.mkt === "US" && a.t === "STOCK";
        return a.t === "ETF" || a.t === "COMMODITY" || a.t === "CRYPTO" || a.t === "INDEX";
      })
      .sort((a, b) => (b[STATE.hmPeriod] ?? -999) - (a[STATE.hmPeriod] ?? -999));

    panel.innerHTML = `
      <div class="tp-grid-2">
        <div class="tp-card tp-mood-wrap">
          <h4 class="tp-card-title" style="align-self:flex-start">🌡️ MARKET MOOD INDEX (INDIA COMPOSITE)</h4>
          <svg viewBox="0 0 260 150" style="width:100%;max-width:310px">
            <defs><linearGradient id="tpMoodGrad" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#ff3b30"/><stop offset="35%" stop-color="#ff9800"/><stop offset="65%" stop-color="#cddc39"/><stop offset="100%" stop-color="#00e676"/></linearGradient></defs>
            <path d="M 25 130 A 105 105 0 0 1 235 130" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="18" stroke-linecap="round"/>
            <path d="M 25 130 A 105 105 0 0 1 235 130" fill="none" stroke="url(#tpMoodGrad)" stroke-width="14" stroke-linecap="round"/>
            <g transform="translate(130,130) rotate(${angle})"><line x1="0" y1="0" x2="0" y2="-86" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/><circle cx="0" cy="0" r="8" fill="#00f0ff"/></g>
            <text x="25" y="147" fill="#ff5252" font-size="9" font-family="Orbitron,sans-serif">FEAR</text>
            <text x="200" y="147" fill="#00e676" font-size="9" font-family="Orbitron,sans-serif">GREED</text>
          </svg>
          <div style="font-family:var(--font-terminal);font-size:32px;font-weight:900;color:${moodColor};margin-top:-6px">${m.score}<span style="font-size:14px;color:#8b949e"> / 100</span></div>
          <div style="font-family:var(--font-cyber);font-size:12px;font-weight:800;letter-spacing:1.5px;color:${moodColor}">${esc(m.label)}</div>
          <div class="tp-kpi-sub" style="text-align:center;margin-top:6px">VIX 30% · Breadth 25% · SMA50/200 Trend 25% · Avg RSI 20%</div>
        </div>
        <div class="tp-card">
          <h4 class="tp-card-title">📊 MARKET BREADTH & INTERNALS (NIFTY 50 UNIVERSE)</h4>
          <div style="margin-bottom:14px">
            <div style="display:flex;justify-content:space-between;font-size:12px"><span class="tp-pos">▲ Advancers: ${m.adv}</span><span class="tp-neg">▼ Decliners: ${m.dec}</span></div>
            <div class="tp-bar-track"><div class="tp-bar-fill-pos" style="width:${advPct.toFixed(1)}%"></div><div class="tp-bar-fill-neg" style="width:${(100 - advPct).toFixed(1)}%"></div></div>
          </div>
          <div style="margin-bottom:14px">
            <div style="display:flex;justify-content:space-between;font-size:12px"><span>Trading Above 50-DMA</span><strong style="color:#00f0ff">${m.pctAbove50}%</strong></div>
            <div class="tp-bar-track"><div class="tp-bar-fill-pri" style="width:${m.pctAbove50}%"></div></div>
          </div>
          <div style="margin-bottom:14px">
            <div style="display:flex;justify-content:space-between;font-size:12px"><span>Trading Above 200-DMA</span><strong style="color:#00e676">${m.pctAbove200}%</strong></div>
            <div class="tp-bar-track"><div class="tp-bar-fill-pos" style="width:${m.pctAbove200}%"></div></div>
          </div>
          <div class="tp-grid-4" style="margin-bottom:0">
            <div class="tp-card" style="padding:10px"><div class="tp-kpi-label">INDIA VIX</div><div class="tp-kpi-val" style="font-size:18px;color:${(m.vix ?? 15) > 18 ? "#ff9800" : "#00e676"}">${fmtNum(m.vix, 2)}</div></div>
            <div class="tp-card" style="padding:10px"><div class="tp-kpi-label">AVG RSI(14)</div><div class="tp-kpi-val" style="font-size:18px;color:#00f0ff">${fmtNum(m.avgRsi, 1)}</div></div>
            <div class="tp-card" style="padding:10px"><div class="tp-kpi-label">NEAR 52W HI</div><div class="tp-kpi-val tp-pos" style="font-size:18px">${m.nearHigh}</div></div>
            <div class="tp-card" style="padding:10px"><div class="tp-kpi-label">NEAR 52W LO</div><div class="tp-kpi-val tp-neg" style="font-size:18px">${m.nearLow}</div></div>
          </div>
        </div>
      </div>
      <div class="tp-card">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px">
          <h4 class="tp-card-title" style="margin:0">🗺️ PERFORMANCE HEATMAP (${hmAssets.length} ASSETS — CLICK TILE FOR FULL LAB)</h4>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${["IN", "US", "MACRO"].map((k) => `<button class="tp-chip ${STATE.hmMarket === k ? "active" : ""}" data-tp-hmmkt="${k}">${k === "IN" ? "🇮🇳 India 50" : k === "US" ? "🇺🇸 US 30" : "🌐 ETFs/Indices"}</button>`).join("")}
            ${[["d1", "1D"], ["w1", "1W"], ["m1", "1M"], ["m3", "3M"], ["y1", "1Y"]].map(([k, l]) => `<button class="tp-chip ${STATE.hmPeriod === k ? "active" : ""}" data-tp-hmper="${k}">${l}</button>`).join("")}
          </div>
        </div>
        <div class="tp-heatmap">
          ${hmAssets.map((a) => {
            const v = a[STATE.hmPeriod];
            return `<div class="tp-hm-tile" style="background:${hmColor(v)}" data-tp-open="${esc(a.s)}" title="${esc(a.n)}: ${fmtPct(v)}"><div class="tp-hm-sym">${esc(a.s.replace(".NS", "").replace(".BO", ""))}</div><div class="tp-hm-val">${fmtPct(v, 1)}</div></div>`;
          }).join("")}
        </div>
      </div>
    `;
    panel.querySelectorAll("[data-tp-hmmkt]").forEach((b) => b.addEventListener("click", () => { STATE.hmMarket = b.getAttribute("data-tp-hmmkt"); renderMood(); }));
    panel.querySelectorAll("[data-tp-hmper]").forEach((b) => b.addEventListener("click", () => { STATE.hmPeriod = b.getAttribute("data-tp-hmper"); renderMood(); }));
    panel.querySelectorAll("[data-tp-open]").forEach((t) => t.addEventListener("click", () => openInDossier(t.getAttribute("data-tp-open"))));
  }

  // ─── TAB 4: Any Stock / ETF Lab (Live Global Search + Quant Signals + Official TradingView Suite) ───

  function buildAssetFromYahooChart(sym, json, fallbackName) {
    const result = json?.chart?.result?.[0];
    if (!result?.timestamp || !result?.indicators?.quote?.[0]?.close) return null;
    const ts = result.timestamp;
    const q = result.indicators.quote[0];
    const dates = [], closes = [], vols = [];
    for (let i = 0; i < ts.length; i++) {
      const c = q.close[i];
      if (c === null || c === undefined || isNaN(c)) continue;
      dates.push(new Date(ts[i] * 1000).toISOString().slice(0, 10));
      closes.push(+c.toFixed(2));
      vols.push(q.volume?.[i] || 0);
    }
    if (closes.length < 5) return null;
    const price = result.meta?.regularMarketPrice ?? closes[closes.length - 1];
    const prev = closes.length >= 2 ? closes[closes.length - 2] : (result.meta?.chartPreviousClose ?? price);
    const pct = (b) => closes.length > b && closes[closes.length - 1 - b] > 0 ? +(((price - closes[closes.length - 1 - b]) / closes[closes.length - 1 - b]) * 100).toFixed(2) : null;
    const s20 = calcSMA(closes, 20), s50 = calcSMA(closes, 50), s100 = calcSMA(closes, 100), s200 = calcSMA(closes, 200);
    const rsi = calcRSI(closes, 14);
    const macdObj = calcMACD(closes);
    const vol = calcAnnualVol(closes);
    const mdd = calcMaxDrawdown(closes);
    const h52 = Math.max(...closes), l52 = Math.min(...closes);
    const avgVol20 = vols.length >= 20 ? vols.slice(-21, -1).reduce((a, b) => a + b, 0) / 20 : 0;
    const vr = avgVol20 > 0 ? +(vols[vols.length - 1] / avgVol20).toFixed(2) : null;

    const monthEnds = {};
    dates.forEach((d, i) => { monthEnds[d.slice(0, 7)] = closes[i]; });
    const mKeys = Object.keys(monthEnds).sort();
    const mo = [];
    for (let i = 1; i < mKeys.length; i++) {
      const p0 = monthEnds[mKeys[i - 1]], p1 = monthEnds[mKeys[i]];
      if (p0 > 0) mo.push({ m: mKeys[i], r: +(((p1 - p0) / p0) * 100).toFixed(2) });
    }

    let score = 50;
    if (s50 && price > s50) score += 10; else if (s50) score -= 8;
    if (s200 && price > s200) score += 12; else if (s200) score -= 10;
    if (rsi !== null) { if (rsi >= 48 && rsi <= 68) score += 8; else if (rsi < 35) score += 5; else if (rsi > 75) score -= 8; else if (rsi < 45) score -= 4; }
    if (macdObj.hist !== null) score += macdObj.hist >= 0 ? 6 : -6;
    const m3 = pct(63), y1 = pct(Math.min(251, closes.length - 1));
    if (m3 !== null) score += Math.max(-8, Math.min(8, m3 * 0.4));
    if (y1 !== null) score += Math.max(-8, Math.min(8, y1 * 0.2));
    if (mdd < -35) score -= 6; else if (mdd > -15) score += 4;
    score = Math.round(Math.max(0, Math.min(100, score)));

    return {
      s: sym,
      n: result.meta?.longName || result.meta?.shortName || fallbackName || sym,
      mkt: sym.endsWith(".NS") || sym.endsWith(".BO") ? "IN" : "US",
      t: result.meta?.instrumentType || "LIVE",
      cur: result.meta?.currency === "INR" || sym.endsWith(".NS") || sym.endsWith(".BO") ? "INR" : "USD",
      p: +Number(price).toFixed(2),
      d1: prev ? +(((price - prev) / prev) * 100).toFixed(2) : 0,
      w1: pct(5), m1: pct(21), m3, m6: pct(126), y1,
      h52: +h52.toFixed(2), l52: +l52.toFixed(2),
      dh: h52 ? +(((price - h52) / h52) * 100).toFixed(2) : 0,
      dl: l52 ? +(((price - l52) / l52) * 100).toFixed(2) : 0,
      s20, s50, s100, s200, rsi, macd: macdObj.macd, msig: macdObj.signal, mhist: macdObj.hist,
      vol, mdd, vr, beta: null, sc: score, mo: mo.slice(-12), dt: dates.slice(-252), cl: closes.slice(-252),
    };
  }

  function computeHiddenSignals(a) {
    const sigs = [];
    const bb = calcBollingerPos(a.cl, 20);
    if (a.s50 && a.s200) {
      if (a.s50 > a.s200) sigs.push({ t: "GOLDEN CROSS REGIME", d: `SMA50 (${fmtNum(a.s50)}) > SMA200 (${fmtNum(a.s200)}) — structural bull alignment`, c: "bull" });
      else sigs.push({ t: "DEATH CROSS REGIME", d: `SMA50 (${fmtNum(a.s50)}) < SMA200 (${fmtNum(a.s200)}) — defensive/bear alignment`, c: "bear" });
    }
    if (bb) {
      const squeeze = bb.widthPct < 9;
      sigs.push({
        t: squeeze ? "BOLLINGER SQUEEZE ⚡" : `BOLLINGER %B: ${bb.pctB}%`,
        d: squeeze ? `Tight band width (${bb.widthPct}%) — breakout energy building` : bb.pctB > 90 ? "Price stretched near upper band" : bb.pctB < 15 ? "Price hugging lower band (oversold watch)" : `Mid-channel band width ${bb.widthPct}%`,
        c: squeeze ? "warn" : bb.pctB < 20 ? "bull" : bb.pctB > 90 ? "bear" : "",
      });
    }
    if (a.vr !== null) {
      sigs.push({
        t: a.vr >= 1.5 ? "INSTITUTIONAL VOLUME SPIKE" : a.vr < 0.7 ? "LOW VOLUME CONSOLIDATION" : "NORMAL VOLUME FLOW",
        d: `${fmtNum(a.vr, 2)}× vs 20-day average volume`,
        c: a.vr >= 1.5 ? (a.d1 >= 0 ? "bull" : "bear") : "",
      });
    }
    if (a.mo && a.mo.length >= 4) {
      const posMo = a.mo.filter((x) => x.r >= 0).length;
      const pct = Math.round((posMo / a.mo.length) * 100);
      sigs.push({
        t: `TREND CONSISTENCY: ${pct}%`,
        d: `${posMo} of last ${a.mo.length} months closed positive`,
        c: pct >= 60 ? "bull" : pct <= 40 ? "bear" : "warn",
      });
    }
    if (a.dh !== null) {
      sigs.push({
        t: a.dh >= -5 ? "52W BREAKOUT ZONE" : a.dh <= -25 ? "DEEP DRAWDOWN ZONE" : "MID-RANGE PULLBACK",
        d: `${fmtPct(a.dh, 1)} from 52W high · +${Math.abs(a.dl).toFixed(1)}% above 52W low`,
        c: a.dh >= -5 ? "bull" : a.dh <= -25 ? "bear" : "warn",
      });
    }
    if (a.mhist !== null) {
      sigs.push({
        t: a.mhist >= 0 ? "MACD MOMENTUM POSITIVE" : "MACD MOMENTUM NEGATIVE",
        d: `MACD ${fmtNum(a.macd, 3)} vs Signal ${fmtNum(a.msig, 3)}`,
        c: a.mhist >= 0 ? "bull" : "bear",
      });
    }
    return sigs;
  }

  async function searchLiveSymbols(query) {
    const q = query.trim();
    if (q.length < 2) return [];
    const base = proxyBase();
    try {
      const data = await fetchJsonWithTimeout(`${base}/api/yahoo-search?q=${encodeURIComponent(q)}&quotesCount=10`, 8000);
      return (data.quotes || []).filter((x) => x.symbol).slice(0, 10);
    } catch (_) {
      return STATE.data.assets
        .filter((a) => a.s.toLowerCase().includes(q.toLowerCase()) || a.n.toLowerCase().includes(q.toLowerCase()))
        .slice(0, 10)
        .map((a) => ({ symbol: a.s, shortname: a.n, exchange: a.mkt, quoteType: a.t }));
    }
  }

  async function loadAnySymbolLive(sym, nameHint = "") {
    const panel = document.getElementById("tp-panel-dossier");
    if (panel) panel.innerHTML = `<div class="tp-card tp-empty">📡 Fetching live 1Y data & quant signals for <strong>${esc(sym)}</strong>...</div>`;
    const cached = STATE.data.assets.find((a) => a.s.toUpperCase() === sym.toUpperCase());
    try {
      const json = await fetchJsonWithTimeout(`${proxyBase()}/api/yahoo-chart/${encodeURIComponent(sym)}?interval=1d&range=1y`, 10000);
      const built = buildAssetFromYahooChart(sym, json, nameHint);
      if (built) {
        if (cached && cached.beta !== null) built.beta = cached.beta;
        openInDossier(built.s, built);
        return;
      }
    } catch (_) {}
    if (cached) openInDossier(cached.s, null);
    else if (panel) {
      panel.innerHTML = `<div class="tp-card tp-empty">⚠️ Could not load live chart for <strong>${esc(sym)}</strong>. Try exact ticker like <code>RELIANCE.NS</code>, <code>TCS.BO</code>, <code>INFY.NS</code>, <code>AAPL</code>, <code>GOLDBEES.NS</code>.</div>`;
    }
  }

  function renderDossier() {
    const panel = document.getElementById("tp-panel-dossier");
    if (!panel) return;
    const a = (STATE.liveAsset && STATE.liveAsset.s === STATE.selectedSym)
      ? STATE.liveAsset
      : STATE.data.assets.find((x) => x.s === STATE.selectedSym) || STATE.data.assets[0];
    if (!a) return;

    const rangeSpan = a.h52 - a.l52;
    const rangePct = rangeSpan > 0 ? Math.max(0, Math.min(100, ((a.p - a.l52) / rangeSpan) * 100)) : 50;
    const curSym = a.cur === "INR" ? "₹" : "$";
    const tvSym = toTradingViewSymbol(a.s);
    const signals = computeHiddenSignals(a);
    const deepLinks = buildDeepLinks(a.s);

    panel.innerHTML = `
      <div class="tp-search-bar">
        <input type="text" id="tp-live-sym-input" class="tp-input" style="flex:1;min-width:230px" placeholder="Search ANY stock or ETF globally (e.g. ZOMATO, SUZLON, BEL, AAPL, QQQ, GOLDBEES)..." autocomplete="off" />
        <button class="tp-btn" id="tp-live-sym-search">🔍 SEARCH LIVE</button>
        <select id="tp-dossier-select" class="tp-select" style="max-width:240px">
          ${STATE.data.assets.map((x) => `<option value="${esc(x.s)}" ${x.s === a.s ? "selected" : ""}>${esc(x.s)} (${esc(x.t)})</option>`).join("")}
        </select>
        <div id="tp-live-suggest" class="tp-suggest-list" style="display:none"></div>
      </div>

      <div class="tp-deeplinks">
        <span style="font-size:10px;color:#8b949e;font-family:var(--font-cyber)">OPEN IN:</span>
        ${deepLinks.map((l) => `<a class="tp-deeplink" href="${l.url}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`).join("")}
        <button class="tp-btn" id="tp-open-deep-sim" style="margin-left:auto">🤖 AI DEEP ANALYZER →</button>
        <button class="tp-btn tp-btn-emerald" id="tp-add-to-port">+ ADD TO PORTFOLIO</button>
      </div>

      <div class="tp-grid-4">
        <div class="tp-card"><div class="tp-kpi-label">${esc(a.s)} · ${esc(a.t)}</div><div class="tp-kpi-val">${curSym}${fmtNum(a.p)}</div><div class="tp-kpi-sub ${clsPct(a.d1)}">${fmtPct(a.d1)} today</div></div>
        <div class="tp-card"><div class="tp-kpi-label">QUANT SCORE</div><div class="tp-kpi-val"><span class="tp-score-pill ${scoreClass(a.sc)}" style="font-size:18px;padding:3px 10px">${a.sc} / 100</span></div><div class="tp-kpi-sub">${a.sc >= 65 ? "BULLISH TREND" : a.sc >= 45 ? "NEUTRAL / MIXED" : "BEARISH / WEAK"}</div></div>
        <div class="tp-card"><div class="tp-kpi-label">VOL σ / BETA</div><div class="tp-kpi-val" style="color:#ffcc00">${fmtNum(a.vol, 1)}%${a.beta !== null ? ` · ${fmtNum(a.beta, 2)}β` : ""}</div><div class="tp-kpi-sub">Max Drawdown: <span class="tp-neg">${fmtPct(a.mdd, 1)}</span></div></div>
        <div class="tp-card"><div class="tp-kpi-label">RSI(14) & MACD</div><div class="tp-kpi-val" style="color:#00f0ff">${fmtNum(a.rsi, 1)}</div><div class="tp-kpi-sub">MACD Hist: <span class="${clsPct(a.mhist)}">${fmtNum(a.mhist, 3)}</span></div></div>
      </div>

      <div class="tp-card" style="margin-bottom:14px">
        <h4 class="tp-card-title">🕵️ QUANT SIGNALS & HIDDEN TECHNICAL INSIGHTS — ${esc(a.n)}</h4>
        <div class="tp-signal-grid">
          ${signals.map((sg) => `<div class="tp-signal-card ${sg.c}"><div style="font-family:var(--font-cyber);font-size:9.5px;font-weight:800;color:#fff">${esc(sg.t)}</div><div style="font-size:11px;color:#9aa5b1;margin-top:3px">${esc(sg.d)}</div></div>`).join("")}
        </div>
      </div>

      <div class="tp-card" style="margin-bottom:14px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
          <h4 class="tp-card-title" style="margin:0">📈 1-YEAR PRICE ACTION — ${esc(a.n)}</h4>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <span style="font-size:10px;color:#8b949e">Compare vs:</span>
            <select id="tp-compare-select" class="tp-select" style="padding:4px 8px;font-size:11px">
              <option value="">None (Price View)</option>
              ${STATE.data.assets.filter((x) => x.s !== a.s).map((x) => `<option value="${esc(x.s)}" ${STATE.compareSym === x.s ? "selected" : ""}>${esc(x.s)} (${esc(x.t)})</option>`).join("")}
            </select>
          </div>
        </div>
        <div id="tp-dossier-chart" class="tp-chart-box"></div>
        <div id="tp-compare-stats" style="margin-top:8px"></div>
        <div style="margin-top:12px">
          <div style="display:flex;justify-content:space-between;font-size:11px;color:#8b949e;font-family:var(--font-terminal)">
            <span>52W LOW: ${curSym}${fmtNum(a.l52)}</span><span>POSITION: ${rangePct.toFixed(0)}%</span><span>52W HIGH: ${curSym}${fmtNum(a.h52)}</span>
          </div>
          <div class="tp-range-bar"><div class="tp-range-pin" style="left:${rangePct.toFixed(1)}%"></div></div>
        </div>
      </div>

      <div class="tp-grid-2">
        <div class="tp-card">
          <h4 class="tp-card-title">🪜 RETURN LADDER</h4>
          <div class="tp-grid-4" style="grid-template-columns:repeat(3,1fr);margin-bottom:0">
            ${[["1D", a.d1], ["1W", a.w1], ["1M", a.m1], ["3M", a.m3], ["6M", a.m6], ["1Y", a.y1]].map(([l, v]) => `<div class="tp-card" style="padding:10px;text-align:center"><div class="tp-kpi-label">${l}</div><div class="tp-kpi-val ${clsPct(v)}" style="font-size:16px">${fmtPct(v)}</div></div>`).join("")}
          </div>
        </div>
        <div class="tp-card">
          <h4 class="tp-card-title">🧭 MOVING AVERAGE STACK</h4>
          ${[["SMA 20", a.s20], ["SMA 50", a.s50], ["SMA 100", a.s100], ["SMA 200", a.s200]].map(([lbl, val]) => {
            const diff = val ? ((a.p - val) / val) * 100 : null;
            const above = val !== null && a.p >= val;
            return `<div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-family:var(--font-terminal);font-size:12px"><span style="color:#8b949e">${lbl}</span><span>${val !== null ? curSym + fmtNum(val) : "—"}</span><span class="${above ? "tp-pos" : "tp-neg"}">${diff !== null ? `${above ? "ABOVE" : "BELOW"} (${fmtPct(diff, 1)})` : "—"}</span></div>`;
          }).join("")}
        </div>
      </div>

      <div class="tp-card" style="margin-bottom:14px">
        <h4 class="tp-card-title">📅 MONTHLY RETURNS HEATMAP (LAST 12 MONTHS)</h4>
        <div class="tp-monthly-grid">
          ${(a.mo || []).map((x) => `<div class="tp-mo-cell" style="background:${hmColor(x.r)}"><div style="color:#cbd5e1;font-size:9px">${esc(x.m)}</div><div style="font-weight:800;color:#fff;margin-top:2px">${fmtPct(x.r, 1)}</div></div>`).join("") || `<div class="tp-neu">Insufficient monthly history</div>`}
        </div>
      </div>

      <div class="tp-card">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
          <h4 class="tp-card-title" style="margin:0">🏛️ OFFICIAL LIVE TRADINGVIEW INSIGHTS (${esc(tvSym)})</h4>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            ${["BSE", "NSE", "NASDAQ", "NYSE"].map((ex) => `<button class="tp-chip ${STATE.tvExchangeOverride === ex ? "active" : ""}" data-tp-tvex="${ex}">${ex}</button>`).join("")}
            <button class="tp-chip ${STATE.tvExchangeOverride === "" ? "active" : ""}" data-tp-tvex="">Auto</button>
          </div>
        </div>
        <div class="tp-tv-grid">
          <div id="tp-tv-tech" class="tp-tv-box"></div>
          <div id="tp-tv-prof" class="tp-tv-box tp-tv-box-short"></div>
        </div>
        <div id="tp-tv-fin" class="tp-tv-box tp-tv-box-tall" style="margin-top:14px"></div>
        <div class="tp-disclaimer">If an Indian symbol shows restricted on TradingView embeds, toggle <b>BSE</b> above (BSE embeds work free without login). Click <b>Screener.in (Your Login) ↗</b> above to jump straight into your own authenticated consolidated fundamentals page.</div>
      </div>
    `;

    // Wire search & suggestions
    const symInp = document.getElementById("tp-live-sym-input");
    const sugBox = document.getElementById("tp-live-suggest");
    const runSearch = async () => {
      const q = symInp.value.trim();
      if (!q) return;
      sugBox.style.display = "block";
      sugBox.innerHTML = `<div class="tp-suggest-item" style="color:#8b949e">Searching global exchanges...</div>`;
      const results = await searchLiveSymbols(q);
      if (results.length === 0) {
        sugBox.innerHTML = `<div class="tp-suggest-item" style="color:#ff9800">No matches found — try clicking to load exact ticker "${esc(q.toUpperCase())}"</div>`;
        sugBox.firstChild.addEventListener("click", () => { sugBox.style.display = "none"; loadAnySymbolLive(q.toUpperCase()); });
        return;
      }
      sugBox.innerHTML = results.map((r) => `
        <div class="tp-suggest-item" data-pick-sym="${esc(r.symbol)}" data-pick-name="${esc(r.shortname || r.longname || r.symbol)}">
          <div><strong style="color:#00f0ff">${esc(r.symbol)}</strong> <span style="color:#cbd5e1;margin-left:6px">${esc(r.shortname || r.longname || "")}</span></div>
          <span style="font-size:10px;color:#8b949e">${esc(r.exchDisp || r.exchange || "")} · ${esc(r.quoteType || "")}</span>
        </div>`).join("");
      sugBox.querySelectorAll("[data-pick-sym]").forEach((item) => {
        item.addEventListener("click", () => {
          sugBox.style.display = "none";
          loadAnySymbolLive(item.getAttribute("data-pick-sym"), item.getAttribute("data-pick-name"));
        });
      });
    };
    document.getElementById("tp-live-sym-search")?.addEventListener("click", runSearch);
    symInp?.addEventListener("keydown", (e) => { if (e.key === "Enter") runSearch(); });
    document.getElementById("tp-dossier-select")?.addEventListener("change", (e) => {
      STATE.liveAsset = null; STATE.selectedSym = e.target.value; STATE.tvExchangeOverride = ""; renderDossier();
    });
    panel.querySelectorAll("[data-tp-tvex]").forEach((b) =>
      b.addEventListener("click", () => { STATE.tvExchangeOverride = b.getAttribute("data-tp-tvex"); renderDossier(); })
    );
    document.getElementById("tp-open-deep-sim")?.addEventListener("click", () => {
      if (typeof window.filterCategory === "function") window.filterCategory("ai-analyzer");
      const si = document.getElementById("sim-search-input"), sb = document.getElementById("sim-analyze-btn");
      if (si && sb) { si.value = a.s; sb.click(); }
    });
    document.getElementById("tp-add-to-port")?.addEventListener("click", () => {
      if (!STATE.data.assets.some((x) => x.s === a.s)) {
        STATE.data.assets.push(a);
      }
      if (!STATE.portfolio.some((h) => h.s === a.s)) {
        STATE.portfolio.push({ s: a.s, w: 10 });
        savePortfolio();
      }
      switchTab("risk");
    });

    document.getElementById("tp-compare-select")?.addEventListener("change", (e) => {
      STATE.compareSym = e.target.value;
      renderDossier();
    });
    const compAsset = STATE.compareSym ? STATE.data.assets.find((x) => x.s === STATE.compareSym) : null;
    if (compAsset) {
      drawCompareChart("tp-dossier-chart", a, compAsset);
    } else {
      drawLineChart("tp-dossier-chart", (a.dt || []).map((t, i) => ({ time: t, value: a.cl[i] })).filter((p) => p.value > 0), "dossierChart");
    }

    // Mount official free TradingView Technical Gauge, Profile & Financials widgets
    mountTradingViewWidget(document.getElementById("tp-tv-tech"), "https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js", {
      interval: "1D", width: "100%", isTransparent: true, height: "100%", symbol: tvSym, showIntervalTabs: true, displayMode: "single", locale: "en", colorTheme: "dark",
    });
    mountTradingViewWidget(document.getElementById("tp-tv-prof"), "https://s3.tradingview.com/external-embedding/embed-widget-symbol-profile.js", {
      width: "100%", height: "100%", isTransparent: true, colorTheme: "dark", symbol: tvSym, locale: "en",
    });
    mountTradingViewWidget(document.getElementById("tp-tv-fin"), "https://s3.tradingview.com/external-embedding/embed-widget-financials.js", {
      isTransparent: true, largeChartUrl: "", displayMode: "regular", width: "100%", height: "100%", colorTheme: "dark", symbol: tvSym, locale: "en",
    });
  }

  // ─── TAB 5: ANY Indian Mutual Fund & Live SIP Calculator (Official Free AMFI / MFapi.in) ───

  function parseMFDate(ddmmyyyy) {
    const [dd, mm, yyyy] = ddmmyyyy.split("-");
    return `${yyyy}-${mm}-${dd}`;
  }

  async function searchMutualFunds(q) {
    const query = q.trim();
    if (query.length < 2) return [];
    const urls = [
      `${proxyBase()}/api/mf-search/${encodeURIComponent(query)}`,
      `https://api.mfapi.in/mf/search?q=${encodeURIComponent(query)}`,
    ];
    for (const u of urls) {
      try {
        const res = await fetchJsonWithTimeout(u, 6000);
        if (Array.isArray(res) && res.length > 0) return res.slice(0, 25);
      } catch (_) {}
    }
    return [];
  }

  async function loadMutualFund(code) {
    const panel = document.getElementById("tp-panel-mf");
    if (panel) panel.innerHTML = `<div class="tp-card tp-empty">📡 Loading official AMFI daily NAV history for scheme <strong>#${code}</strong>...</div>`;
    const urls = [
      `${proxyBase()}/api/mf-nav/${encodeURIComponent(code)}`,
      `https://api.mfapi.in/mf/${encodeURIComponent(code)}`,
    ];
    for (const u of urls) {
      try {
        const json = await fetchJsonWithTimeout(u, 12000);
        if (json?.data?.length > 10) {
          const navs = [...json.data]
            .map((r) => ({ time: parseMFDate(r.date), value: parseFloat(r.nav) }))
            .filter((p) => !isNaN(p.value) && p.value > 0)
            .sort((a, b) => a.time.localeCompare(b.time));
          STATE.mfSelected = { code, meta: json.meta || {}, navs };
          renderMFLab();
          return;
        }
      } catch (_) {}
    }
    if (panel) panel.innerHTML = `<div class="tp-card tp-empty">⚠️ Unable to fetch NAV history for scheme #${code}. Try another fund or retry.</div>`;
  }

  function calcMFStats(navs) {
    if (!navs || navs.length < 2) return {};
    const last = navs[navs.length - 1];
    const lastDate = new Date(last.time);
    const findBackDays = (days) => {
      const target = lastDate.getTime() - days * 86400000;
      let best = null;
      for (let i = navs.length - 1; i >= 0; i--) {
        if (new Date(navs[i].time).getTime() <= target) { best = navs[i]; break; }
      }
      return best;
    };
    const cagr = (yrs) => {
      const old = findBackDays(yrs * 365.25);
      if (!old || old.value <= 0) return null;
      return +(((Math.pow(last.value / old.value, 1 / yrs)) - 1) * 100).toFixed(2);
    };
    const totalYrs = Math.max(0.1, (lastDate - new Date(navs[0].time)) / (365.25 * 86400000));
    const maxCagr = +(((Math.pow(last.value / navs[0].value, 1 / totalYrs)) - 1) * 100).toFixed(2);
    const vals = navs.slice(-252).map((x) => x.value);
    const vol = calcAnnualVol(vals);
    const mdd = calcMaxDrawdown(navs.map((x) => x.value));
    const c1 = cagr(1);
    const sharpe = c1 !== null && vol > 0 ? +(((c1 - 6.5) / vol)).toFixed(2) : null;
    return { latestNav: last.value, latestDate: last.time, c1, c3: cagr(3), c5: cagr(5), maxCagr, totalYrs: +totalYrs.toFixed(1), vol, mdd, sharpe };
  }

  function calcHistoricalSIP(navs, monthlyAmt, years) {
    if (!navs || navs.length < 30) return null;
    const last = navs[navs.length - 1];
    const startMs = new Date(last.time).getTime() - years * 365.25 * 86400000;
    const filtered = navs.filter((x) => new Date(x.time).getTime() >= startMs);
    if (filtered.length < 10) return null;
    const seenMonths = new Set();
    let units = 0, invested = 0, months = 0;
    for (const pt of filtered) {
      const ym = pt.time.slice(0, 7);
      if (!seenMonths.has(ym)) {
        seenMonths.add(ym);
        units += monthlyAmt / pt.value;
        invested += monthlyAmt;
        months++;
      }
    }
    const value = units * last.value;
    const profit = value - invested;
    const absPct = invested > 0 ? (profit / invested) * 100 : 0;
    return { months, invested, value, profit, absPct };
  }

  function renderMFLab() {
    const panel = document.getElementById("tp-panel-mf");
    if (!panel) return;
    const sel = STATE.mfSelected;
    const stats = sel ? calcMFStats(sel.navs) : null;
    const sip = sel ? calcHistoricalSIP(sel.navs, STATE.sipMonthly, STATE.sipYears) : null;

    panel.innerHTML = `
      <div class="tp-chip-row">
        <span style="font-size:10px;color:#8b949e;align-self:center;font-family:var(--font-cyber)">POPULAR DIRECT GROWTH:</span>
        ${POPULAR_MFS.map((f) => `<button class="tp-chip ${sel && sel.code === f.code ? "active" : ""}" data-tp-mfcode="${f.code}">${esc(f.label)}</button>`).join("")}
      </div>
      <div class="tp-search-bar">
        <input type="text" id="tp-mf-search-input" class="tp-input" style="flex:1;min-width:240px" placeholder="Search ANY of 10,000+ Indian Mutual Funds (e.g. Parag Parikh, Quant, Nippon Small Cap, HDFC)..." value="${esc(STATE.mfQuery)}" />
        <button class="tp-btn" id="tp-mf-search-btn">🔍 SEARCH AMFI / MFAPI</button>
      </div>
      ${STATE.mfResults.length > 0 ? `
        <div class="tp-card" style="margin-bottom:14px;max-height:220px;overflow-y:auto">
          ${STATE.mfResults.map((r) => `<div class="tp-suggest-item" data-tp-mfpick="${r.schemeCode}"><span><strong style="color:#00f0ff">#${r.schemeCode}</strong> ${esc(r.schemeName)}</span><span style="font-size:10px;color:#00e676">LOAD →</span></div>`).join("")}
        </div>` : ""}

      ${!sel ? `<div class="tp-card tp-empty">Click any popular Mutual Fund chip above or search by name to load official AMFI historical NAV, CAGR, Sharpe, Max Drawdown & SIP backtest — <b>100% free forever, zero login</b>.</div>` : `
        <div class="tp-card" style="margin-bottom:14px">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px">
            <div>
              <h4 class="tp-card-title" style="margin:0">${esc(sel.meta.scheme_name || ("Scheme #" + sel.code))}</h4>
              <div style="font-size:11px;color:#8b949e;margin-top:3px">${esc(sel.meta.fund_house || "")} · ${esc(sel.meta.scheme_category || "")} · ${esc(sel.meta.scheme_type || "")}</div>
            </div>
            <div class="tp-deeplinks" style="margin:0">
              <a class="tp-deeplink" href="https://www.amfiindia.com/net-asset-value/nav-history" target="_blank" rel="noopener noreferrer">AMFI Official ↗</a>
              <a class="tp-deeplink" href="https://www.valueresearchonline.com/funds/" target="_blank" rel="noopener noreferrer">Value Research ↗</a>
            </div>
          </div>
        </div>

        <div class="tp-grid-4">
          <div class="tp-card"><div class="tp-kpi-label">LATEST NAV (${esc(stats.latestDate)})</div><div class="tp-kpi-val">₹${fmtNum(stats.latestNav, 4)}</div><div class="tp-kpi-sub">History: ${stats.totalYrs} yrs (${sel.navs.length} pts)</div></div>
          <div class="tp-card"><div class="tp-kpi-label">1Y / 3Y / 5Y CAGR</div><div class="tp-kpi-val ${clsPct(stats.c1)}" style="font-size:16px">${fmtPct(stats.c1, 1)} · ${fmtPct(stats.c3, 1)} · ${fmtPct(stats.c5, 1)}</div><div class="tp-kpi-sub">Since Inception: <strong class="${clsPct(stats.maxCagr)}">${fmtPct(stats.maxCagr, 1)}/yr</strong></div></div>
          <div class="tp-card"><div class="tp-kpi-label">RISK (VOL σ / SHARPE)</div><div class="tp-kpi-val" style="color:#ffcc00">${fmtNum(stats.vol, 1)}% · ${stats.sharpe !== null ? fmtNum(stats.sharpe, 2) : "—"}</div><div class="tp-kpi-sub">vs 6.5% Risk-Free Rate</div></div>
          <div class="tp-card"><div class="tp-kpi-label">MAX DRAWDOWN</div><div class="tp-kpi-val tp-neg">${fmtPct(stats.mdd, 1)}</div><div class="tp-kpi-sub">Worst peak-to-trough fall</div></div>
        </div>

        <div class="tp-card" style="margin-bottom:14px">
          <h4 class="tp-card-title">📈 HISTORICAL NAV GROWTH CURVE (OFFICIAL AMFI DAILY DATA)</h4>
          <div id="tp-mf-chart" class="tp-chart-box"></div>
        </div>

        <div class="tp-card">
          <h4 class="tp-card-title">🧮 REAL HISTORICAL SIP BACKTEST CALCULATOR</h4>
          <div class="tp-controls">
            <label style="font-size:11px;color:#8b949e">Monthly SIP (₹):
              <input type="number" id="tp-sip-amt" class="tp-input" style="width:110px" min="500" step="500" value="${STATE.sipMonthly}" />
            </label>
            <label style="font-size:11px;color:#8b949e">Duration (Years):
              <select id="tp-sip-yrs" class="tp-select">
                ${[1, 3, 5, 7, 10].map((y) => `<option value="${y}" ${STATE.sipYears === y ? "selected" : ""}>${y} Year${y > 1 ? "s" : ""}</option>`).join("")}
              </select>
            </label>
          </div>
          ${sip ? `
            <div class="tp-sip-result">
              <div class="tp-card" style="padding:10px"><div class="tp-kpi-label">TOTAL INVESTED (${sip.months}m)</div><div class="tp-kpi-val" style="font-size:18px">${fmtMoney(sip.invested, "INR")}</div></div>
              <div class="tp-card" style="padding:10px"><div class="tp-kpi-label">CURRENT VALUE</div><div class="tp-kpi-val tp-pos" style="font-size:18px">${fmtMoney(sip.value, "INR")}</div></div>
              <div class="tp-card" style="padding:10px"><div class="tp-kpi-label">WEALTH GAIN</div><div class="tp-kpi-val ${clsPct(sip.profit)}" style="font-size:18px">${sip.profit >= 0 ? "+" : "-"}${fmtMoney(Math.abs(sip.profit), "INR")}</div></div>
              <div class="tp-card" style="padding:10px"><div class="tp-kpi-label">ABSOLUTE RETURN</div><div class="tp-kpi-val ${clsPct(sip.absPct)}" style="font-size:18px">${fmtPct(sip.absPct, 1)}</div></div>
            </div>` : `<div class="tp-kpi-sub">Insufficient history for this duration.</div>`}
          <div class="tp-disclaimer">Historical SIP simulation buys on the first available NAV of each month using official AMFI/MFapi.in records. Past performance does not guarantee future returns.</div>
        </div>
      `}
    `;

    panel.querySelectorAll("[data-tp-mfcode]").forEach((b) =>
      b.addEventListener("click", () => loadMutualFund(Number(b.getAttribute("data-tp-mfcode"))))
    );
    const runMFSearch = async () => {
      const val = document.getElementById("tp-mf-search-input")?.value || "";
      STATE.mfQuery = val;
      STATE.mfResults = await searchMutualFunds(val);
      renderMFLab();
    };
    document.getElementById("tp-mf-search-btn")?.addEventListener("click", runMFSearch);
    document.getElementById("tp-mf-search-input")?.addEventListener("keydown", (e) => { if (e.key === "Enter") runMFSearch(); });
    panel.querySelectorAll("[data-tp-mfpick]").forEach((el) =>
      el.addEventListener("click", () => { STATE.mfResults = []; loadMutualFund(Number(el.getAttribute("data-tp-mfpick"))); })
    );
    document.getElementById("tp-sip-amt")?.addEventListener("change", (e) => { STATE.sipMonthly = Math.max(500, Number(e.target.value) || 5000); renderMFLab(); });
    document.getElementById("tp-sip-yrs")?.addEventListener("change", (e) => { STATE.sipYears = Number(e.target.value) || 5; renderMFLab(); });

    if (sel) drawLineChart("tp-mf-chart", sel.navs.slice(-1260), "mfChart");
  }

  function drawLineChart(elId, pts, stateKey) {
    const box = document.getElementById(elId);
    if (!box) return;
    if (STATE[stateKey]) { try { STATE[stateKey].remove(); } catch (_) {} STATE[stateKey] = null; }
    box.innerHTML = "";
    if (!pts || pts.length < 2) { box.innerHTML = `<div class="tp-empty">No chart points available.</div>`; return; }

    if (typeof window.LightweightCharts !== "undefined" && window.LightweightCharts.createChart) {
      try {
        const chart = window.LightweightCharts.createChart(box, {
          width: box.clientWidth || 720,
          height: box.clientHeight || 310,
          layout: { background: { color: "#02060d" }, textColor: "#94a3b8" },
          grid: { vertLines: { color: "rgba(0,240,255,0.06)" }, horzLines: { color: "rgba(0,240,255,0.06)" } },
          rightPriceScale: { borderColor: "rgba(0,240,255,0.18)" },
          timeScale: { borderColor: "rgba(0,240,255,0.18)" },
        });
        const isUp = pts[pts.length - 1].value >= pts[0].value;
        const opts = {
          lineColor: isUp ? "#00e676" : "#ff5252",
          topColor: isUp ? "rgba(0,230,118,0.28)" : "rgba(255,82,82,0.28)",
          bottomColor: "rgba(0,0,0,0.0)",
          lineWidth: 2,
        };
        const series = chart.addSeries ? chart.addSeries(window.LightweightCharts.AreaSeries, opts) : chart.addAreaSeries(opts);
        series.setData(pts);
        chart.timeScale().fitContent();
        STATE[stateKey] = chart;
        return;
      } catch (_) {}
    }

    const vals = pts.map((p) => p.value);
    const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
    const w = 720, h = 240, pad = 20;
    const dPath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${(pad + (i / (pts.length - 1)) * (w - pad * 2)).toFixed(1)},${(pad + (1 - (p.value - min) / span) * (h - pad * 2)).toFixed(1)}`).join(" ");
    box.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:100%"><path d="${dPath}" fill="none" stroke="${vals[vals.length - 1] >= vals[0] ? "#00e676" : "#ff5252"}" stroke-width="2.2"/></svg>`;
  }

  function drawCompareChart(elId, a, b) {
    const box = document.getElementById(elId);
    const statsEl = document.getElementById("tp-compare-stats");
    if (!box) return;
    if (STATE.dossierChart) { try { STATE.dossierChart.remove(); } catch (_) {} STATE.dossierChart = null; }
    const mapA = {}, mapB = {};
    (a.dt || []).forEach((d, i) => { mapA[d] = a.cl[i]; });
    (b.dt || []).forEach((d, i) => { mapB[d] = b.cl[i]; });
    const dates = Object.keys(mapA).filter((d) => mapB[d] > 0 && mapA[d] > 0).sort();
    if (dates.length < 10) {
      box.innerHTML = `<div class="tp-empty">Not enough overlapping dates to compare ${esc(a.s)} vs ${esc(b.s)}.</div>`;
      return;
    }
    const baseA = mapA[dates[0]], baseB = mapB[dates[0]];
    const normA = dates.map((d) => ({ time: d, value: +((mapA[d] / baseA) * 100).toFixed(2) }));
    const normB = dates.map((d) => ({ time: d, value: +((mapB[d] / baseB) * 100).toFixed(2) }));
    const rA = [], rB = [];
    for (let i = 1; i < dates.length; i++) {
      rA.push(Math.log(mapA[dates[i]] / mapA[dates[i - 1]]));
      rB.push(Math.log(mapB[dates[i]] / mapB[dates[i - 1]]));
    }
    const mA = rA.reduce((s, v) => s + v, 0) / rA.length, mB = rB.reduce((s, v) => s + v, 0) / rB.length;
    let c = 0, vA = 0, vB = 0;
    for (let i = 0; i < rA.length; i++) { c += (rA[i] - mA) * (rB[i] - mB); vA += (rA[i] - mA) ** 2; vB += (rB[i] - mB) ** 2; }
    const corr = vA > 0 && vB > 0 ? c / Math.sqrt(vA * vB) : 0;
    const retA = normA[normA.length - 1].value - 100;
    const retB = normB[normB.length - 1].value - 100;
    const spread = retA - retB;
    if (statsEl) {
      statsEl.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:14px;font-family:var(--font-terminal);font-size:11px;padding:7px 10px;background:rgba(0,240,255,0.06);border-radius:4px">
        <span style="color:#00f0ff">● ${esc(a.s)}: <strong>${fmtPct(retA, 1)}</strong></span>
        <span style="color:#ffb703">● ${esc(b.s)}: <strong>${fmtPct(retB, 1)}</strong></span>
        <span>Outperformance: <strong class="${clsPct(spread)}">${fmtPct(spread, 1)}</strong></span>
        <span>Correlation: <strong style="color:#fff">${corr.toFixed(2)}</strong> (${dates.length} overlapping days)</span>
      </div>`;
    }
    if (typeof window.LightweightCharts !== "undefined" && window.LightweightCharts.createChart) {
      try {
        box.innerHTML = "";
        const chart = window.LightweightCharts.createChart(box, {
          width: box.clientWidth || 720, height: box.clientHeight || 310,
          layout: { background: { color: "#02060d" }, textColor: "#94a3b8" },
          grid: { vertLines: { color: "rgba(0,240,255,0.06)" }, horzLines: { color: "rgba(0,240,255,0.06)" } },
          rightPriceScale: { borderColor: "rgba(0,240,255,0.18)" }, timeScale: { borderColor: "rgba(0,240,255,0.18)" },
        });
        const sA = chart.addSeries ? chart.addSeries(window.LightweightCharts.LineSeries, { color: "#00f0ff", lineWidth: 2, title: a.s }) : chart.addLineSeries({ color: "#00f0ff", lineWidth: 2 });
        const sB = chart.addSeries ? chart.addSeries(window.LightweightCharts.LineSeries, { color: "#ffb703", lineWidth: 2, title: b.s }) : chart.addLineSeries({ color: "#ffb703", lineWidth: 2 });
        sA.setData(normA); sB.setData(normB);
        chart.timeScale().fitContent();
        STATE.dossierChart = chart;
        return;
      } catch (_) {}
    }
    const allV = [...normA.map((p) => p.value), ...normB.map((p) => p.value)];
    const min = Math.min(...allV), max = Math.max(...allV), span = max - min || 1;
    const w = 720, h = 240, pad = 20;
    const mkPath = (arr) => arr.map((p, i) => `${i === 0 ? "M" : "L"}${(pad + (i / (arr.length - 1)) * (w - pad * 2)).toFixed(1)},${(pad + (1 - (p.value - min) / span) * (h - pad * 2)).toFixed(1)}`).join(" ");
    box.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:100%"><path d="${mkPath(normA)}" fill="none" stroke="#00f0ff" stroke-width="2"/><path d="${mkPath(normB)}" fill="none" stroke="#ffb703" stroke-width="2"/></svg>`;
  }

  // ─── TAB 6: Aladdin-Inspired Risk & Stress Desk ──────────

  function computePortfolioMetrics() {
    const assetMap = Object.fromEntries(STATE.data.assets.map((a) => [a.s, a]));
    const active = STATE.portfolio.map((h) => ({ ...h, asset: assetMap[h.s] })).filter((h) => h.asset && h.w > 0);
    if (active.length === 0) return null;
    const totalW = active.reduce((s, h) => s + Number(h.w), 0);
    active.forEach((h) => { h.nw = h.w / totalW; });

    const maps = active.map((h) => { const m = {}; (h.asset.dt || []).forEach((dt, i) => { m[dt] = h.asset.cl[i]; }); return m; });
    const commonDates = Object.keys(maps[0]).filter((dt) => maps.every((m) => m[dt] !== undefined && m[dt] > 0)).sort();
    const benchSym = STATE.currency === "INR" ? "^NSEI" : "^GSPC";
    const bench = assetMap[benchSym] || STATE.data.assets.find((a) => a.t === "INDEX");
    const bMap = {};
    if (bench) bench.dt.forEach((dt, i) => { bMap[dt] = bench.cl[i]; });
    const datesToUse = commonDates.length >= 25 ? commonDates : Object.keys(maps[0]).sort().filter((dt) => maps.filter((m) => m[dt] !== undefined).length >= 1);

    const pRets = [], bRets = [], holdingRets = active.map(() => []);
    for (let i = 1; i < datesToUse.length; i++) {
      const d0 = datesToUse[i - 1], d1 = datesToUse[i];
      let pRet = 0, usedW = 0;
      const step = [];
      for (let j = 0; j < active.length; j++) {
        const p0 = maps[j][d0], p1 = maps[j][d1];
        if (p0 > 0 && p1 > 0) { const r = Math.log(p1 / p0); pRet += r * active[j].nw; usedW += active[j].nw; step.push(r); }
        else step.push(0);
      }
      if (usedW > 0.5) {
        pRets.push(pRet / usedW);
        step.forEach((r, j) => holdingRets[j].push(r));
        bRets.push(bMap[d0] > 0 && bMap[d1] > 0 ? Math.log(bMap[d1] / bMap[d0]) : 0);
      }
    }
    if (pRets.length < 15) return { active, totalW, error: "Not enough overlapping trading days across selected holdings." };

    const meanDaily = pRets.reduce((s, v) => s + v, 0) / pRets.length;
    const stdDaily = Math.sqrt(pRets.reduce((s, v) => s + (v - meanDaily) ** 2, 0) / (pRets.length - 1));
    const annRet = meanDaily * 252 * 100;
    const annVol = stdDaily * Math.sqrt(252) * 100;
    const rf = STATE.riskFreeRate;
    const sharpe = annVol > 0 ? (annRet - rf) / annVol : 0;
    const negRets = pRets.filter((r) => r < 0);
    const downStd = negRets.length ? Math.sqrt(negRets.reduce((s, v) => s + v ** 2, 0) / negRets.length) * Math.sqrt(252) * 100 : annVol;
    const sortino = downStd > 0 ? (annRet - rf) / downStd : 0;

    const sorted = [...pRets].sort((a, b) => a - b);
    const i95 = Math.max(0, Math.floor(sorted.length * 0.05));
    const i99 = Math.max(0, Math.floor(sorted.length * 0.01));
    const var95_1d = Math.abs(Math.min(0, sorted[i95])) * 100;
    const var99_1d = Math.abs(Math.min(0, sorted[i99])) * 100;
    const cvar95_1d = Math.abs(sorted.slice(0, i95 + 1).reduce((s, v) => s + v, 0) / (i95 + 1)) * 100;
    const var95_1m = var95_1d * Math.sqrt(21);

    let eq = 1, peak = 1, mdd = 0;
    pRets.forEach((r) => { eq *= Math.exp(r); if (eq > peak) peak = eq; const dd = ((eq - peak) / peak) * 100; if (dd < mdd) mdd = dd; });

    const bm = bRets.reduce((s, v) => s + v, 0) / bRets.length;
    const bAnnRet = bm * 252 * 100;
    let cov = 0, bv = 0, pv = 0;
    for (let i = 0; i < pRets.length; i++) { cov += (pRets[i] - meanDaily) * (bRets[i] - bm); bv += (bRets[i] - bm) ** 2; pv += (pRets[i] - meanDaily) ** 2; }
    const beta = bv > 0 ? cov / bv : 1;
    const r2 = bv > 0 && pv > 0 ? (cov ** 2) / (bv * pv) : 0;
    // Jensen's Alpha & Information Ratio (AMC Institutional Attribution)
    const alpha = annRet - (rf + beta * (bAnnRet - rf));
    const activeRets = pRets.map((r, i) => r - bRets[i]);
    const actMean = activeRets.reduce((s, v) => s + v, 0) / activeRets.length;
    const te = Math.sqrt(activeRets.reduce((s, v) => s + (v - actMean) ** 2, 0) / (activeRets.length - 1)) * Math.sqrt(252) * 100;
    const infoRatio = te > 0 ? (annRet - bAnnRet) / te : 0;

    // Diversification Ratio = Weighted Avg Individual Vol / Portfolio Vol
    const wAvgVol = active.reduce((s, h, idx) => {
      const ri = holdingRets[idx];
      const mi = ri.reduce((a, v) => a + v, 0) / ri.length;
      const vi = Math.sqrt(ri.reduce((a, v) => a + (v - mi) ** 2, 0) / Math.max(1, ri.length - 1)) * Math.sqrt(252) * 100;
      h.indVol = vi;
      return s + h.nw * vi;
    }, 0);
    const divRatio = annVol > 0 ? wAvgVol / annVol : 1;

    // Marginal / Component Risk Contribution (% of Portfolio Volatility driven by each holding)
    let rawCRSum = 0;
    active.forEach((h, idx) => {
      const ri = holdingRets[idx];
      const mi = ri.reduce((a, v) => a + v, 0) / ri.length;
      let covIP = 0;
      for (let k = 0; k < pRets.length; k++) covIP += (ri[k] - mi) * (pRets[k] - meanDaily);
      covIP /= Math.max(1, pRets.length - 1);
      h.rawCR = stdDaily > 0 ? h.nw * (covIP / stdDaily) * Math.sqrt(252) * 100 : 0;
      rawCRSum += h.rawCR;
    });
    active.forEach((h) => { h.riskShare = rawCRSum > 0 ? (h.rawCR / rawCRSum) * 100 : h.nw * 100; });

    // Sector Concentration Analysis
    const sectorTotals = {};
    active.forEach((h) => {
      const sec = h.asset.sec || "Diversified";
      sectorTotals[sec] = (sectorTotals[sec] || 0) + h.nw * 100;
    });
    const sectors = Object.entries(sectorTotals).sort((x, y) => y[1] - x[1]);
    const topSector = sectors[0] || ["—", 0];

    const corrHoldings = active.slice(0, 8);
    const corrMatrix = corrHoldings.map((_, i) => corrHoldings.map((__, j) => {
      if (i === j) return 1;
      const ri = holdingRets[i], rj = holdingRets[j];
      const mi = ri.reduce((s, v) => s + v, 0) / ri.length, mj = rj.reduce((s, v) => s + v, 0) / rj.length;
      let c = 0, vi = 0, vj = 0;
      for (let k = 0; k < ri.length; k++) { c += (ri[k] - mi) * (rj[k] - mj); vi += (ri[k] - mi) ** 2; vj += (rj[k] - mj) ** 2; }
      return vi > 0 && vj > 0 ? c / Math.sqrt(vi * vj) : 0;
    }));

    const isGold = (s) => /GOLD|GLD|GC=F|SILVER|SLV/i.test(s);
    const isTech = (s) => /TCS|INFY|HCL|WIPRO|TECHM|NVDA|MSFT|AAPL|GOOGL|META|AMZN|AMD|ADBE|CRM|QQQ|MON100|MAFANG/i.test(s);
    const isCrypto = (s) => /BTC/i.test(s);
    const stress = [
      { name: "Global Equity Crash (-15%)", desc: "Broad beta-scaled equity drawdown", pct: -15 * beta, color: "#ff3b30" },
      { name: "Market Correction (-10%)", desc: "Routine tactical risk-off pullback", pct: -10 * beta, color: "#ff7043" },
      { name: "Rate Hike Shock (+100 bps)", desc: "Tech -12%, Equity -6%, Gold +2%", pct: active.reduce((s, h) => s + h.nw * (isTech(h.s) ? -12 : isGold(h.s) ? 2 : isCrypto(h.s) ? -15 : -6), 0), color: "#ffcc00" },
      { name: "VIX 30 Volatility Spike", desc: "2× annualized daily shock event", pct: -var99_1d * 2.1, color: "#ff9800" },
      { name: "Safe-Haven Flight", desc: "Equities -8%, Gold/Silver +6%, Crypto -12%", pct: active.reduce((s, h) => s + h.nw * (isGold(h.s) ? 6 : isCrypto(h.s) ? -12 : -8), 0), color: "#9d4edd" },
      { name: "Risk-On Bull Surge (+12%)", desc: "Broad liquidity & earnings expansion rally", pct: 12 * Math.max(0.5, beta), color: "#00e676" },
    ];
    return { active, totalW, benchSym, samples: pRets.length, annRet, annVol, sharpe, sortino, beta, r2, alpha, te, infoRatio, divRatio, sectors, topSector, mdd, var95_1d, var99_1d, cvar95_1d, var95_1m, corrHoldings, corrMatrix, stress };
  }

  function corrColor(c) {
    if (c >= 0.75) return "rgba(255, 82, 82, 0.55)";
    if (c >= 0.4) return "rgba(255, 193, 7, 0.35)";
    if (c >= 0.0) return "rgba(0, 240, 255, 0.16)";
    return "rgba(0, 230, 118, 0.45)";
  }

  function renderRiskDesk() {
    const panel = document.getElementById("tp-panel-risk");
    if (!panel) return;
    const m = computePortfolioMetrics();
    panel.innerHTML = `
      <div class="tp-chip-row">
        ${Object.entries(DEFAULT_PORTFOLIOS).map(([k, p]) => `<button class="tp-chip" data-tp-portpreset="${k}">Preset: ${esc(p.label)}</button>`).join("")}
        <button class="tp-btn" id="tp-opt-ew" title="Set equal weight across all holdings">⚖️ EQUAL-WEIGHT</button>
        <button class="tp-btn" id="tp-opt-rp" title="Weight inversely to volatility (Risk-Parity Lite)">🎯 INVERSE-VOL</button>
        <button class="tp-btn tp-btn-emerald" id="tp-export-risk">⬇ EXPORT RISK CSV</button>
      </div>
      <div class="tp-controls">
        <label style="font-size:11px;color:#8b949e">Capital: <input type="number" id="tp-capital" class="tp-input" style="width:125px" min="1000" step="10000" value="${STATE.totalCapital}" /></label>
        <label style="font-size:11px;color:#8b949e">Currency: <select id="tp-currency" class="tp-select"><option value="INR" ${STATE.currency === "INR" ? "selected" : ""}>INR (₹ vs ^NSEI)</option><option value="USD" ${STATE.currency === "USD" ? "selected" : ""}>USD ($ vs ^GSPC)</option></select></label>
        <label style="font-size:11px;color:#8b949e">Rf %: <input type="number" id="tp-rf" class="tp-input" style="width:72px" step="0.1" value="${STATE.riskFreeRate}" /></label>
        <select id="tp-add-sym" class="tp-select" style="min-width:190px">${STATE.data.assets.map((x) => `<option value="${esc(x.s)}">${esc(x.s)} — ${esc(x.n)}</option>`).join("")}</select>
        <button class="tp-btn" id="tp-add-holding">+ ADD HOLDING</button>
      </div>
      ${!m || m.error ? `<div class="tp-card tp-empty">${esc(m?.error || "Add at least one holding above to run portfolio risk analytics.")}</div>` : `
        <div class="tp-grid-4">
          <div class="tp-card"><div class="tp-kpi-label">EST. 1Y RETURN / VOL σ</div><div class="tp-kpi-val ${clsPct(m.annRet)}">${fmtPct(m.annRet, 1)}</div><div class="tp-kpi-sub">Vol σ: <strong style="color:#ffcc00">${fmtNum(m.annVol, 1)}%</strong> · Div Ratio: <strong style="color:#00e676">${fmtNum(m.divRatio, 2)}×</strong></div></div>
          <div class="tp-card"><div class="tp-kpi-label">SHARPE / SORTINO</div><div class="tp-kpi-val" style="color:${m.sharpe >= 1 ? "#00e676" : m.sharpe >= 0.4 ? "#ffcc00" : "#ff5252"}">${fmtNum(m.sharpe, 2)} / ${fmtNum(m.sortino, 2)}</div><div class="tp-kpi-sub">Rf = ${STATE.riskFreeRate}% · ${m.samples} obs</div></div>
          <div class="tp-card"><div class="tp-kpi-label">ALPHA (α) / IR vs ${esc(m.benchSym)}</div><div class="tp-kpi-val ${clsPct(m.alpha)}">${fmtPct(m.alpha, 1)} · ${fmtNum(m.infoRatio, 2)}</div><div class="tp-kpi-sub">Beta: <strong>${fmtNum(m.beta, 2)}β</strong> · R²: ${(m.r2 * 100).toFixed(0)}% · MaxDD: <span class="tp-neg">${fmtPct(m.mdd, 1)}</span></div></div>
          <div class="tp-card"><div class="tp-kpi-label">VaR 95% (1D / 1M)</div><div class="tp-kpi-val tp-neg">-${fmtNum(m.var95_1d, 2)}% / -${fmtNum(m.var95_1m, 1)}%</div><div class="tp-kpi-sub">1M Loss: <strong>${fmtMoney(STATE.totalCapital * (m.var95_1m / 100), STATE.currency)}</strong> · CVaR: -${fmtNum(m.cvar95_1d, 2)}%</div></div>
        </div>
        <div class="tp-card" style="margin-bottom:14px">
          <h4 class="tp-card-title">🏭 SECTOR CONCENTRATION RISK ${m.topSector[1] > 35 ? `<span style="color:#ff5252;margin-left:8px">⚠️ HIGH CONCENTRATION: ${esc(m.topSector[0])} (${m.topSector[1].toFixed(1)}%)</span>` : `<span style="color:#00e676;margin-left:8px">✓ WELL DIVERSIFIED</span>`}</h4>
          ${m.sectors.map(([sec, pct]) => `<div style="margin-bottom:7px"><div style="display:flex;justify-content:space-between;font-size:11px;font-family:var(--font-terminal)"><span>${esc(sec)}</span><strong style="color:${pct > 35 ? "#ff5252" : "#00f0ff"}">${pct.toFixed(1)}%</strong></div><div class="tp-bar-track" style="height:7px"><div style="height:100%;width:${Math.min(100, pct).toFixed(1)}%;background:${pct > 35 ? "linear-gradient(90deg,#ff9800,#ff3b30)" : "linear-gradient(90deg,#00b0ff,#00f0ff)"}"></div></div></div>`).join("")}
        </div>
        <div class="tp-card" style="margin-bottom:14px">
          <h4 class="tp-card-title">🚨 MACRO STRESS-TEST SCENARIOS</h4>
          <div class="tp-stress-grid">${m.stress.map((st) => `<div class="tp-stress-card" style="border-left-color:${st.color}"><div style="font-family:var(--font-cyber);font-size:10px;color:#fff;font-weight:700">${esc(st.name)}</div><div style="font-size:10px;color:#8b949e;margin-top:3px">${esc(st.desc)}</div><div style="font-family:var(--font-terminal);font-size:18px;font-weight:800;margin-top:6px;color:${st.pct >= 0 ? "#00e676" : "#ff5252"}">${fmtPct(st.pct, 2)} (${st.pct >= 0 ? "+" : "-"}${fmtMoney(Math.abs(STATE.totalCapital * (st.pct / 100)), STATE.currency)})</div></div>`).join("")}</div>
        </div>
        <div class="tp-grid-2">
          <div class="tp-card">
            <h4 class="tp-card-title">🔗 CORRELATION MATRIX (LOW/NEGATIVE = DIVERSIFIED)</h4>
            <div class="tp-corr-wrap"><table class="tp-corr-table"><thead><tr><th></th>${m.corrHoldings.map((h) => `<th>${esc(h.s.replace(".NS", "").replace(".BO", ""))}</th>`).join("")}</tr></thead><tbody>${m.corrHoldings.map((h, i) => `<tr><th style="text-align:left">${esc(h.s.replace(".NS", "").replace(".BO", ""))}</th>${m.corrMatrix[i].map((c) => `<td style="background:${corrColor(c)};color:#fff">${c.toFixed(2)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
          </div>
          <div class="tp-card">
            <h4 class="tp-card-title">💼 HOLDINGS, WEIGHT & RISK CONTRIBUTION %</h4>
            ${m.active.map((h, idx) => `<div class="tp-holding-row"><span style="min-width:105px;font-family:var(--font-cyber);font-size:11px;font-weight:700;cursor:pointer;color:#00f0ff" data-tp-open="${esc(h.s)}">${esc(h.s)}</span><input type="number" class="tp-input" data-tp-weight="${esc(h.s)}" min="1" max="100" value="${h.w}" style="width:62px" /><span style="font-size:11px;color:#8b949e;min-width:46px">${(h.nw * 100).toFixed(1)}%</span><span style="font-size:10px;color:${h.riskShare > h.nw * 125 ? "#ff5252" : "#00e676"};min-width:74px" title="Share of total portfolio volatility">Risk: ${h.riskShare.toFixed(1)}%</span><span style="font-size:11px;color:#cbd5e1;flex:1">${fmtMoney(STATE.totalCapital * h.nw, STATE.currency)}</span><button class="tp-btn tp-btn-danger" data-tp-del="${idx}" style="padding:4px 8px">✕</button></div>`).join("")}
          </div>
        </div>
      `}
      <div class="tp-disclaimer">Risk metrics (VaR, CVaR, Beta, Sharpe, Sortino, Correlations) are computed locally from cached 1-year daily log-returns for educational/analytical simulation only — not investment advice.</div>
    `;

    panel.querySelectorAll("[data-tp-portpreset]").forEach((b) =>
      b.addEventListener("click", () => {
        const p = DEFAULT_PORTFOLIOS[b.getAttribute("data-tp-portpreset")];
        if (!p) return;
        STATE.portfolio = p.holdings.map((h) => ({ ...h }));
        STATE.currency = p.currency; STATE.riskFreeRate = p.rf; STATE.totalCapital = p.capital;
        savePortfolio(); renderRiskDesk();
      })
    );
    document.getElementById("tp-opt-ew")?.addEventListener("click", () => {
      if (STATE.portfolio.length === 0) return;
      const eq = Math.round(100 / STATE.portfolio.length);
      STATE.portfolio = STATE.portfolio.map((h) => ({ ...h, w: Math.max(1, eq) }));
      savePortfolio(); renderRiskDesk();
    });
    document.getElementById("tp-opt-rp")?.addEventListener("click", () => {
      if (!m || m.error || !m.active.length) return;
      const invVols = m.active.map((h) => ({ s: h.s, iv: 1 / Math.max(5, h.indVol || h.asset.vol || 20) }));
      const sumIV = invVols.reduce((s, x) => s + x.iv, 0);
      STATE.portfolio = invVols.map((x) => ({ s: x.s, w: Math.max(1, Math.round((x.iv / sumIV) * 100)) }));
      savePortfolio(); renderRiskDesk();
    });
    document.getElementById("tp-capital")?.addEventListener("change", (e) => { STATE.totalCapital = Math.max(1000, Number(e.target.value) || 100000); renderRiskDesk(); });
    document.getElementById("tp-currency")?.addEventListener("change", (e) => { STATE.currency = e.target.value; STATE.riskFreeRate = STATE.currency === "INR" ? 6.5 : 4.2; renderRiskDesk(); });
    document.getElementById("tp-rf")?.addEventListener("change", (e) => { STATE.riskFreeRate = Number(e.target.value) || 0; renderRiskDesk(); });
    document.getElementById("tp-add-holding")?.addEventListener("click", () => {
      const sym = document.getElementById("tp-add-sym")?.value;
      if (sym && !STATE.portfolio.some((h) => h.s === sym)) { STATE.portfolio.push({ s: sym, w: 10 }); savePortfolio(); renderRiskDesk(); }
    });
    panel.querySelectorAll("[data-tp-weight]").forEach((inp) =>
      inp.addEventListener("change", (e) => {
        const found = STATE.portfolio.find((h) => h.s === inp.getAttribute("data-tp-weight"));
        if (found) found.w = Math.max(1, Number(e.target.value) || 1);
        savePortfolio(); renderRiskDesk();
      })
    );
    panel.querySelectorAll("[data-tp-del]").forEach((btn) =>
      btn.addEventListener("click", () => { STATE.portfolio.splice(Number(btn.getAttribute("data-tp-del")), 1); savePortfolio(); renderRiskDesk(); })
    );
    panel.querySelectorAll("[data-tp-open]").forEach((el) =>
      el.addEventListener("click", () => openInDossier(el.getAttribute("data-tp-open")))
    );
    document.getElementById("tp-export-risk")?.addEventListener("click", () => {
      if (!m || m.error) return;
      downloadCSV(`sentinel_risk_report_${new Date().toISOString().slice(0, 10)}.csv`, [
        ["Metric", "Value"], ["Currency", STATE.currency], ["Capital", STATE.totalCapital], ["Benchmark", m.benchSym],
        ["Annualized Return %", m.annRet.toFixed(2)], ["Volatility %", m.annVol.toFixed(2)], ["Sharpe", m.sharpe.toFixed(2)],
        ["Sortino", m.sortino.toFixed(2)], ["Beta", m.beta.toFixed(2)], ["R2", m.r2.toFixed(2)], ["MaxDD %", m.mdd.toFixed(2)],
        ["VaR95 1D %", m.var95_1d.toFixed(2)], ["VaR95 1M %", m.var95_1m.toFixed(2)], ["CVaR95 1D %", m.cvar95_1d.toFixed(2)],
        [], ["Holding", "Raw Weight", "Normalized %", "Value"],
        ...m.active.map((h) => [h.s, h.w, (h.nw * 100).toFixed(2), (STATE.totalCapital * h.nw).toFixed(0)]),
        [], ["Stress Scenario", "Impact %", "Impact Value"],
        ...m.stress.map((st) => [st.name, st.pct.toFixed(2), (STATE.totalCapital * (st.pct / 100)).toFixed(0)]),
      ]);
    });
  }

  document.addEventListener("DOMContentLoaded", initTerminal);
})();
