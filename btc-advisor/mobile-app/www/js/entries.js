// "¿Cuándo comprar?": dos puntos de compra con velas diarias, sin importar la temporalidad elegida.
// - Si sube: el día cierra por encima del promedio de 50 días, viniendo de estar por debajo.
// - Si cae: el día cierra hasta 1 ATR por encima del mínimo de 60 días y dejó de caer (vela verde
//   y mínimo no más bajo que el del día anterior).
// Las dos reglas se prueban con todo el historial del par, con la misma OCO por ATR y comisiones.
const ENTRY_SMA = 50;
const ENTRY_LOW_DAYS = 60;
const ENTRY_MAX_HOLD = 60;

async function fetchDaily(symbol) {
  const raw = await fetchHistory(symbol, "1d", 3650);
  const now = Date.now();
  // Solo velas cerradas: la de hoy todavía puede cambiar.
  return raw.filter((k) => k[6] < now).map((k) => ({ o: +k[1], h: +k[2], l: +k[3], c: +k[4] }));
}

// Niveles que se ven al cerrar el día i. El mínimo no incluye ese día: si lo perfora, es ruptura.
function entryLevels(d, i) {
  let sma = 0;
  for (let j = i - ENTRY_SMA + 1; j <= i; j++) sma += d[j].c;
  sma /= ENTRY_SMA;
  let low = Infinity;
  for (let j = i - ENTRY_LOW_DAYS; j < i; j++) low = Math.min(low, d[j].l);
  let atr = 0;
  for (let j = i - 13; j <= i; j++) {
    atr += Math.max(d[j].h - d[j].l, Math.abs(d[j].h - d[j - 1].c), Math.abs(d[j].l - d[j - 1].c));
  }
  atr /= 14;
  return { sma, low, atr, zoneTop: Math.min(low + atr, sma) };
}

const stoppedFalling = (d, i) => d[i].c > d[i].o && d[i].l >= d[i - 1].l;

const ENTRY_RULES = {
  up: (d, i, lv, prev) => d[i].c > lv.sma && d[i - 1].c <= prev.sma,
  dip: (d, i, lv) => d[i].c >= lv.low && d[i].c <= lv.zoneTop && stoppedFalling(d, i),
};

// Una operación a la vez. Si una vela toca TP y stop, cuenta como stop.
function backtestEntry(d, rule, cfg) {
  const results = [];
  let wins = 0;
  for (let i = ENTRY_LOW_DAYS + 1; i < d.length - 1; i++) {
    const lv = entryLevels(d, i);
    if (!ENTRY_RULES[rule](d, i, lv, entryLevels(d, i - 1))) continue;
    const entry = d[i].c;
    const stop = entry - cfg.ATR_SL_MULT * lv.atr;
    const target = entry + cfg.ATR_TP_MULT * lv.atr;
    const end = Math.min(i + ENTRY_MAX_HOLD, d.length - 1);
    let exit = null;
    let j = i + 1;
    for (; j <= end; j++) {
      if (d[j].l <= stop) exit = stop;
      else if (d[j].h >= target) exit = target;
      if (exit !== null) break;
    }
    if (exit === null) {
      if (i + ENTRY_MAX_HOLD > d.length - 1) break; // sigue abierta: no cuenta
      exit = d[end].c;
      j = end;
    }
    const net = (exit / entry - 1 - cfg.FEE_PCT * (1 + exit / entry)) * 100;
    results.push(net);
    if (net > 0) wins++;
    i = j;
  }
  const n = results.length;
  if (!n) return { n: 0 };
  const avg = results.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(results.reduce((a, b) => a + (b - avg) ** 2, 0) / n);
  return { n, win_pct: (wins / n) * 100, avg_pct: avg, se: sd / Math.sqrt(n) };
}

// Estado de hoy: lo que pasó en el último cierre manda; si no, dónde está el precio ahora.
function entryStatus(d, price) {
  const i = d.length - 1;
  const lv = entryLevels(d, i);
  const low = Math.min(lv.low, d[i].l);
  const plan = { sma: lv.sma, low, atr: lv.atr, zoneTop: Math.min(low + lv.atr, lv.sma) };
  let status = "wait";
  if (price < low) status = "broken";
  else if (ENTRY_RULES.up(d, i, lv, entryLevels(d, i - 1))) status = "up";
  else if (ENTRY_RULES.dip(d, i, lv)) status = "dip";
  else if (price <= plan.zoneTop) status = "zone";
  else if (d[i].c > lv.sma) status = "above";
  else if (price > lv.sma) status = "crossing";
  return { ...plan, status };
}

const entryCache = {};

async function getEntryPlan(symbol, price, cfg) {
  const day = new Date().toISOString().slice(0, 10);
  if (!entryCache[symbol] || entryCache[symbol].day !== day) {
    const daily = await fetchDaily(symbol);
    if (daily.length < 200) throw new Error("hay muy poco historial diario");
    entryCache[symbol] = {
      day,
      daily,
      history: { up: backtestEntry(daily, "up", cfg), dip: backtestEntry(daily, "dip", cfg) },
    };
  }
  const { daily, history } = entryCache[symbol];
  return { ...entryStatus(daily, price), history };
}
