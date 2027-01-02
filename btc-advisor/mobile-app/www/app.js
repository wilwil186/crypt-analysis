const el = (id) => document.getElementById(id);

function setStatus(msg) {
  el("status").textContent = msg;
}

function fmtUsd(n) {
  if (n === null || n === undefined) return "—";
  return "$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

// Precio con los decimales del par: XRP necesita 4.
function fmtPrice(n, symbol) {
  const d = SYMBOLS[symbol].priceDecimals;
  return "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}

function fmtPct(n) {
  if (n === null || n === undefined) return "—";
  return Number(n).toFixed(2) + "%";
}

// Último análisis y su simulación: los usan Time Machine y las preguntas a la IA.
let last = null;
let lastTm = null;
let mode = "buy";

const SIGNAL_ES = { BUY: "comprar", SELL: "vender", HOLD: "esperar" };

let busy = false;
function setBusy(on) {
  busy = on;
  ["refresh-btn", "symbol", "timeframe", "ask-btn"].forEach((id) => (el(id).disabled = on));
}

const showWait = (s) => setStatus(`La IA gratuita atiende unas 2 consultas por minuto. Reintento en ${s} s…`);

function renderResult(r) {
  el("symbol-tag").textContent = SYMBOLS[r.symbol].label;
  el("result").classList.remove("hidden");

  el("signal-line").textContent = `${SIGNAL_ES[r.signal]} (${r.confidence}%)`;
  el("price-line").textContent = `${SYMBOLS[r.symbol].label}  ${fmtPrice(r.price, r.symbol)} · velas: ${TIMEFRAMES[r.interval].label}`;
  el("reasoning").textContent = r.reasoning;
  el("source-line").textContent = r.llm_error
    ? `Veredicto del score, sin IA: ${r.llm_error}.`
    : "Veredicto de Qwen (modelo abierto)" +
      (r.signal !== r.score_bias ? `. Ojo: el score sugería ${SIGNAL_ES[r.score_bias]}.` : ".");

  el("s-tech").textContent = r.technical_score.toFixed(1);
  el("s-mood").textContent = r.mood_adjustment.toFixed(1);
  el("s-total").textContent = `${r.total_score.toFixed(1)} (${SIGNAL_ES[r.score_bias]})`;

  const m = r.mood;
  const tag = r.mood_refreshed ? " [recién actualizado]" : " [en caché]";
  el("mood-line").textContent =
    `Fear & Greed ${m.fng_value} (${m.fng_label}) · ` +
    // En un navegador los feeds RSS fallan por CORS; en la app Android no.
    (m.news_n ? `noticias BTC ${m.news_score.toFixed(2)} sobre ${m.news_n} titulares` : "noticias no disponibles") +
    tag;

  const sz = r.sizing;
  el("sizing-line").textContent = sz
    ? `Tamaño sugerido: ${fmtUsd(sz.notional_usd)} · pérdida en el stop ${fmtUsd(sz.max_loss_usd)}, sin comisiones` +
      (sz.capped ? " · recortado al tope por posición" : "")
    : "";
  const gate = r.risk_gate;
  el("gate-status").textContent = gate.status;
  el("gate-status").className = gate.status;
  el("gate-checks").innerHTML = "";
  gate.checks.forEach((c) => {
    const li = document.createElement("li");
    li.textContent = `${c.passed ? "✓" : "✗"} ${c.name}: ${c.detail}`;
    el("gate-checks").appendChild(li);
  });

  renderOverview(r);
  renderAdvice();
  renderEntries(r);
  renderOco();

  el("timestamp").textContent = new Date(r.timestamp).toLocaleString();
}

function renderOverview(r) {
  const box = el("overview");
  box.innerHTML = "";
  if (!r.overview) {
    el("trend-line").textContent = "No se pudieron cargar las otras temporalidades.";
    return;
  }
  r.overview.rows.forEach((row) => {
    const stat = document.createElement("div");
    stat.className = "stat";
    const name = document.createElement("span");
    name.textContent = TIMEFRAMES[row.interval].label;
    const value = document.createElement("strong");
    value.textContent = `${SIGNAL_ES[row.bias]} (${row.score.toFixed(0)})`;
    stat.append(name, value);
    box.appendChild(stat);
  });
  const o = r.overview;
  el("trend-line").textContent =
    `Tendencia diaria ${o.trend}: promedio de 50 días ${fmtPrice(o.sma50, r.symbol)}` +
    (o.sma200 !== null ? `, de 200 días ${fmtPrice(o.sma200, r.symbol)}.` : ".");
}

// La etiqueta grande es la decisión final, no la señal de la IA: mostrar las dos confundía.
function setBadge(text, kind) {
  el("badge").textContent = text;
  el("badge").className = "badge " + kind;
}

function entryCard(kind, title, price, lines) {
  const card = document.createElement("div");
  card.className = "entry " + kind;
  const head = document.createElement("span");
  head.textContent = title;
  const value = document.createElement("strong");
  value.textContent = price;
  card.append(head, value);
  lines.forEach((line) => {
    const small = document.createElement("small");
    small.textContent = line;
    card.appendChild(small);
  });
  return card;
}

function renderEntries(r) {
  const box = el("entry-plan");
  box.replaceChildren();
  const p = r.entry_plan;
  if (!p) {
    el("entry-status").textContent = "No se pudo cargar el historial diario para calcular los puntos de compra.";
    el("entry-note").textContent = "";
    return;
  }
  const cfg = getConfig();
  const sym = SYMBOLS[r.symbol];
  const f = (n) => fmtPrice(n, r.symbol);
  const closeTime = new Date(new Date().setUTCHours(24, 0, 0, 0)).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  const example = (price) => {
    const lv = computeLevels("BUY", price, p.atr, cfg.ATR_SL_MULT, cfg.ATR_TP_MULT, cfg.FEE_PCT);
    const sz = sizePosition(price, lv.stop_loss, cfg.CAPITAL_USD, cfg.RISK_PER_TRADE_PCT, cfg.MAX_POSITION_PCT);
    const plan = sz && buyPlan(lv, sz, sym, cfg);
    if (!plan || !plan.oco.valid) return "El monto es muy chico para armar la OCO.";
    return (
      `Ejemplo comprando ${fmtUsd(plan.spend_usd)} a ${f(price)}, OCO en VENDER: TP Limit ${f(plan.oco.tp)}, ` +
      `Activador SL ${f(plan.oco.trigger)}, SL Limit ${f(plan.oco.sl_limit)}. Si sale mal, perdés unos ${fmtUsd(plan.oco.loss_usd)}.`
    );
  };
  const history = (h) => {
    if (!h.n) return "Historial: nunca se dio en este par.";
    const verdict =
      h.avg_pct > 2 * h.se ? "A favor." : h.avg_pct < -2 * h.se ? "En contra." : "No demuestra ventaja.";
    return (
      `Historial: se dio ${h.n} veces, ganó ${h.win_pct.toFixed(0)}%, promedio ` +
      `${h.avg_pct >= 0 ? "+" : ""}${h.avg_pct.toFixed(1)}% por operación con comisiones. ${verdict}`
    );
  };

  el("entry-status").textContent = `Hoy (${f(r.price)}): ` + {
    wait: "esperar. No está en ninguno de los dos puntos.",
    up: "se cumplió el punto «si sube» en el último cierre diario.",
    dip: "se cumplió el punto «si cae» en el último cierre diario.",
    zone: "está en la zona baja, pero todavía no dejó de caer. Esperá.",
    broken: "rompió el mínimo de 60 días. No compres.",
    above: "ya venía por encima del promedio de 50 días: esa entrada pasó. Esperar.",
    crossing: `está por encima del promedio de 50 días, pero falta que el día cierre así (${closeTime}).`,
  }[p.status];

  box.append(
    entryCard("up", "📈 Si sube", `Cierra el día por encima de ${f(p.sma)}`, [
      "Es su promedio de 50 días: superarlo sugiere que se recupera.",
      example(p.sma),
      history(p.history.up),
    ]),
    entryCard("dip", "📉 Si cae", `Entre ${f(p.low)} y ${f(p.zoneTop)}, y deja de caer`, [
      "Cerca de su mínimo de 60 días. Dejó de caer si el día cierra más arriba de donde abrió y no baja más que el día anterior.",
      example((p.low + p.zoneTop) / 2),
      history(p.history.dip),
    ]),
    entryCard("broken", "⛔ No comprar", `Por debajo de ${f(p.low)}`, ["Rompió su mínimo de 60 días: puede seguir cayendo."])
  );
  el("entry-note").textContent =
    `Usa velas diarias, que cierran a las ${closeTime} en tu hora, aunque elijas otra temporalidad. Los precios cambian cada día. ` +
    "Son puntos para vigilar, no garantías: si se cumple uno y arriba dice NO COMPRAR, lo prudente es esperar.";
}

function renderAdvice() {
  const box = el("advice");
  const base = SYMBOLS[last.symbol].base;
  const title = document.createElement("strong");
  const text = document.createElement("span");
  if (mode === "hold") {
    const sell = last.signal === "SELL";
    box.className = "advice " + (sell ? "sell" : "wait");
    setBadge(sell ? "VENDER O PROTEGER" : "PROTEGER CON OCO", sell ? "SELL" : "WAIT");
    title.textContent = sell ? `Señal de venta: poné esta OCO en VENDER ${base}` : `Para proteger tu ${base}, poné esta OCO en VENDER`;
    text.textContent = sell
      ? "Podés vender ya a mercado o poner esta OCO para limitar la caída."
      : "No vende ahora: solo si el precio llega al TP o al stop. Si lo guardás a largo plazo, el stop puede sacarte en una caída normal.";
  } else {
    const advice = buyAdvice(last, lastTm);
    box.className = "advice " + (advice.buy ? "buy" : "wait");
    setBadge(advice.buy ? "COMPRAR" : "NO COMPRAR", advice.buy ? "BUY" : "WAIT");
    title.textContent = advice.buy ? `COMPRÁ ${base} ahora y después poné la OCO en VENDER` : "Mejor no comprar ahora";
    text.textContent = advice.buy
      ? "Coinciden la señal, el risk gate y Time Machine. Igual puede salir mal: respetá el stop."
      : (last.signal === "BUY" ? "La señal técnica dice comprar, pero no alcanza: " : "Motivos: ") +
        `${advice.reasons.join("; ")}. Si decidís entrar igual, esta es la OCO.`;
  }
  if (last.overview && last.overview.trend === "bajista") text.textContent += " Ojo: la tendencia diaria es bajista.";
  box.replaceChildren(title, text);
}

function setCopy(id, value, decimals, unit) {
  const b = el(id);
  b.dataset.value = value === null ? "" : value.toFixed(decimals);
  b.textContent = value === null ? "—" : `${b.dataset.value} ${unit}`;
}

function renderOco() {
  if (!last) return;
  const cfg = { ...getConfig(), BASE_ASSET: SYMBOLS[last.symbol].base };
  const sym = SYMBOLS[last.symbol];
  const buying = mode === "buy";
  el("mode-buy").setAttribute("aria-pressed", String(buying));
  el("mode-hold").setAttribute("aria-pressed", String(!buying));
  el("buy-block").classList.toggle("hidden", !buying);
  el("hold-block").classList.toggle("hidden", buying);

  const fill = parseFloat(el("fill-price").value);
  const useFill = buying && fill > 0;
  const entry = useFill ? fill : last.price;
  const lv = computeLevels("BUY", entry, last.indicators.atr, cfg.ATR_SL_MULT, cfg.ATR_TP_MULT, cfg.FEE_PCT);
  const plan = buyPlan(last.levels, last.sizing, sym, cfg);
  setCopy("buy-total", plan.spend_usd, 2, "USDC");

  // La cantidad sale de lo que se gastó en la compra, aunque el precio real haya sido otro.
  const held = parseFloat(el("hold-qty").value);
  const qty = buying ? (plan.spend_usd / entry) * (1 - cfg.FEE_PCT) : held > 0 ? held : 0;
  const oco = buildOco(lv, qty, sym, cfg);
  const farFill = useFill && !(oco.trigger < last.price && last.price < oco.tp);

  setCopy("oco-tp", farFill ? null : oco.tp, sym.priceDecimals, "USDC");
  setCopy("oco-trigger", farFill ? null : oco.trigger, sym.priceDecimals, "USDC");
  setCopy("oco-limit", farFill ? null : oco.sl_limit, sym.priceDecimals, "USDC");
  setCopy("oco-amount", farFill || !oco.amount ? null : oco.amount, sym.qtyDecimals, sym.base);

  let result;
  if (farFill) result = "Ese precio de compra queda fuera del rango del último análisis. Revisalo o volvé a analizar.";
  else if (!oco.amount) result = buying ? "El monto es muy chico para este par." : `Escribí cuánto ${sym.base} tenés para completar la orden.`;
  else if (!oco.valid) result = `La orden no llega al mínimo de Binance (${fmtUsd(cfg.MIN_ORDER_USD)}).`;
  else if (buying) result = `Si toca el TP: +${fmtUsd(oco.gain_usd)}. Si salta el stop: -${fmtUsd(oco.loss_usd)} (con comisiones).`;
  else {
    const net = (p) => fmtUsd(oco.amount * p * (1 - cfg.FEE_PCT));
    result = `Recibís unos ${net(oco.tp)} si toca el TP, o ${net(oco.trigger)} si salta el stop. Hoy vale ${fmtUsd(oco.amount * last.price)}.`;
  }
  el("oco-result").textContent = result;
  el("oco-note").textContent =
    `TP +${fmtPct(lv.recompensa_pct)} y stop -${fmtPct(lv.riesgo_pct)}, por ATR (velas: ${TIMEFRAMES[last.interval].label}). ` +
    `Calculada a las ${new Date(last.timestamp).toLocaleTimeString()}: si el precio ya se movió, volvé a analizar. ` +
    "En una caída brusca el SL Limit puede no ejecutarse. " +
    `Si en Binance ves 0 ${sym.base} disponible, está en Earn: reembolsalo a Spot antes.`;
}

function setMode(next) {
  mode = next;
  if (!last) return;
  renderAdvice();
  renderOco();
}

async function copyValue(event) {
  const b = event.currentTarget;
  if (!b.dataset.value) return;
  try {
    await navigator.clipboard.writeText(b.dataset.value);
    setStatus(`Copiado: ${b.dataset.value}`);
  } catch (e) {
    setStatus("No se pudo copiar: escribilo a mano.");
  }
}

async function fetchSignal() {
  if (busy) return;
  const interval = el("timeframe").value;
  if (!interval) {
    setStatus("Primero elegí la temporalidad.");
    return;
  }
  setStatus("Consultando Binance + Fear&Greed + noticias… puede tardar unos segundos.");
  setBusy(true);

  try {
    const symbol = el("symbol").value;
    const cfg = { ...getConfig(), SYMBOL: symbol, BASE_ASSET: SYMBOLS[symbol].base, INTERVAL: interval };
    const ohlc = await getOhlc(cfg);
    const price = ohlc.closes[ohlc.closes.length - 1];
    const ind = computeAll(ohlc.highs, ohlc.lows, ohlc.closes);
    const { mood, refreshed } = await getMood(cfg.MOOD_REFRESH_SECONDS);

    if (!(ind.atr > 0)) throw new Error("no hay ATR para calcular los niveles");
    const [overview, entryPlan] = await Promise.all([
      getOverview(symbol, cfg).catch(() => null),
      getEntryPlan(symbol, price, cfg).catch(() => null),
    ]);

    const scored = decide(price, ind, mood, cfg);
    setStatus("Consultando a la IA…");
    let verdict;
    try {
      verdict = await askVerdict(cfg.SYMBOL, interval, price, ind, mood, scored, cfg, showWait);
    } catch (err) {
      verdict = { llm_error: err.message || "no hay conexión con la IA" };
    }
    const result = { ...scored, ...verdict };
    // A diferencia de advise.py, los niveles y el gate se calculan siempre: la app siempre da una OCO.
    const levels = computeLevels("BUY", price, ind.atr, cfg.ATR_SL_MULT, cfg.ATR_TP_MULT, cfg.FEE_PCT);
    const sizing = sizePosition(price, levels.stop_loss, cfg.CAPITAL_USD, cfg.RISK_PER_TRADE_PCT, cfg.MAX_POSITION_PCT);
    const riskGate = evaluateRisk(sizing, levels, cfg);

    const timestamp = new Date().toISOString();
    logSignal(result.signal, timestamp);

    last = {
      symbol: cfg.SYMBOL,
      interval,
      price,
      indicators: ind,
      timestamp,
      mood,
      mood_refreshed: refreshed,
      ...result,
      levels,
      sizing,
      risk_gate: riskGate,
      overview,
      entry_plan: entryPlan,
    };
    lastTm = null;
    el("tm-result").classList.add("hidden");
    el("answer").classList.add("hidden");
    el("fill-price").value = "";
    setStatus("Simulando la orden con Time Machine…");
    const tmError = await runTimeMachine();
    renderResult(last);
    setStatus(tmError);
  } catch (err) {
    setStatus(`No se pudo obtener la señal (${err.message}). Revisá tu conexión a internet.`);
  } finally {
    setBusy(false);
  }
}

function renderTimeMachine(tm, tf) {
  el("tm-levels").textContent =
    `Entrada ${fmtPrice(tm.entry, last.symbol)}, stop ${fmtPrice(tm.stop, last.symbol)}, ` +
    `TP ${fmtPrice(tm.target, last.symbol)}. Próximas ${TM_HORIZON} velas, ${tf.historyDays} días de historial.`;
  el("tm-target").textContent = fmtPct(tm.outcomes_pct.target);
  el("tm-stop").textContent = fmtPct(tm.outcomes_pct.stop);
  el("tm-open").textContent = fmtPct(tm.outcomes_pct.open);
  el("tm-verdict").textContent = tm.verdict;
  const share =
    tm.target_share_of_decided === null
      ? ""
      : `De las que se decidieron, ${fmtPct(tm.target_share_of_decided * 100)} tocó el TP ` +
        `(empate: ${fmtPct(tm.breakeven_share * 100)}, sin contar comisiones). `;
  el("tm-detail").textContent =
    share +
    `R promedio ${tm.avg_r.toFixed(2)}. Precio final entre ${fmtPrice(tm.price_band.p5, last.symbol)} y ${fmtPrice(tm.price_band.p95, last.symbol)} ` +
    "en el 90% de los casos." +
    (tm.many_still_open ? " Muchas quedaron abiertas: el horizonte es corto para estos niveles." : "");
  el("tm-result").classList.remove("hidden");
}

// Corre dentro de fetchSignal(). Devuelve el mensaje de error, o "" si salió bien: sin simulación
// la app sigue dando la OCO, pero no recomienda comprar.
async function runTimeMachine() {
  try {
    const tf = TIMEFRAMES[last.interval];
    const lv = last.levels;
    const candles = await fetchHistory(last.symbol, last.interval, tf.historyDays);
    lastTm = simulate(candles, tf.barMinutes, lv.entrada, lv.stop_loss, lv.take_profit);
    renderTimeMachine(lastTm, tf);
    return "";
  } catch (err) {
    return `No se pudo simular (${err.message}).`;
  }
}

async function submitQuestion(event) {
  event.preventDefault();
  const question = el("question").value.trim();
  if (busy || !last || !question) return;
  setBusy(true);
  const answer = el("answer");
  answer.classList.remove("hidden");
  answer.textContent = "Pensando…";
  try {
    answer.textContent = await askQuestion(question, last, lastTm, (s) => {
      answer.textContent = `La IA gratuita atiende unas 2 consultas por minuto. Reintento en ${s} s…`;
    });
  } catch (err) {
    answer.textContent = `No se pudo responder (${err.message}).`;
  } finally {
    setBusy(false);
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

function fillSymbols() {
  Object.entries(SYMBOLS).forEach(([value, s]) => el("symbol").appendChild(new Option(s.label, value)));
}

function onSymbolChange() {
  const symbol = el("symbol").value;
  el("hold-label").textContent = `Cantidad de ${SYMBOLS[symbol].base} que tenés en Spot`;
  document.querySelectorAll(".coin").forEach((s) => (s.textContent = SYMBOLS[symbol].base));
  el("hold-qty").value = readHoldings()[symbol] || "";
  // Igual que con la temporalidad: lo que estaba en pantalla era de otro par.
  last = null;
  el("result").classList.add("hidden");
  el("symbol-tag").textContent = "";
  setStatus("");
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
  setStatus("Ajustes guardados. Elegí la temporalidad y tocá \"Analizar y darme la OCO\".");
});
fillSymbols();
onSymbolChange();
fillTimeframes();
el("symbol").addEventListener("change", onSymbolChange);
el("timeframe").addEventListener("change", onTimeframeChange);
el("refresh-btn").addEventListener("click", fetchSignal);
el("mode-buy").addEventListener("click", () => setMode("buy"));
el("mode-hold").addEventListener("click", () => setMode("hold"));
el("fill-price").addEventListener("input", renderOco);
el("hold-qty").addEventListener("input", () => {
  saveHolding(el("symbol").value, el("hold-qty").value);
  renderOco();
});
document.querySelectorAll(".copy").forEach((b) => b.addEventListener("click", copyValue));
el("ask-form").addEventListener("submit", submitQuestion);
el("auto-refresh").addEventListener("change", (e) => toggleAutoRefresh(e.target.checked));
