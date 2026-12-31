#!/usr/bin/env python3
import json
import os
import sys
from datetime import datetime, timezone

from config import Config
from services.binance_service import BinanceService
from services.indicators import compute_all
from services.levels import compute_levels
from services.mood_service import get_mood
from services.risk import evaluate_risk, size_position
from services.signal_service import SignalService


def run():
    binance = BinanceService()
    ohlc = binance.get_ohlc()
    if not ohlc or len(ohlc["closes"]) < 30:
        print("No se pudieron obtener velas de Binance.", file=sys.stderr)
        sys.exit(1)

    price = ohlc["closes"][-1]
    ind = compute_all(ohlc["highs"], ohlc["lows"], ohlc["closes"])
    mood, mood_refreshed = get_mood(Config.MOOD_CACHE_PATH, Config.MOOD_REFRESH_SECONDS)

    result = SignalService().decide(Config.SYMBOL, price, ind, mood)
    levels = compute_levels(result["signal"], price, ind["atr"], Config.ATR_SL_MULT,
                            Config.ATR_TP_MULT, Config.FEE_PCT)

    sizing = None
    risk_gate = None
    if levels:
        sizing = size_position(price, levels["stop_loss"], Config.CAPITAL_USD,
                               Config.RISK_PER_TRADE_PCT, Config.MAX_POSITION_PCT)
        risk_gate = evaluate_risk(sizing, levels, Config.LOG_PATH, Config)

    record = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "symbol": Config.SYMBOL,
        "price": price,
        "indicators": ind,
        "mood": {k: mood[k] for k in ("fng_value", "fng_label", "news_score", "news_n")},
        "mood_refreshed": mood_refreshed,
        "technical_score": result["technical_score"],
        "mood_adjustment": result["mood_adjustment"],
        "total_score": result["total_score"],
        "score_bias": result["score_bias"],
        "signal": result["signal"],
        "confidence": result["confidence"],
        "reasoning": result["reasoning"],
        "levels": levels,
        "sizing": sizing,
        "risk_gate": risk_gate,
    }

    os.makedirs(os.path.dirname(Config.LOG_PATH), exist_ok=True)
    with open(Config.LOG_PATH, "a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")

    print_report(record)
    return record


def print_report(r):
    print(f"{r['symbol']}  ${r['price']:,.2f}   {r['timestamp']}")
    print(f"Señal: {r['signal']}  (confianza {r['confidence']}%)  |  score total {r['total_score']:.1f} "
          f"(técnico {r['technical_score']:.1f} + sentimiento {r['mood_adjustment']:.1f})")
    print(f"Razón: {r['reasoning']}")

    ind = r["indicators"]
    print(f"RSI {ind['rsi']:.1f} | EMA9 {ind['ema9']:.1f} / EMA21 {ind['ema21']:.1f} | "
          f"MACD hist {ind['macd_histogram']:.2f} | ATR {ind['atr']:.2f}")

    m = r["mood"]
    tag = " [recién actualizado]" if r["mood_refreshed"] else ""
    print(f"Mood: Fear&Greed {m['fng_value']} ({m['fng_label']}) | noticias BTC {m['news_score']:.2f} "
          f"sobre {m['news_n']} titulares{tag}")

    if r["levels"]:
        lv = r["levels"]
        print(
            f"Entrada ~${lv['entrada']:,.2f}  |  Stop Loss ${lv['stop_loss']:,.2f} (-{lv['riesgo_pct']:.2f}%)  |  "
            f"Take Profit ${lv['take_profit']:,.2f} (+{lv['recompensa_pct']:.2f}%)  |  R:R {lv['rr_ratio']:.2f} "
            f"(neto {lv['rr_neto']:.2f})"
        )

        sz = r["sizing"]
        if sz:
            print(
                f"Tamaño sugerido: {sz['units']:.6f} BTC (~${sz['notional_usd']:,.2f})  |  "
                f"riesgo máx ${sz['max_loss_usd']:,.2f} ({sz['max_loss_usd'] / Config.CAPITAL_USD * 100:.1f}% de "
                f"${Config.CAPITAL_USD:,.0f} de capital)"
                + (f"  |  recortado al tope del {Config.MAX_POSITION_PCT * 100:.0f}%" if sz["capped"] else "")
            )

        gate = r["risk_gate"]
        if gate:
            icon = "✅" if gate["status"] == "PASS" else "🛑"
            print(f"Risk gate: {icon} {gate['status']}")
            for c in gate["checks"]:
                mark = "✓" if c["passed"] else "✗"
                print(f"  {mark} {c['name']}: {c['detail']}")
    else:
        print("Sin niveles de entrada (solo se calculan cuando la señal es BUY).")


if __name__ == "__main__":
    run()
