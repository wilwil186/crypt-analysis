#!/usr/bin/env python3
"""Time Machine para BTC/USDC — adaptado de trader-timemachine en
github.com/jakeschincariol/day-trader-skill (MIT, Jake Schincariol) a un
mercado de cripto 24/7 en vez de una sesión bursátil NYSE.

Responde una pregunta antes de arriesgar nada: si las próximas horas se
parecen a los últimos `--days` días de este mismo par, ¿con qué frecuencia
este stop-loss/take-profit (ATR14, igual que `services/levels.py`) toca
primero el target, el stop, o ninguno de los dos? Usa remuestreo (bootstrap)
de las propias velas de 5m del par, no un modelo predictivo.

Diferencias deliberadas respecto al original (ver btc-advisor/TIMEMACHINE.md):
  - Sin sesión NYSE (9:30-16:00 ET, 78 velas/día): BTC opera 24/7, así que el
    "slot" horario es minuto-del-día en velas de 5m (288 slots/día) en vez de
    posición dentro de la sesión.
  - Horizonte fijo en velas (`--horizon`, default 48 = 4h) en vez de "hasta el
    cierre": no hay cierre.
  - No reproduce el backtest histórico de "la regla exacta en cada sesión
    pasada" del original (ORB de apertura) — aquí no hay apertura de sesión.
    Solo se porta el motor de remuestreo Monte Carlo.

    python3 timemachine.py                               # usa BUY levels actuales (precio/ATR de ahora)
    python3 timemachine.py --entry 63080 --stop 62968 --target 63230
    python3 timemachine.py --days 45 --horizon 72 --replays 20000 --seed 7
    python3 timemachine.py --json
"""
import argparse
import json
import random
import statistics
import sys

from binance.client import Client

from config import Config
from services.binance_service import BinanceService
from services.indicators import compute_all
from services.levels import compute_levels

BARS_PER_DAY = 288  # 24h * 12 velas de 5m
COIN_FLIP = 0.05
STRONG = 0.15
MANY_OPEN = 0.40


class TMError(Exception):
    pass


def fetch_history(symbol, days):
    """Descarga `days` días de velas de 5m vía python-binance (pagina solo)."""
    client = Client(Config.BINANCE_API_KEY or None, Config.BINANCE_API_SECRET or None)
    klines = client.get_historical_klines(symbol, "5m", f"{days} day ago UTC")
    if len(klines) < BARS_PER_DAY * 2:
        raise TMError(f"Solo hay {len(klines)} velas de historial, muy poco para un pool confiable.")
    closes = [float(k[4]) for k in klines]
    highs = [float(k[2]) for k in klines]
    lows = [float(k[3]) for k in klines]
    opens = [float(k[1]) for k in klines]
    open_times_min = [(int(k[0]) // 60000) % (24 * 60) for k in klines]
    return opens, highs, lows, closes, open_times_min


def build_pool(opens, highs, lows, closes, open_times_min):
    """pool[slot] = lista de ratios (open,high,low,close)/close_anterior de
    toda vela histórica cuyo minuto-del-día cae en ese slot de 5 minutos."""
    pool = {i: [] for i in range(BARS_PER_DAY)}
    for idx in range(1, len(closes)):
        prev_close = closes[idx - 1]
        if prev_close <= 0:
            continue
        slot = open_times_min[idx] // 5
        pool[slot].append((
            opens[idx] / prev_close,
            highs[idx] / prev_close,
            lows[idx] / prev_close,
            closes[idx] / prev_close,
        ))
    empty = [s for s, v in pool.items() if not v]
    if len(empty) > BARS_PER_DAY * 0.5:
        raise TMError("Demasiados slots horarios vacíos en el historial descargado.")
    return pool


def _nearest_nonempty(pool, slot):
    for d in range(BARS_PER_DAY):
        for cand in (slot + d, slot - d):
            cand %= BARS_PER_DAY
            if pool[cand]:
                return cand
    raise TMError("El pool de velas históricas está vacío.")


def replay_once(pool, start_slot, entry, stop, target, horizon_bars, window, rng, long):
    """Un camino simulado de `horizon_bars` velas desde `entry`. Revisa el
    stop antes que el target en cada vela (igual que el original: la vela
    que toca ambos cuenta como stop, la lectura conservadora)."""
    price = entry
    for step in range(1, horizon_bars + 1):
        slot = (start_slot + step + rng.randint(-window, window)) % BARS_PER_DAY
        bucket = pool[slot] if pool[slot] else pool[_nearest_nonempty(pool, slot)]
        _, hr, lr, cr = rng.choice(bucket)
        bar_high = price * hr
        bar_low = price * lr
        price = price * cr

        if long:
            if bar_low <= stop:
                return "stop", -1.0, stop
            if bar_high >= target:
                r = (target - entry) / (entry - stop)
                return "target", r, target
        else:
            if bar_high >= stop:
                return "stop", -1.0, stop
            if bar_low <= target:
                r = (entry - target) / (stop - entry)
                return "target", r, target

    risk = (entry - stop) if long else (stop - entry)
    r = (price - entry) / risk if long else (entry - price) / risk
    return "open", r, price


def run(symbol, entry, stop, target, days, horizon, replays, seed, window):
    long = target > entry
    if long and not (stop < entry < target):
        raise TMError(f"Niveles inconsistentes para largo: stop {stop} < entrada {entry} < target {target}")
    if not long and not (target < entry < stop):
        raise TMError(f"Niveles inconsistentes para corto: target {target} < entrada {entry} < stop {stop}")

    opens, highs, lows, closes, open_times_min = fetch_history(symbol, days)
    pool = build_pool(opens, highs, lows, closes, open_times_min)
    start_slot = open_times_min[-1] // 5

    rng = random.Random(seed)
    outcomes = {"target": 0, "stop": 0, "open": 0}
    rs = []
    finals = []
    for _ in range(replays):
        outcome, r, final_price = replay_once(pool, start_slot, entry, stop, target, horizon, window, rng, long)
        outcomes[outcome] += 1
        rs.append(r)
        finals.append(final_price)

    finals.sort()

    def pct(a, q):
        return a[min(int(q * len(a)), len(a) - 1)]

    decided = outcomes["target"] + outcomes["stop"]
    target_share = outcomes["target"] / decided if decided else None
    target_r = (target - entry) / (entry - stop) if long else (entry - target) / (stop - entry)
    breakeven_share = 1 / (1 + target_r)

    verdict = None
    if target_share is not None:
        gap = (target_share - breakeven_share) * 100
        if abs(gap) < COIN_FLIP * 100:
            verdict = "Cerca de un empate (coin flip / break-even)."
        elif gap >= STRONG * 100:
            verdict = "Se inclina fuerte hacia el target."
        elif gap >= COIN_FLIP * 100:
            verdict = "Se inclina levemente hacia el target."
        elif gap <= -STRONG * 100:
            verdict = "Se inclina fuerte hacia el stop."
        else:
            verdict = "Se inclina levemente hacia el stop."

    return {
        "symbol": symbol,
        "long": long,
        "entry": entry,
        "stop": stop,
        "target": target,
        "target_r": target_r,
        "days_lookback": days,
        "horizon_bars": horizon,
        "replays": replays,
        "seed": seed,
        "outcomes": outcomes,
        "outcomes_pct": {k: v / replays * 100 for k, v in outcomes.items()},
        "target_share_of_decided": target_share,
        "breakeven_share": breakeven_share,
        "avg_r": statistics.fmean(rs),
        "price_band": {
            "p5": pct(finals, 0.05),
            "p25": pct(finals, 0.25),
            "p50": pct(finals, 0.50),
            "p75": pct(finals, 0.75),
            "p95": pct(finals, 0.95),
        },
        "many_still_open": outcomes["open"] / replays > MANY_OPEN,
        "verdict": verdict,
    }


def print_report(r):
    print(f"Time Machine — {r['symbol']}  entrada ${r['entry']:,.2f}  "
          f"stop ${r['stop']:,.2f}  target ${r['target']:,.2f}  (R {r['target_r']:.2f})")
    print(f"{r['replays']} réplicas × {r['horizon_bars']} velas de 5m, pool de {r['days_lookback']} días, seed {r['seed']}")
    o = r["outcomes_pct"]
    print(f"Target primero: {o['target']:.1f}%  |  Stop primero: {o['stop']:.1f}%  |  Sigue abierto: {o['open']:.1f}%")
    if r["target_share_of_decided"] is not None:
        print(f"De los que se decidieron: {r['target_share_of_decided']*100:.1f}% target "
              f"vs {r['breakeven_share']*100:.1f}% de empate a esta R.  {r['verdict']}")
    print(f"R promedio: {r['avg_r']:.2f}")
    b = r["price_band"]
    print(f"Precio a las {r['horizon_bars']} velas (p5/p25/mediana/p75/p95): "
          f"${b['p5']:,.0f} / ${b['p25']:,.0f} / ${b['p50']:,.0f} / ${b['p75']:,.0f} / ${b['p95']:,.0f}")
    if r["many_still_open"]:
        print("Nota: más del 40% de las réplicas no tocó ni stop ni target — el precio al final del "
              "horizonte decide esas, revisa el banda de precio de arriba.")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--symbol", default=Config.SYMBOL)
    ap.add_argument("--entry", type=float)
    ap.add_argument("--stop", type=float)
    ap.add_argument("--target", type=float)
    ap.add_argument("--days", type=int, default=30)
    ap.add_argument("--horizon", type=int, default=48, help="velas de 5m hacia adelante (default 48 = 4h)")
    ap.add_argument("--replays", type=int, default=10000)
    ap.add_argument("--seed", type=int, default=19)
    ap.add_argument("--window", type=int, default=2)
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    if args.entry is None or args.stop is None or args.target is None:
        ohlc = BinanceService().get_ohlc(symbol=args.symbol)
        if not ohlc:
            print("No se pudieron obtener velas de Binance.", file=sys.stderr)
            sys.exit(1)
        price = ohlc["closes"][-1]
        ind = compute_all(ohlc["highs"], ohlc["lows"], ohlc["closes"])
        levels = compute_levels("BUY", price, ind["atr"], Config.ATR_SL_MULT, Config.ATR_TP_MULT)
        args.entry = args.entry if args.entry is not None else levels["entrada"]
        args.stop = args.stop if args.stop is not None else levels["stop_loss"]
        args.target = args.target if args.target is not None else levels["take_profit"]

    try:
        result = run(args.symbol, args.entry, args.stop, args.target,
                      args.days, args.horizon, args.replays, args.seed, args.window)
    except TMError as e:
        print(f"Error: {e}", file=sys.stderr)
        sys.exit(1)

    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print_report(result)


if __name__ == "__main__":
    main()
