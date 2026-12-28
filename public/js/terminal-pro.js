/* =====================================================================
   SENTINEL Institutional Quant Terminal (Clean-Room Open Suite)
   Pillars:
     1. Screener Matrix       (Screener.in-inspired multi-factor screener)
     2. Market Mood & Breadth (Tickertape-inspired MMI + visual heatmap)
     3. Asset Dossier         (StockAnalysis-inspired returns/technicals)
     4. Risk & Stress Desk    (Aladdin-inspired VaR, Beta, Corr & Shocks)
   Data: 100% client-side from cached public/data/terminal-snapshot.json
   Cost: $0 forever • Zero logins • Zero API keys • Works offline
   ===================================================================== */

(function () {
  const ROOT_ID = "sentinel-terminal-root";
  const STORAGE_KEY = "sentinel_tp_portfolio_v1";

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
    hmPeriod: "d1",
    hmMarket: "IN",
    selectedSym: "^NSEI",
    dossierChart: null,
    currency: "INR",
    totalCapital: 1000000,
    riskFreeRate: 6.5,
    portfolio: loadPortfolio(),
  };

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
      const a = 0.16 + (clamped / 8) * 0.62;
      return `rgba(0, 200, 100, ${a.toFixed(2)})`;
    } else {
      const a = 0.16 + (Math.abs(clamped) / 8) * 0.62;
      return `rgba(235, 50, 60, ${a.toFixed(2)})`;
    }
  }

  function downloadCSV(filename, rows) {
    const csv = rows
      .map((r) =>
        r
          .map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`)
          .join(",")
      )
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

  // ─── Boot & Render Shell ─────────────────────────────────

  async function initTerminal() {
    const root = document.getElementById(ROOT_ID);
    if (!root) return;

    root.innerHTML = `<div class="tp-shell"><div class="tp-empty">⚡ Initializing SENTINEL Quant Terminal (Screener • Mood • Dossier • Risk Desk)...</div></div>`;

    try {
      const res = await fetch(`${baseDir}data/terminal-snapshot.json?_=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      STATE.data = await res.json();
    } catch (err) {
      root.innerHTML = `<div class="tp-shell"><div class="tp-empty">⚠️ Terminal snapshot unavailable (${esc(err.message)}). Run <code>npm run market</code> to generate local analytics cache.</div></div>`;
      return;
    }

    if (!STATE.data.assets || STATE.data.assets.length === 0) {
      root.innerHTML = `<div class="tp-shell"><div class="tp-empty">No cached asset data found yet. Next automated GitHub Actions run will populate it.</div></div>`;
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

    root.innerHTML = `
      <div class="tp-shell">
        <div class="tp-topbar">
          <div class="tp-brand">
            <h3 class="tp-title">◈ SENTINEL QUANT TERMINAL v1.0</h3>
            <span class="tp-subtitle">Clean-Room Multi-Factor Suite · Screener · Market Mood · Asset Dossier · Risk & Stress Desk</span>
          </div>
          <div class="tp-tabs" role="tablist">
            <button class="tp-tab-btn ${STATE.activeTab === "screener" ? "active" : ""}" data-tp-tab="screener">⚡ SCREENER MATRIX</button>
            <button class="tp-tab-btn ${STATE.activeTab === "mood" ? "active" : ""}" data-tp-tab="mood">🌡️ MOOD & HEATMAP</button>
            <button class="tp-tab-btn ${STATE.activeTab === "dossier" ? "active" : ""}" data-tp-tab="dossier">🔬 ASSET DOSSIER</button>
            <button class="tp-tab-btn ${STATE.activeTab === "risk" ? "active" : ""}" data-tp-tab="risk">🛡️ RISK & STRESS DESK</button>
          </div>
        </div>
        <div class="tp-body">
          <div id="tp-panel-screener" class="tp-panel ${STATE.activeTab === "screener" ? "active" : ""}"></div>
          <div id="tp-panel-mood" class="tp-panel ${STATE.activeTab === "mood" ? "active" : ""}"></div>
          <div id="tp-panel-dossier" class="tp-panel ${STATE.activeTab === "dossier" ? "active" : ""}"></div>
          <div id="tp-panel-risk" class="tp-panel ${STATE.activeTab === "risk" ? "active" : ""}"></div>
        </div>
        <div class="tp-status-bar">
          <span>ASSETS INDEXED: <strong style="color:#00f0ff">${d.count}</strong> · ZERO LOGIN · ZERO PAID SUBSCRIPTIONS · 100% CLIENT-SIDE</span>
          <span>SNAPSHOT: ${esc(genStr)}</span>
        </div>
      </div>
    `;

    root.querySelectorAll("[data-tp-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        STATE.activeTab = btn.getAttribute("data-tp-tab");
        root.querySelectorAll("[data-tp-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        root.querySelectorAll(".tp-panel").forEach((p) => p.classList.remove("active"));
        const activePanel = document.getElementById(`tp-panel-${STATE.activeTab}`);
        if (activePanel) activePanel.classList.add("active");
        renderActiveTab();
      });
    });
  }

  function renderActiveTab() {
    if (STATE.activeTab === "screener") renderScreener();
    else if (STATE.activeTab === "mood") renderMood();
    else if (STATE.activeTab === "dossier") renderDossier();
    else if (STATE.activeTab === "risk") renderRiskDesk();
  }

  function openInDossier(sym) {
    STATE.selectedSym = sym;
    STATE.activeTab = "dossier";
    const root = document.getElementById(ROOT_ID);
    if (!root) return;
    root.querySelectorAll("[data-tp-tab]").forEach((b) =>
      b.classList.toggle("active", b.getAttribute("data-tp-tab") === "dossier")
    );
    root.querySelectorAll(".tp-panel").forEach((p) =>
      p.classList.toggle("active", p.id === "tp-panel-dossier")
    );
    renderDossier();
  }

  // ─── PILLAR 1: Screener Matrix (Screener.in-inspired) ───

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
        const va = a[STATE.sortKey];
        const vb = b[STATE.sortKey];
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
        <label style="font-size:11px;color:var(--text-secondary)">Min Score: <strong id="tp-minscore-lbl" style="color:#00f0ff">${STATE.minScore}</strong>
          <input type="range" id="tp-minscore" min="0" max="90" step="5" value="${STATE.minScore}" style="vertical-align:middle;width:90px" />
        </label>
        <label style="font-size:11px;color:var(--text-secondary)">Max RSI: <strong id="tp-maxrsi-lbl" style="color:#00f0ff">${STATE.maxRsi}</strong>
          <input type="range" id="tp-maxrsi" min="25" max="100" step="5" value="${STATE.maxRsi}" style="vertical-align:middle;width:90px" />
        </label>
        <button class="tp-btn tp-btn-emerald" id="tp-export-screener">⬇ EXPORT CSV (${rows.length})</button>
      </div>
      <div class="tp-table-wrap">
        <table class="tp-table">
          <thead>
            <tr>
              ${cols.map((c) => `<th data-tp-sort="${c.key}">${c.label}${STATE.sortKey === c.key ? (STATE.sortDir === "asc" ? " ▲" : " ▼") : ""}</th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${
              rows.length === 0
                ? `<tr><td colspan="${cols.length}" style="text-align:center;padding:28px;color:#8b949e">No assets match active filters. Reset Min Score or pick "All Assets".</td></tr>`
                : rows
                    .map(
                      (a) => `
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
              </tr>`
                    )
                    .join("")
            }
          </tbody>
        </table>
      </div>
      <div class="tp-disclaimer">Click any row to open its full Asset Dossier with candlestick chart, moving averages, and monthly returns. Quant Score (0–100) transparently combines Trend (SMA50/200), Momentum (RSI, MACD, 3M/1Y returns), and Drawdown resilience.</div>
    `;

    panel.querySelectorAll("[data-tp-preset]").forEach((btn) =>
      btn.addEventListener("click", () => {
        STATE.preset = btn.getAttribute("data-tp-preset");
        renderScreener();
      })
    );
    const searchEl = document.getElementById("tp-search-input");
    if (searchEl) {
      searchEl.addEventListener("input", (e) => {
        STATE.search = e.target.value;
        const caret = e.target.selectionStart;
        renderScreener();
        const nextEl = document.getElementById("tp-search-input");
        if (nextEl) {
          nextEl.focus();
          try { nextEl.setSelectionRange(caret, caret); } catch (_) {}
        }
      });
    }
    const msEl = document.getElementById("tp-minscore");
    if (msEl) {
      msEl.addEventListener("input", (e) => {
        STATE.minScore = Number(e.target.value);
        renderScreener();
      });
    }
    const mrEl = document.getElementById("tp-maxrsi");
    if (mrEl) {
      mrEl.addEventListener("input", (e) => {
        STATE.maxRsi = Number(e.target.value);
        renderScreener();
      });
    }
    panel.querySelectorAll("[data-tp-sort]").forEach((th) =>
      th.addEventListener("click", () => {
        const key = th.getAttribute("data-tp-sort");
        if (STATE.sortKey === key) STATE.sortDir = STATE.sortDir === "asc" ? "desc" : "asc";
        else {
          STATE.sortKey = key;
          STATE.sortDir = key === "s" ? "asc" : "desc";
        }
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
        const csvRows = [header, ...rows.map((a) => [a.s, a.n, a.mkt, a.t, a.cur, a.p, a.d1, a.w1, a.m1, a.m3, a.m6, a.y1, a.dh, a.rsi, a.s50, a.s200, a.vol, a.beta, a.mdd, a.vr, a.sc])];
        downloadCSV(`sentinel_screener_${STATE.preset}_${new Date().toISOString().slice(0, 10)}.csv`, csvRows);
      });
    }
  }

  // ─── PILLAR 2: Market Mood & Heatmap (Tickertape-inspired) ───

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
            <defs>
              <linearGradient id="tpMoodGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#ff3b30"/>
                <stop offset="35%" stop-color="#ff9800"/>
                <stop offset="65%" stop-color="#cddc39"/>
                <stop offset="100%" stop-color="#00e676"/>
              </linearGradient>
            </defs>
            <path d="M 25 130 A 105 105 0 0 1 235 130" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="18" stroke-linecap="round"/>
            <path d="M 25 130 A 105 105 0 0 1 235 130" fill="none" stroke="url(#tpMoodGrad)" stroke-width="14" stroke-linecap="round"/>
            <g transform="translate(130,130) rotate(${angle})">
              <line x1="0" y1="0" x2="0" y2="-86" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>
              <circle cx="0" cy="0" r="8" fill="#00f0ff"/>
            </g>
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
            <div style="display:flex;justify-content:space-between;font-size:12px">
              <span class="tp-pos">▲ Advancers: ${m.adv}</span>
              <span class="tp-neg">▼ Decliners: ${m.dec}</span>
            </div>
            <div class="tp-bar-track">
              <div class="tp-bar-fill-pos" style="width:${advPct.toFixed(1)}%"></div>
              <div class="tp-bar-fill-neg" style="width:${(100 - advPct).toFixed(1)}%"></div>
            </div>
          </div>
          <div style="margin-bottom:14px">
            <div style="display:flex;justify-content:space-between;font-size:12px">
              <span>Trading Above 50-DMA</span>
              <strong style="color:#00f0ff">${m.pctAbove50}%</strong>
            </div>
            <div class="tp-bar-track"><div class="tp-bar-fill-pri" style="width:${m.pctAbove50}%"></div></div>
          </div>
          <div style="margin-bottom:14px">
            <div style="display:flex;justify-content:space-between;font-size:12px">
              <span>Trading Above 200-DMA</span>
              <strong style="color:#00e676">${m.pctAbove200}%</strong>
            </div>
            <div class="tp-bar-track"><div class="tp-bar-fill-pos" style="width:${m.pctAbove200}%"></div></div>
          </div>
          <div class="tp-grid-4" style="margin-bottom:0">
            <div class="tp-card" style="padding:10px">
              <div class="tp-kpi-label">INDIA VIX</div>
              <div class="tp-kpi-val" style="font-size:18px;color:${(m.vix ?? 15) > 18 ? "#ff9800" : "#00e676"}">${fmtNum(m.vix, 2)}</div>
            </div>
            <div class="tp-card" style="padding:10px">
              <div class="tp-kpi-label">AVG RSI(14)</div>
              <div class="tp-kpi-val" style="font-size:18px;color:#00f0ff">${fmtNum(m.avgRsi, 1)}</div>
            </div>
            <div class="tp-card" style="padding:10px">
              <div class="tp-kpi-label">NEAR 52W HI</div>
              <div class="tp-kpi-val tp-pos" style="font-size:18px">${m.nearHigh}</div>
            </div>
            <div class="tp-card" style="padding:10px">
              <div class="tp-kpi-label">NEAR 52W LO</div>
              <div class="tp-kpi-val tp-neg" style="font-size:18px">${m.nearLow}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="tp-card">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px">
          <h4 class="tp-card-title" style="margin:0">🗺️ PERFORMANCE HEATMAP (${hmAssets.length} ASSETS — CLICK TILE FOR DOSSIER)</h4>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${["IN", "US", "MACRO"].map((k) => `<button class="tp-chip ${STATE.hmMarket === k ? "active" : ""}" data-tp-hmmkt="${k}">${k === "IN" ? "🇮🇳 India 50" : k === "US" ? "🇺🇸 US 30" : "🌐 ETFs/Indices"}</button>`).join("")}
            ${[["d1", "1D"], ["w1", "1W"], ["m1", "1M"], ["m3", "3M"], ["y1", "1Y"]].map(([k, l]) => `<button class="tp-chip ${STATE.hmPeriod === k ? "active" : ""}" data-tp-hmper="${k}">${l}</button>`).join("")}
          </div>
        </div>
        <div class="tp-heatmap">
          ${hmAssets
            .map((a) => {
              const v = a[STATE.hmPeriod];
              return `<div class="tp-hm-tile" style="background:${hmColor(v)}" data-tp-open="${esc(a.s)}" title="${esc(a.n)}: ${fmtPct(v)}">
                <div class="tp-hm-sym">${esc(a.s.replace(".NS", "").replace(".BO", ""))}</div>
                <div class="tp-hm-val">${fmtPct(v, 1)}</div>
              </div>`;
            })
            .join("")}
        </div>
      </div>
    `;

    panel.querySelectorAll("[data-tp-hmmkt]").forEach((b) =>
      b.addEventListener("click", () => {
        STATE.hmMarket = b.getAttribute("data-tp-hmmkt");
        renderMood();
      })
    );
    panel.querySelectorAll("[data-tp-hmper]").forEach((b) =>
      b.addEventListener("click", () => {
        STATE.hmPeriod = b.getAttribute("data-tp-hmper");
        renderMood();
      })
    );
    panel.querySelectorAll("[data-tp-open]").forEach((t) =>
      t.addEventListener("click", () => openInDossier(t.getAttribute("data-tp-open")))
    );
  }

  // ─── PILLAR 3: Asset Dossier (StockAnalysis-inspired) ────

  function renderDossier() {
    const panel = document.getElementById("tp-panel-dossier");
    if (!panel) return;
    const a = STATE.data.assets.find((x) => x.s === STATE.selectedSym) || STATE.data.assets[0];
    if (!a) return;

    const rangeSpan = a.h52 - a.l52;
    const rangePct = rangeSpan > 0 ? Math.max(0, Math.min(100, ((a.p - a.l52) / rangeSpan) * 100)) : 50;
    const curSym = a.cur === "INR" ? "₹" : "$";
    const maRows = [
      ["SMA 20", a.s20],
      ["SMA 50", a.s50],
      ["SMA 100", a.s100],
      ["SMA 200", a.s200],
    ];

    panel.innerHTML = `
      <div class="tp-controls">
        <select id="tp-dossier-select" class="tp-select" style="min-width:260px;flex:1">
          ${STATE.data.assets
            .map((x) => `<option value="${esc(x.s)}" ${x.s === a.s ? "selected" : ""}>${esc(x.s)} — ${esc(x.n)} (${esc(x.t)})</option>`)
            .join("")}
        </select>
        <button class="tp-btn" id="tp-open-deep-sim">🤖 OPEN FUNDAMENTAL AI ANALYZER →</button>
        <button class="tp-btn tp-btn-emerald" id="tp-add-to-port">+ ADD TO RISK PORTFOLIO</button>
      </div>

      <div class="tp-grid-4">
        <div class="tp-card">
          <div class="tp-kpi-label">${esc(a.s)} · ${esc(a.t)}</div>
          <div class="tp-kpi-val">${curSym}${fmtNum(a.p)}</div>
          <div class="tp-kpi-sub ${clsPct(a.d1)}">${fmtPct(a.d1)} today</div>
        </div>
        <div class="tp-card">
          <div class="tp-kpi-label">QUANT SCORE</div>
          <div class="tp-kpi-val"><span class="tp-score-pill ${scoreClass(a.sc)}" style="font-size:18px;padding:3px 10px">${a.sc} / 100</span></div>
          <div class="tp-kpi-sub">${a.sc >= 65 ? "BULLISH TREND" : a.sc >= 45 ? "NEUTRAL / MIXED" : "BEARISH / WEAK"}</div>
        </div>
        <div class="tp-card">
          <div class="tp-kpi-label">ANNUALIZED VOL / BETA</div>
          <div class="tp-kpi-val" style="color:#ffcc00">${fmtNum(a.vol, 1)}% · ${fmtNum(a.beta, 2)}β</div>
          <div class="tp-kpi-sub">Max Drawdown: <span class="tp-neg">${fmtPct(a.mdd, 1)}</span></div>
        </div>
        <div class="tp-card">
          <div class="tp-kpi-label">RSI(14) & MACD</div>
          <div class="tp-kpi-val" style="color:#00f0ff">${fmtNum(a.rsi, 1)}</div>
          <div class="tp-kpi-sub">MACD Hist: <span class="${clsPct(a.mhist)}">${fmtNum(a.mhist, 3)}</span></div>
        </div>
      </div>

      <div class="tp-card" style="margin-bottom:16px">
        <h4 class="tp-card-title">📈 1-YEAR PRICE ACTION — ${esc(a.n)}</h4>
        <div id="tp-dossier-chart" class="tp-chart-box"></div>
        <div style="margin-top:14px">
          <div style="display:flex;justify-content:space-between;font-size:11px;color:#8b949e;font-family:var(--font-terminal)">
            <span>52W LOW: ${curSym}${fmtNum(a.l52)}</span>
            <span>CURRENT POSITION: ${rangePct.toFixed(0)}%</span>
            <span>52W HIGH: ${curSym}${fmtNum(a.h52)}</span>
          </div>
          <div class="tp-range-bar"><div class="tp-range-pin" style="left:${rangePct.toFixed(1)}%"></div></div>
        </div>
      </div>

      <div class="tp-grid-2">
        <div class="tp-card">
          <h4 class="tp-card-title">🪜 RETURN LADDER</h4>
          <div class="tp-grid-4" style="grid-template-columns:repeat(3,1fr);margin-bottom:0">
            ${[["1D", a.d1], ["1W", a.w1], ["1M", a.m1], ["3M", a.m3], ["6M", a.m6], ["1Y", a.y1]]
              .map(([lbl, v]) => `<div class="tp-card" style="padding:10px;text-align:center"><div class="tp-kpi-label">${lbl}</div><div class="tp-kpi-val ${clsPct(v)}" style="font-size:16px">${fmtPct(v)}</div></div>`)
              .join("")}
          </div>
        </div>
        <div class="tp-card">
          <h4 class="tp-card-title">🧭 MOVING AVERAGE STACK</h4>
          ${maRows
            .map(([lbl, val]) => {
              const diff = val ? ((a.p - val) / val) * 100 : null;
              const above = val !== null && a.p >= val;
              return `<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid rgba(255,255,255,0.05);font-family:var(--font-terminal);font-size:12px">
                <span style="color:#8b949e">${lbl}</span>
                <span>${val !== null ? curSym + fmtNum(val) : "—"}</span>
                <span class="${above ? "tp-pos" : "tp-neg"}">${diff !== null ? `${above ? "ABOVE" : "BELOW"} (${fmtPct(diff, 1)})` : "—"}</span>
              </div>`;
            })
            .join("")}
        </div>
      </div>

      <div class="tp-card">
        <h4 class="tp-card-title">📅 MONTHLY RETURNS HEATMAP (LAST 12 MONTHS)</h4>
        <div class="tp-monthly-grid">
          ${(a.mo || [])
            .map((x) => `<div class="tp-mo-cell" style="background:${hmColor(x.r)}"><div style="color:#cbd5e1;font-size:9px">${esc(x.m)}</div><div style="font-weight:800;color:#fff;margin-top:2px">${fmtPct(x.r, 1)}</div></div>`)
            .join("") || `<div class="tp-neu">Insufficient monthly history</div>`}
        </div>
      </div>
    `;

    const sel = document.getElementById("tp-dossier-select");
    if (sel) {
      sel.addEventListener("change", (e) => {
        STATE.selectedSym = e.target.value;
        renderDossier();
      });
    }
    const deepBtn = document.getElementById("tp-open-deep-sim");
    if (deepBtn) {
      deepBtn.addEventListener("click", () => {
        if (typeof window.filterCategory === "function") window.filterCategory("ai-analyzer");
        const simInput = document.getElementById("sim-search-input");
        const simBtn = document.getElementById("sim-analyze-btn");
        if (simInput && simBtn) {
          simInput.value = a.s;
          simBtn.click();
        }
      });
    }
    const addBtn = document.getElementById("tp-add-to-port");
    if (addBtn) {
      addBtn.addEventListener("click", () => {
        if (!STATE.portfolio.some((h) => h.s === a.s)) {
          STATE.portfolio.push({ s: a.s, w: 10 });
          savePortfolio();
        }
        STATE.activeTab = "risk";
        const root = document.getElementById(ROOT_ID);
        root.querySelectorAll("[data-tp-tab]").forEach((b) =>
          b.classList.toggle("active", b.getAttribute("data-tp-tab") === "risk")
        );
        root.querySelectorAll(".tp-panel").forEach((p) =>
          p.classList.toggle("active", p.id === "tp-panel-risk")
        );
        renderRiskDesk();
      });
    }

    drawDossierChart(a);
  }

  function drawDossierChart(a) {
    const box = document.getElementById("tp-dossier-chart");
    if (!box) return;
    if (STATE.dossierChart) {
      try { STATE.dossierChart.remove(); } catch (_) {}
      STATE.dossierChart = null;
    }
    box.innerHTML = "";

    const pts = (a.dt || []).map((t, i) => ({ time: t, value: a.cl[i] })).filter((p) => p.value > 0);
    if (pts.length < 2) {
      box.innerHTML = `<div class="tp-empty">No chart points available.</div>`;
      return;
    }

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
        const series = chart.addSeries
          ? chart.addSeries(window.LightweightCharts.AreaSeries, {
              lineColor: isUp ? "#00e676" : "#ff5252",
              topColor: isUp ? "rgba(0,230,118,0.28)" : "rgba(255,82,82,0.28)",
              bottomColor: "rgba(0,0,0,0.0)",
              lineWidth: 2,
            })
          : chart.addAreaSeries({
              lineColor: isUp ? "#00e676" : "#ff5252",
              topColor: isUp ? "rgba(0,230,118,0.28)" : "rgba(255,82,82,0.28)",
              bottomColor: "rgba(0,0,0,0.0)",
              lineWidth: 2,
            });
        series.setData(pts);
        chart.timeScale().fitContent();
        STATE.dossierChart = chart;
        return;
      } catch (_) {}
    }

    // Crisp zero-dependency SVG fallback
    const vals = pts.map((p) => p.value);
    const min = Math.min(...vals), max = Math.max(...vals);
    const span = max - min || 1;
    const w = 720, h = 240, pad = 20;
    const dPath = pts
      .map((p, i) => {
        const x = pad + (i / (pts.length - 1)) * (w - pad * 2);
        const y = pad + (1 - (p.value - min) / span) * (h - pad * 2);
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
    const stroke = vals[vals.length - 1] >= vals[0] ? "#00e676" : "#ff5252";
    box.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:100%"><path d="${dPath}" fill="none" stroke="${stroke}" stroke-width="2.2"/></svg>`;
  }

  // ─── PILLAR 4: Aladdin-Inspired Risk & Stress Desk ───────

  function computePortfolioMetrics() {
    const assetMap = Object.fromEntries(STATE.data.assets.map((a) => [a.s, a]));
    const active = STATE.portfolio
      .map((h) => ({ ...h, asset: assetMap[h.s] }))
      .filter((h) => h.asset && h.w > 0);
    if (active.length === 0) return null;

    const totalW = active.reduce((s, h) => s + Number(h.w), 0);
    active.forEach((h) => { h.nw = h.w / totalW; });

    // Build date maps
    const maps = active.map((h) => {
      const m = {};
      (h.asset.dt || []).forEach((dt, i) => { m[dt] = h.asset.cl[i]; });
      return m;
    });
    const commonDates = Object.keys(maps[0])
      .filter((dt) => maps.every((m) => m[dt] !== undefined && m[dt] > 0))
      .sort();

    // Benchmark alignment (^NSEI for INR, ^GSPC for USD)
    const benchSym = STATE.currency === "INR" ? "^NSEI" : "^GSPC";
    const bench = assetMap[benchSym] || STATE.data.assets.find((a) => a.t === "INDEX");
    const bMap = {};
    if (bench) bench.dt.forEach((dt, i) => { bMap[dt] = bench.cl[i]; });

    // Fallback to union-date simple return estimation if holdings mix India/US holidays
    const datesToUse = commonDates.length >= 25
      ? commonDates
      : Object.keys(maps[0]).sort().filter((dt) => maps.filter((m) => m[dt] !== undefined).length >= 1);

    const pRets = [];
    const bRets = [];
    const holdingRets = active.map(() => []);

    for (let i = 1; i < datesToUse.length; i++) {
      const d0 = datesToUse[i - 1], d1 = datesToUse[i];
      let pRet = 0, usedW = 0;
      const stepRets = [];
      for (let j = 0; j < active.length; j++) {
        const p0 = maps[j][d0], p1 = maps[j][d1];
        if (p0 > 0 && p1 > 0) {
          const r = Math.log(p1 / p0);
          pRet += r * active[j].nw;
          usedW += active[j].nw;
          stepRets.push(r);
        } else {
          stepRets.push(0);
        }
      }
      if (usedW > 0.5) {
        pRets.push(pRet / usedW);
        stepRets.forEach((r, j) => holdingRets[j].push(r));
        if (bMap[d0] > 0 && bMap[d1] > 0) bRets.push(Math.log(bMap[d1] / bMap[d0]));
        else bRets.push(0);
      }
    }

    if (pRets.length < 15) return { active, totalW, error: "Not enough overlapping trading days across selected holdings." };

    const meanDaily = pRets.reduce((s, v) => s + v, 0) / pRets.length;
    const varDaily = pRets.reduce((s, v) => s + (v - meanDaily) ** 2, 0) / (pRets.length - 1);
    const stdDaily = Math.sqrt(varDaily);
    const annRet = meanDaily * 252 * 100;
    const annVol = stdDaily * Math.sqrt(252) * 100;
    const rf = STATE.riskFreeRate;
    const sharpe = annVol > 0 ? (annRet - rf) / annVol : 0;

    // Sortino
    const negRets = pRets.filter((r) => r < 0);
    const downStd = negRets.length ? Math.sqrt(negRets.reduce((s, v) => s + v ** 2, 0) / negRets.length) * Math.sqrt(252) * 100 : annVol;
    const sortino = downStd > 0 ? (annRet - rf) / downStd : 0;

    // Historical VaR 95% / 99% & CVaR 95%
    const sorted = [...pRets].sort((a, b) => a - b);
    const idx95 = Math.max(0, Math.floor(sorted.length * 0.05));
    const idx99 = Math.max(0, Math.floor(sorted.length * 0.01));
    const var95_1d = Math.abs(Math.min(0, sorted[idx95])) * 100;
    const var99_1d = Math.abs(Math.min(0, sorted[idx99])) * 100;
    const cvar95_1d = Math.abs(sorted.slice(0, idx95 + 1).reduce((s, v) => s + v, 0) / (idx95 + 1)) * 100;
    const var95_1m = var95_1d * Math.sqrt(21);

    // Equity curve Max Drawdown
    let eq = 1, peak = 1, mdd = 0;
    pRets.forEach((r) => {
      eq *= Math.exp(r);
      if (eq > peak) peak = eq;
      const dd = ((eq - peak) / peak) * 100;
      if (dd < mdd) mdd = dd;
    });

    // Beta & R² vs benchmark
    const bm = bRets.reduce((s, v) => s + v, 0) / bRets.length;
    let cov = 0, bv = 0, pv = 0;
    for (let i = 0; i < pRets.length; i++) {
      cov += (pRets[i] - meanDaily) * (bRets[i] - bm);
      bv += (bRets[i] - bm) ** 2;
      pv += (pRets[i] - meanDaily) ** 2;
    }
    const beta = bv > 0 ? cov / bv : 1;
    const r2 = bv > 0 && pv > 0 ? (cov ** 2) / (bv * pv) : 0;

    // Pairwise correlation matrix (max 8 holdings shown for crisp display)
    const corrHoldings = active.slice(0, 8);
    const corrMatrix = corrHoldings.map((_, i) =>
      corrHoldings.map((__, j) => {
        if (i === j) return 1;
        const ri = holdingRets[i], rj = holdingRets[j];
        const mi = ri.reduce((s, v) => s + v, 0) / ri.length;
        const mj = rj.reduce((s, v) => s + v, 0) / rj.length;
        let c = 0, vi = 0, vj = 0;
        for (let k = 0; k < ri.length; k++) {
          c += (ri[k] - mi) * (rj[k] - mj);
          vi += (ri[k] - mi) ** 2;
          vj += (rj[k] - mj) ** 2;
        }
        return vi > 0 && vj > 0 ? c / Math.sqrt(vi * vj) : 0;
      })
    );

    // 6 Macro Stress-Test Scenarios
    const isGold = (s) => /GOLD|GLD|GC=F|SILVER|SLV/i.test(s);
    const isTech = (s) => /TCS|INFY|HCL|WIPRO|TECHM|NVDA|MSFT|AAPL|GOOGL|META|AMZN|AMD|ADBE|CRM|QQQ|MON100|MAFANG/i.test(s);
    const isCrypto = (s) => /BTC/i.test(s);
    const stress = [
      {
        name: "Global Equity Crash (-15%)",
        desc: "Broad beta-scaled equity drawdown",
        pct: -15 * beta,
        color: "#ff3b30",
      },
      {
        name: "Market Correction (-10%)",
        desc: "Routine tactical risk-off pullback",
        pct: -10 * beta,
        color: "#ff7043",
      },
      {
        name: "Rate Hike Shock (+100 bps)",
        desc: "Duration/tech squeeze (-12% tech, -6% equity, +2% gold)",
        pct: active.reduce((s, h) => s + h.nw * (isTech(h.s) ? -12 : isGold(h.s) ? 2 : isCrypto(h.s) ? -15 : -6), 0),
        color: "#ffcc00",
      },
      {
        name: "VIX 30 Volatility Spike",
        desc: "2× annualized daily shock event",
        pct: -var99_1d * 2.1,
        color: "#ff9800",
      },
      {
        name: "Safe-Haven Flight",
        desc: "Equities -8%, Gold/Silver +6%, Crypto -12%",
        pct: active.reduce((s, h) => s + h.nw * (isGold(h.s) ? 6 : isCrypto(h.s) ? -12 : -8), 0),
        color: "#9d4edd",
      },
      {
        name: "Risk-On Bull Surge (+12%)",
        desc: "Broad liquidity & earnings expansion rally",
        pct: 12 * Math.max(0.5, beta),
        color: "#00e676",
      },
    ];

    return {
      active, totalW, benchSym, samples: pRets.length,
      annRet, annVol, sharpe, sortino, beta, r2, mdd,
      var95_1d, var99_1d, cvar95_1d, var95_1m,
      corrHoldings, corrMatrix, stress,
    };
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
        ${Object.entries(DEFAULT_PORTFOLIOS)
          .map(([k, p]) => `<button class="tp-chip" data-tp-portpreset="${k}">Preset: ${esc(p.label)}</button>`)
          .join("")}
        <button class="tp-btn tp-btn-emerald" id="tp-export-risk">⬇ EXPORT RISK REPORT (CSV)</button>
      </div>

      <div class="tp-controls">
        <label style="font-size:11px;color:#8b949e">Capital:
          <input type="number" id="tp-capital" class="tp-input" style="width:125px" min="1000" step="10000" value="${STATE.totalCapital}" />
        </label>
        <label style="font-size:11px;color:#8b949e">Currency:
          <select id="tp-currency" class="tp-select">
            <option value="INR" ${STATE.currency === "INR" ? "selected" : ""}>INR (₹ vs ^NSEI)</option>
            <option value="USD" ${STATE.currency === "USD" ? "selected" : ""}>USD ($ vs ^GSPC)</option>
          </select>
        </label>
        <label style="font-size:11px;color:#8b949e">Risk-Free %:
          <input type="number" id="tp-rf" class="tp-input" style="width:72px" step="0.1" value="${STATE.riskFreeRate}" />
        </label>
        <select id="tp-add-sym" class="tp-select" style="min-width:190px">
          ${STATE.data.assets.map((x) => `<option value="${esc(x.s)}">${esc(x.s)} — ${esc(x.n)}</option>`).join("")}
        </select>
        <button class="tp-btn" id="tp-add-holding">+ ADD HOLDING</button>
      </div>

      ${
        !m || m.error
          ? `<div class="tp-card tp-empty">${esc(m?.error || "Add at least one holding above to run portfolio risk analytics.")}</div>`
          : `
        <div class="tp-grid-4">
          <div class="tp-card">
            <div class="tp-kpi-label">EST. 1Y RETURN / VOL σ</div>
            <div class="tp-kpi-val ${clsPct(m.annRet)}">${fmtPct(m.annRet, 1)}</div>
            <div class="tp-kpi-sub">Volatility σ: <strong style="color:#ffcc00">${fmtNum(m.annVol, 1)}%</strong></div>
          </div>
          <div class="tp-card">
            <div class="tp-kpi-label">SHARPE / SORTINO</div>
            <div class="tp-kpi-val" style="color:${m.sharpe >= 1 ? "#00e676" : m.sharpe >= 0.4 ? "#ffcc00" : "#ff5252"}">${fmtNum(m.sharpe, 2)} / ${fmtNum(m.sortino, 2)}</div>
            <div class="tp-kpi-sub">Rf = ${STATE.riskFreeRate}% · ${m.samples} obs</div>
          </div>
          <div class="tp-card">
            <div class="tp-kpi-label">BETA vs ${esc(m.benchSym)}</div>
            <div class="tp-kpi-val" style="color:#00f0ff">${fmtNum(m.beta, 2)}β</div>
            <div class="tp-kpi-sub">R² = ${(m.r2 * 100).toFixed(0)}% · Max DD: <span class="tp-neg">${fmtPct(m.mdd, 1)}</span></div>
          </div>
          <div class="tp-card">
            <div class="tp-kpi-label">VaR 95% (1D / 1M)</div>
            <div class="tp-kpi-val tp-neg">-${fmtNum(m.var95_1d, 2)}% / -${fmtNum(m.var95_1m, 1)}%</div>
            <div class="tp-kpi-sub">1M Loss: <strong>${fmtMoney(STATE.totalCapital * (m.var95_1m / 100), STATE.currency)}</strong> · CVaR 1D: -${fmtNum(m.cvar95_1d, 2)}%</div>
          </div>
        </div>

        <div class="tp-card" style="margin-bottom:16px">
          <h4 class="tp-card-title">🚨 MACRO STRESS-TEST SCENARIOS (INSTITUTIONAL SHOCK SIMULATOR)</h4>
          <div class="tp-stress-grid">
            ${m.stress
              .map(
                (st) => `
              <div class="tp-stress-card" style="border-left-color:${st.color}">
                <div style="font-family:var(--font-cyber);font-size:10px;color:#fff;font-weight:700">${esc(st.name)}</div>
                <div style="font-size:10px;color:#8b949e;margin-top:3px">${esc(st.desc)}</div>
                <div style="font-family:var(--font-terminal);font-size:18px;font-weight:800;margin-top:6px;color:${st.pct >= 0 ? "#00e676" : "#ff5252"}">
                  ${fmtPct(st.pct, 2)} (${st.pct >= 0 ? "+" : "-"}${fmtMoney(Math.abs(STATE.totalCapital * (st.pct / 100)), STATE.currency)})
                </div>
              </div>`
              )
              .join("")}
          </div>
        </div>

        <div class="tp-grid-2">
          <div class="tp-card">
            <h4 class="tp-card-title">🔗 CORRELATION MATRIX (LOW/NEGATIVE = DIVERSIFIED)</h4>
            <div class="tp-corr-wrap">
              <table class="tp-corr-table">
                <thead>
                  <tr>
                    <th></th>
                    ${m.corrHoldings.map((h) => `<th>${esc(h.s.replace(".NS", "").replace(".BO", ""))}</th>`).join("")}
                  </tr>
                </thead>
                <tbody>
                  ${m.corrHoldings
                    .map(
                      (h, i) => `
                    <tr>
                      <th style="text-align:left">${esc(h.s.replace(".NS", "").replace(".BO", ""))}</th>
                      ${m.corrMatrix[i].map((c) => `<td style="background:${corrColor(c)};color:#fff">${c.toFixed(2)}</td>`).join("")}
                    </tr>`
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>

          <div class="tp-card">
            <h4 class="tp-card-title">💼 EDITABLE PORTFOLIO WEIGHTS (AUTO-SAVED LOCALLY)</h4>
            ${m.active
              .map(
                (h, idx) => `
              <div class="tp-holding-row">
                <span style="min-width:110px;font-family:var(--font-cyber);font-size:11px;font-weight:700;cursor:pointer;color:#00f0ff" data-tp-open="${esc(h.s)}">${esc(h.s)}</span>
                <input type="number" class="tp-input" data-tp-weight="${esc(h.s)}" min="1" max="100" value="${h.w}" style="width:68px" />
                <span style="font-size:11px;color:#8b949e;min-width:52px">${(h.nw * 100).toFixed(1)}%</span>
                <span style="font-size:11px;color:#cbd5e1;flex:1">${fmtMoney(STATE.totalCapital * h.nw, STATE.currency)}</span>
                <button class="tp-btn tp-btn-danger" data-tp-del="${idx}" style="padding:4px 8px">✕</button>
              </div>`
              )
              .join("")}
          </div>
        </div>
      `
      }
      <div class="tp-disclaimer">Risk metrics (VaR, CVaR, Beta, Sharpe, Sortino, Correlations) are computed locally from cached 1-year daily log-returns for educational/analytical simulation only — not investment advice.</div>
    `;

    panel.querySelectorAll("[data-tp-portpreset]").forEach((b) =>
      b.addEventListener("click", () => {
        const p = DEFAULT_PORTFOLIOS[b.getAttribute("data-tp-portpreset")];
        if (!p) return;
        STATE.portfolio = p.holdings.map((h) => ({ ...h }));
        STATE.currency = p.currency;
        STATE.riskFreeRate = p.rf;
        STATE.totalCapital = p.capital;
        savePortfolio();
        renderRiskDesk();
      })
    );
    const capEl = document.getElementById("tp-capital");
    if (capEl) capEl.addEventListener("change", (e) => { STATE.totalCapital = Math.max(1000, Number(e.target.value) || 100000); renderRiskDesk(); });
    const curEl = document.getElementById("tp-currency");
    if (curEl) curEl.addEventListener("change", (e) => {
      STATE.currency = e.target.value;
      STATE.riskFreeRate = STATE.currency === "INR" ? 6.5 : 4.2;
      renderRiskDesk();
    });
    const rfEl = document.getElementById("tp-rf");
    if (rfEl) rfEl.addEventListener("change", (e) => { STATE.riskFreeRate = Number(e.target.value) || 0; renderRiskDesk(); });
    const addBtn = document.getElementById("tp-add-holding");
    if (addBtn) {
      addBtn.addEventListener("click", () => {
        const sym = document.getElementById("tp-add-sym")?.value;
        if (sym && !STATE.portfolio.some((h) => h.s === sym)) {
          STATE.portfolio.push({ s: sym, w: 10 });
          savePortfolio();
          renderRiskDesk();
        }
      });
    }
    panel.querySelectorAll("[data-tp-weight]").forEach((inp) =>
      inp.addEventListener("change", (e) => {
        const sym = inp.getAttribute("data-tp-weight");
        const found = STATE.portfolio.find((h) => h.s === sym);
        if (found) found.w = Math.max(1, Number(e.target.value) || 1);
        savePortfolio();
        renderRiskDesk();
      })
    );
    panel.querySelectorAll("[data-tp-del]").forEach((btn) =>
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-tp-del"));
        STATE.portfolio.splice(idx, 1);
        savePortfolio();
        renderRiskDesk();
      })
    );
    panel.querySelectorAll("[data-tp-open]").forEach((el) =>
      el.addEventListener("click", () => openInDossier(el.getAttribute("data-tp-open")))
    );
    const expBtn = document.getElementById("tp-export-risk");
    if (expBtn && m && !m.error) {
      expBtn.addEventListener("click", () => {
        const rows = [
          ["Metric", "Value"],
          ["Currency", STATE.currency],
          ["Capital", STATE.totalCapital],
          ["Benchmark", m.benchSym],
          ["Annualized Return %", m.annRet.toFixed(2)],
          ["Annualized Volatility %", m.annVol.toFixed(2)],
          ["Sharpe Ratio", m.sharpe.toFixed(2)],
          ["Sortino Ratio", m.sortino.toFixed(2)],
          ["Beta", m.beta.toFixed(2)],
          ["R-Squared", m.r2.toFixed(2)],
          ["Max Drawdown %", m.mdd.toFixed(2)],
          ["VaR 95% 1-Day %", m.var95_1d.toFixed(2)],
          ["VaR 95% 1-Month %", m.var95_1m.toFixed(2)],
          ["CVaR 95% 1-Day %", m.cvar95_1d.toFixed(2)],
          [],
          ["Holding", "Raw Weight", "Normalized Weight %", "Allocated Value"],
          ...m.active.map((h) => [h.s, h.w, (h.nw * 100).toFixed(2), (STATE.totalCapital * h.nw).toFixed(0)]),
          [],
          ["Stress Scenario", "Impact %", "Impact Value"],
          ...m.stress.map((st) => [st.name, st.pct.toFixed(2), (STATE.totalCapital * (st.pct / 100)).toFixed(0)]),
        ];
        downloadCSV(`sentinel_risk_report_${new Date().toISOString().slice(0, 10)}.csv`, rows);
      });
    }
  }

  document.addEventListener("DOMContentLoaded", initTerminal);
})();
