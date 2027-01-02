// Plan OCO: la app siempre propone comprar a MERCADO y poner enseguida una OCO de venta, o
// proteger con una OCO lo que ya se tiene. Nunca propone entradas Stop Limit (a pedido del
// usuario: obligan a esperar). Los niveles los calcula computeLevels(), nunca la IA.
const HOLDINGS_KEY = "btc-advisor.holdings";

const roundTo = (v, decimals) => Number(v.toFixed(decimals));

// Hacia abajo: Binance rechaza la orden si la cantidad supera el saldo. El epsilon evita que
// 0.00502 se convierta en 0.00501 por el error de coma flotante.
function floorTo(v, decimals) {
  const f = 10 ** decimals;
  return Math.floor(v * f + 1e-6) / f;
}

function buildOco(levels, qty, sym, cfg) {
  const tp = roundTo(levels.take_profit, sym.priceDecimals);
  const trigger = roundTo(levels.stop_loss, sym.priceDecimals);
  const slLimit = roundTo(levels.stop_loss * (1 - cfg.SL_LIMIT_GAP), sym.priceDecimals);
  const amount = floorTo(qty, sym.qtyDecimals);
  const entry = levels.entrada;
  const fee = cfg.FEE_PCT;
  return {
    tp,
    trigger,
    sl_limit: slLimit,
    amount,
    // Netos: descuentan la comisión de entrada y la de salida.
    gain_usd: amount * (tp - entry - fee * (entry + tp)),
    loss_usd: amount * (entry - trigger + fee * (entry + trigger)),
    // Binance exige el mínimo también en la pata más barata de la OCO.
    valid: slLimit > 0 && slLimit < trigger && trigger < entry && entry < tp && amount * slLimit >= cfg.MIN_ORDER_USD,
  };
}

// La comisión de la compra se descuenta de la moneda comprada: se vende un poco menos.
function buyPlan(levels, sizing, sym, cfg) {
  const spend = floorTo(sizing.notional_usd, 2);
  return { spend_usd: spend, oco: buildOco(levels, (spend / levels.entrada) * (1 - cfg.FEE_PCT), sym, cfg) };
}

const GATE_ES = {
  tamaño_valido: "no se pudo calcular el tamaño de la compra",
  monto_minimo: "el monto es menor al mínimo",
  tamaño_maximo: "el monto supera tu máximo por operación",
  capital_suficiente: "el monto supera tu capital",
  riesgo_recompensa: "descontadas las comisiones, arriesgás más de lo que podés ganar",
  operaciones_del_dia: "ya llegaste al máximo de señales de compra de hoy",
};

// Solo recomienda comprar si coinciden señal, risk gate y Time Machine. El empate usa el R:R neto.
function buyAdvice(r, tm) {
  const reasons = [];
  if (r.signal !== "BUY") reasons.push(`la señal técnica dice ${r.signal === "SELL" ? "vender" : "esperar"}`);
  if (!r.risk_gate || r.risk_gate.status !== "PASS") {
    const failed = r.risk_gate ? r.risk_gate.checks.filter((c) => !c.passed).map((c) => GATE_ES[c.name] || c.name) : [];
    reasons.push(failed.length ? failed.join("; ") : "no se pudo calcular el riesgo");
  }
  if (!tm) {
    reasons.push("no se pudo correr Time Machine");
  } else if (tm.target_share_of_decided === null) {
    reasons.push("Time Machine no tocó ni el TP ni el stop");
  } else {
    const need = r.levels && r.levels.rr_neto > 0 ? 1 / (1 + r.levels.rr_neto) : 1;
    if (tm.target_share_of_decided < need) {
      reasons.push(
        `en Time Machine el TP gana ${(tm.target_share_of_decided * 100).toFixed(0)}% de las veces y ` +
          `hace falta ${(need * 100).toFixed(0)}% para empatar con comisiones`
      );
    }
  }
  return { buy: reasons.length === 0, reasons };
}

function readHoldings() {
  try {
    return JSON.parse(localStorage.getItem(HOLDINGS_KEY) || "{}") || {};
  } catch (e) {
    return {};
  }
}

function saveHolding(symbol, qty) {
  localStorage.setItem(HOLDINGS_KEY, JSON.stringify({ ...readHoldings(), [symbol]: qty }));
}

// Panorama: el mismo score técnico en varias temporalidades y la tendencia diaria de fondo.
const OVERVIEW_INTERVALS = ["15m", "1h", "4h", "1d"];

async function getOverview(symbol, cfg) {
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const rows = await Promise.all(
    OVERVIEW_INTERVALS.map(async (interval) => {
      const o = await getOhlc({ SYMBOL: symbol, INTERVAL: interval, KLINES_LIMIT: 200 });
      const n = cfg.KLINES_LIMIT;
      const ind = computeAll(o.highs.slice(-n), o.lows.slice(-n), o.closes.slice(-n));
      const price = o.closes[o.closes.length - 1];
      const score = technicalScore(ind, price);
      return { interval, price, score, bias: biasLabel(score, cfg), closes: o.closes };
    })
  );
  const day = rows[rows.length - 1];
  const sma50 = mean(day.closes.slice(-50));
  const sma200 = day.closes.length >= 200 ? mean(day.closes.slice(-200)) : null;
  let trend = "mixta";
  if (sma200 !== null && day.price > sma50 && day.price > sma200) trend = "alcista";
  if (sma200 !== null && day.price < sma50 && day.price < sma200) trend = "bajista";
  return { rows: rows.map(({ interval, score, bias }) => ({ interval, score, bias })), sma50, sma200, trend };
}
