// Igual que services/risk.py, pero "operaciones_del_dia" cuenta sobre un log en
// localStorage (en vez de data/advice_log.jsonl, que vivía en la computadora).
const TRADE_LOG_KEY = "btc-advisor.tradeLog";
const TRADE_LOG_MAX = 500;

// Tolerancia para el redondeo de floats: con los defaults el R:R es justo MIN_RR.
const RR_EPS = 1e-9;

// Recorta al tope de posición; si recorta, max_loss_usd es la pérdida real en el stop.
function sizePosition(price, stopLoss, capitalUsd, riskPct, maxPositionPct = 1) {
  if (!price || !stopLoss || stopLoss >= price) return null;

  const riskPerUnit = price - stopLoss;
  const wantedUsd = ((capitalUsd * riskPct) / riskPerUnit) * price;
  const maxUsd = capitalUsd * Math.min(maxPositionPct, 1);
  const notionalUsd = Math.min(wantedUsd, maxUsd);
  const units = notionalUsd / price;
  const maxLossUsd = units * riskPerUnit;

  return { units, notional_usd: notionalUsd, max_loss_usd: maxLossUsd, risk_per_unit: riskPerUnit, capped: wantedUsd > maxUsd };
}

function readTradeLog() {
  try {
    return JSON.parse(localStorage.getItem(TRADE_LOG_KEY) || "[]");
  } catch (e) {
    return [];
  }
}

function logSignal(signal, timestampIso) {
  const log = readTradeLog();
  log.push({ signal, timestamp: timestampIso });
  localStorage.setItem(TRADE_LOG_KEY, JSON.stringify(log.slice(-TRADE_LOG_MAX)));
}

function tradesToday() {
  const today = new Date().toISOString().slice(0, 10);
  return readTradeLog().filter((r) => r.signal === "BUY" && r.timestamp.slice(0, 10) === today).length;
}

function evaluateRisk(sizing, levels, cfg) {
  const checks = [];
  const add = (name, passed, detail) => checks.push({ name, passed, detail });

  if (sizing === null) {
    add("tamaño_valido", false, "No se pudo calcular tamaño de posición (sin stop-loss).");
  } else {
    add("tamaño_valido", true, `${sizing.units.toFixed(6)} BTC (~$${sizing.notional_usd.toFixed(2)})`);
    add(
      "monto_minimo",
      sizing.notional_usd >= cfg.MIN_NOTIONAL_USD,
      `$${sizing.notional_usd.toFixed(2)} vs mínimo $${cfg.MIN_NOTIONAL_USD.toFixed(2)}`
    );
    const maxPositionUsd = cfg.CAPITAL_USD * cfg.MAX_POSITION_PCT;
    add(
      "tamaño_maximo",
      sizing.notional_usd <= maxPositionUsd,
      `$${sizing.notional_usd.toFixed(2)} vs máximo $${maxPositionUsd.toFixed(2)} ` +
        `(${(cfg.MAX_POSITION_PCT * 100).toFixed(0)}% del capital)`
    );
    add(
      "capital_suficiente",
      sizing.notional_usd <= cfg.CAPITAL_USD,
      `$${sizing.notional_usd.toFixed(2)} vs capital $${cfg.CAPITAL_USD.toFixed(2)}`
    );
  }

  if (levels && levels.rr_ratio !== null) {
    add(
      "riesgo_recompensa",
      levels.rr_ratio >= cfg.MIN_RR - RR_EPS,
      `R:R ${levels.rr_ratio.toFixed(2)} vs mínimo ${cfg.MIN_RR.toFixed(2)}`
    );
  }

  const todayCount = tradesToday();
  add(
    "operaciones_del_dia",
    todayCount < cfg.MAX_TRADES_PER_DAY,
    `${todayCount} señales BUY hoy vs máximo ${cfg.MAX_TRADES_PER_DAY}`
  );

  const status = checks.every((c) => c.passed) ? "PASS" : "BLOCK";
  return { status, checks, trades_today: todayCount };
}
