// Port de btc-advisor/timemachine.py: remuestrea (bootstrap) las velas recientes del par y simula
// caminos desde la entrada para ver si toca antes el target o el stop. No es una predicción.
// Cambia el generador aleatorio (mulberry32, no el de Python), así que los porcentajes coinciden
// salvo ruido de muestreo. Python solo usa 5m; acá el "slot" horario depende de la temporalidad.
const TM_REPLAYS = 10000;
const TM_HORIZON = 48;
const TM_WINDOW = 2;
const TM_SEED = 19;
const TM_COIN_FLIP = 5;
const TM_STRONG = 15;
const TM_MANY_OPEN = 0.4;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function fetchHistory(symbol, interval, days) {
  const candles = [];
  let start = Date.now() - days * 86400000;
  for (;;) {
    const page = await httpGet(
      `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(symbol)}` +
        `&interval=${encodeURIComponent(interval)}&startTime=${start}&limit=1000`,
      15000
    );
    if (!Array.isArray(page)) throw new Error("Binance no devolvió el historial");
    candles.push(...page);
    if (page.length < 1000) return candles;
    start = page[page.length - 1][0] + 1;
  }
}

function buildPool(candles, barMinutes) {
  const slots = 1440 / barMinutes;
  if (candles.length < Math.max(slots * 2, 200)) throw new Error("hay muy poco historial para simular");
  const slotOf = (k) => Math.floor((Math.floor(k[0] / 60000) % 1440) / barMinutes);
  const pool = Array.from({ length: slots }, () => []);
  for (let i = 1; i < candles.length; i++) {
    const prev = parseFloat(candles[i - 1][4]);
    if (prev <= 0) continue;
    const k = candles[i];
    pool[slotOf(k)].push([parseFloat(k[2]) / prev, parseFloat(k[3]) / prev, parseFloat(k[4]) / prev]);
  }
  if (pool.some((bucket) => !bucket.length)) throw new Error("hay huecos en el historial");
  return { pool, startSlot: slotOf(candles[candles.length - 1]) };
}

// Si una vela toca stop y target, cuenta como stop: la lectura conservadora.
function replayOnce(pool, startSlot, entry, stop, target, rng) {
  const slots = pool.length;
  let price = entry;
  for (let step = 1; step <= TM_HORIZON; step++) {
    const jitter = Math.floor(rng() * (2 * TM_WINDOW + 1)) - TM_WINDOW;
    const bucket = pool[(((startSlot + step + jitter) % slots) + slots) % slots];
    const [high, low, close] = bucket[Math.floor(rng() * bucket.length)];
    if (price * low <= stop) return ["stop", -1, stop];
    if (price * high >= target) return ["target", (target - entry) / (entry - stop), target];
    price *= close;
  }
  return ["open", (price - entry) / (entry - stop), price];
}

function simulate(candles, barMinutes, entry, stop, target) {
  if (!(stop > 0 && stop < entry && entry < target)) throw new Error("los niveles no son válidos");
  const { pool, startSlot } = buildPool(candles, barMinutes);
  const rng = mulberry32(TM_SEED);
  const counts = { target: 0, stop: 0, open: 0 };
  const finals = [];
  let sumR = 0;
  for (let i = 0; i < TM_REPLAYS; i++) {
    const [outcome, r, finalPrice] = replayOnce(pool, startSlot, entry, stop, target, rng);
    counts[outcome]++;
    sumR += r;
    finals.push(finalPrice);
  }
  finals.sort((a, b) => a - b);
  const pct = (q) => finals[Math.min(Math.floor(q * finals.length), finals.length - 1)];

  const decided = counts.target + counts.stop;
  const share = decided ? counts.target / decided : null;
  const breakeven = 1 / (1 + (target - entry) / (entry - stop));
  let verdict = "Ninguna simulación tocó el stop ni el target.";
  if (share !== null) {
    const gap = (share - breakeven) * 100;
    if (Math.abs(gap) < TM_COIN_FLIP) verdict = "Cerca de un empate (como tirar una moneda).";
    else if (gap >= TM_STRONG) verdict = "Se inclina fuerte hacia el target.";
    else if (gap > 0) verdict = "Se inclina levemente hacia el target.";
    else if (gap <= -TM_STRONG) verdict = "Se inclina fuerte hacia el stop.";
    else verdict = "Se inclina levemente hacia el stop.";
  }

  return {
    entry,
    stop,
    target,
    outcomes_pct: {
      target: (counts.target / TM_REPLAYS) * 100,
      stop: (counts.stop / TM_REPLAYS) * 100,
      open: (counts.open / TM_REPLAYS) * 100,
    },
    target_share_of_decided: share,
    breakeven_share: breakeven,
    avg_r: sumR / TM_REPLAYS,
    price_band: { p5: pct(0.05), p50: pct(0.5), p95: pct(0.95) },
    many_still_open: counts.open / TM_REPLAYS > TM_MANY_OPEN,
    verdict,
  };
}
