const el = (id) => document.getElementById(id);

function setStatus(msg) {
  el("status").textContent = msg;
}

function fmtUsd(n) {
  if (n === null || n === undefined) return "—";
  return "$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function fmtPct(n) {
  if (n === null || n === undefined) return "—";
  return Number(n).toFixed(2) + "%";
}

function renderResult(r) {
  el("symbol-tag").textContent = r.symbol;
  el("result").classList.remove("hidden");

  const badge = el("badge");
  badge.textContent = `${r.signal} (${r.confidence}%)`;
  badge.className = "badge " + r.signal;

  el("price-line").textContent = `${r.symbol}  ${fmtUsd(r.price)} · velas: ${TIMEFRAMES[r.interval].label}`;
  el("reasoning").textContent = r.reasoning;

  el("s-tech").textContent = r.technical_score.toFixed(1);
  el("s-mood").textContent = r.mood_adjustment.toFixed(1);
  el("s-total").textContent = `${r.total_score.toFixed(1)} (${r.score_bias})`;

  const m = r.mood;
  const tag = r.mood_refreshed ? " [recién actualizado]" : " [en caché]";
  el("mood-line").textContent =
    `Fear & Greed ${m.fng_value} (${m.fng_label}) · noticias BTC ${m.news_score.toFixed(2)} ` +
    `sobre ${m.news_n} titulares${tag}`;

  const levelsBlock = el("levels-block");
  if (r.levels) {
    levelsBlock.classList.remove("hidden");
    const lv = r.levels;
    el("lv-entry").textContent = fmtUsd(lv.entrada);
    el("lv-sl").textContent = `${fmtUsd(lv.stop_loss)} (-${fmtPct(lv.riesgo_pct)})`;
    el("lv-tp").textContent = `${fmtUsd(lv.take_profit)} (+${fmtPct(lv.recompensa_pct)})`;
    el("lv-rr").textContent = lv.rr_neto !== null ? `${lv.rr_ratio.toFixed(2)} (neto ${lv.rr_neto.toFixed(2)})` : "—";

    const sz = r.sizing;
    el("sizing-line").textContent = sz
      ? `Tamaño sugerido: ${sz.units.toFixed(6)} BTC (~${fmtUsd(sz.notional_usd)}) · ` +
        `riesgo máx ${fmtUsd(sz.max_loss_usd)}` +
        (sz.capped ? " · recortado al tope por posición" : "")
      : "";

    const gate = r.risk_gate;
    const gateStatus = el("gate-status");
    const checksList = el("gate-checks");
    checksList.innerHTML = "";
    if (gate) {
      gateStatus.textContent = gate.status;
      gateStatus.className = gate.status;
      gate.checks.forEach((c) => {
        const li = document.createElement("li");
        li.textContent = `${c.passed ? "✓" : "✗"} ${c.name}: ${c.detail}`;
        checksList.appendChild(li);
      });
    } else {
      gateStatus.textContent = "";
    }
  } else {
    levelsBlock.classList.add("hidden");
  }

  el("timestamp").textContent = new Date(r.timestamp).toLocaleString();
}

async function fetchSignal() {
  const interval = el("timeframe").value;
  if (!interval) {
    setStatus("Primero elegí la temporalidad.");
    return;
  }
  setStatus("Consultando Binance + Fear&Greed + noticias… puede tardar unos segundos.");
  el("refresh-btn").disabled = true;
  el("timeframe").disabled = true;

  try {
    const cfg = { ...getConfig(), INTERVAL: interval };
    const ohlc = await getOhlc(cfg);
    const price = ohlc.closes[ohlc.closes.length - 1];
    const ind = computeAll(ohlc.highs, ohlc.lows, ohlc.closes);
    const { mood, refreshed } = await getMood(cfg.MOOD_REFRESH_SECONDS);

    const result = decide(price, ind, mood, cfg);
    const levels = computeLevels(result.signal, price, ind.atr, cfg.ATR_SL_MULT, cfg.ATR_TP_MULT, cfg.FEE_PCT);

    let sizing = null;
    let riskGate = null;
    if (levels) {
      sizing = sizePosition(price, levels.stop_loss, cfg.CAPITAL_USD, cfg.RISK_PER_TRADE_PCT, cfg.MAX_POSITION_PCT);
      riskGate = evaluateRisk(sizing, levels, cfg);
    }

    const timestamp = new Date().toISOString();
    logSignal(result.signal, timestamp);

    renderResult({
      symbol: cfg.SYMBOL,
      interval,
      price,
      timestamp,
      mood,
      mood_refreshed: refreshed,
      ...result,
      levels,
      sizing,
      risk_gate: riskGate,
    });
    setStatus("");
  } catch (err) {
    setStatus(`No se pudo obtener la señal (${err.message}). Revisá tu conexión a internet.`);
  } finally {
    el("refresh-btn").disabled = false;
    el("timeframe").disabled = false;
  }
}

let autoTimer = null;
function toggleAutoRefresh(on) {
  if (autoTimer) clearInterval(autoTimer);
  autoTimer = null;
  const tf = TIMEFRAMES[el("timeframe").value];
  if (on && tf) autoTimer = setInterval(fetchSignal, tf.refreshMin * 60 * 1000);
}

// Sin temporalidad por defecto a propósito: la app la pregunta cada vez que se abre.
function fillTimeframes() {
  Object.entries(TIMEFRAMES).forEach(([value, tf]) => {
    el("timeframe").appendChild(new Option(tf.label, value));
  });
}

function onTimeframeChange() {
  const tf = TIMEFRAMES[el("timeframe").value];
  el("refresh-btn").disabled = false;
  el("auto-refresh").disabled = false;
  el("auto-refresh-label").textContent =
    `Auto-refrescar cada ${tf.refreshMin} min (con la app abierta)`;
  // El resultado en pantalla era de otra temporalidad: se oculta para no confundir.
  el("result").classList.add("hidden");
  setStatus("");
  toggleAutoRefresh(el("auto-refresh").checked);
}

function openSettings() {
  const cfg = getConfig();
  el("capital-usd").value = cfg.CAPITAL_USD;
  el("risk-pct").value = cfg.RISK_PER_TRADE_PCT * 100;
  el("settings").classList.remove("hidden");
}
function closeSettings() {
  el("settings").classList.add("hidden");
}

el("settings-btn").addEventListener("click", openSettings);
el("close-settings").addEventListener("click", closeSettings);
el("save-settings").addEventListener("click", () => {
  const capital = parseFloat(el("capital-usd").value);
  const riskPct = parseFloat(el("risk-pct").value);
  saveConfig({
    CAPITAL_USD: Number.isFinite(capital) && capital > 0 ? capital : DEFAULT_CONFIG.CAPITAL_USD,
    RISK_PER_TRADE_PCT: Number.isFinite(riskPct) && riskPct > 0 ? riskPct / 100 : DEFAULT_CONFIG.RISK_PER_TRADE_PCT,
  });
  closeSettings();
  setStatus("Ajustes guardados. Elegí la temporalidad y tocá \"Consultar señal\".");
});
fillTimeframes();
el("timeframe").addEventListener("change", onTimeframeChange);
el("refresh-btn").addEventListener("click", fetchSignal);
el("auto-refresh").addEventListener("change", (e) => toggleAutoRefresh(e.target.checked));
