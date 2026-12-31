"""Position sizing y risk gate — mismo patrón que trader-budget/size.py y
trader-risk/check.py del repo day-trader-skill (jakeschincariol), adaptado a
BTC/USDC spot. El script nunca ejecuta nada: esto solo califica la señal
antes de pasársela al usuario."""
import json
import os
from datetime import datetime, timezone


# Tolerancia para el redondeo de floats: con los defaults el R:R es justo MIN_RR.
RR_EPS = 1e-9


def size_position(price, stop_loss, capital_usd, risk_pct, max_position_pct=1.0):
    """unidades = (capital * riesgo%) / riesgo_por_unidad, recortado al tope de
    posición. Si se recorta, max_loss_usd baja: es la pérdida real en el stop."""
    if not price or not stop_loss or stop_loss >= price:
        return None

    risk_per_unit = price - stop_loss
    wanted_usd = capital_usd * risk_pct / risk_per_unit * price
    max_usd = capital_usd * min(max_position_pct, 1.0)
    notional_usd = min(wanted_usd, max_usd)
    units = notional_usd / price
    max_loss_usd = units * risk_per_unit

    return {
        "units": units,
        "notional_usd": notional_usd,
        "max_loss_usd": max_loss_usd,
        "risk_per_unit": risk_per_unit,
        "capped": wanted_usd > max_usd,
    }


def _trades_today(log_path):
    """Cuenta señales BUY emitidas hoy (UTC) en advice_log.jsonl. Es un proxy
    de 'operaciones abiertas hoy', ya que el script no rastrea ejecuciones
    reales (no hay outcome tracking todavía)."""
    if not os.path.exists(log_path):
        return 0

    today = datetime.now(timezone.utc).date()
    count = 0
    with open(log_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                rec = json.loads(line)
            except json.JSONDecodeError:
                continue
            if rec.get("signal") != "BUY":
                continue
            try:
                ts = datetime.fromisoformat(rec["timestamp"]).date()
            except (KeyError, ValueError):
                continue
            if ts == today:
                count += 1
    return count


def evaluate_risk(sizing, levels, log_path, cfg):
    """Gate PASS/BLOCK: cada chequeo es independiente y cualquiera que falle
    bloquea la operación completa (igual que check.py del repo original)."""
    checks = []

    def add(name, passed, detail):
        checks.append({"name": name, "passed": passed, "detail": detail})

    if sizing is None:
        add("tamaño_valido", False, "No se pudo calcular tamaño de posición (sin stop-loss).")
    else:
        add("tamaño_valido", True, f"{sizing['units']:.6f} BTC (~${sizing['notional_usd']:,.2f})")

        add(
            "monto_minimo",
            sizing["notional_usd"] >= cfg.MIN_NOTIONAL_USD,
            f"${sizing['notional_usd']:,.2f} vs mínimo ${cfg.MIN_NOTIONAL_USD:,.2f}",
        )

        max_position_usd = cfg.CAPITAL_USD * cfg.MAX_POSITION_PCT
        add(
            "tamaño_maximo",
            sizing["notional_usd"] <= max_position_usd,
            f"${sizing['notional_usd']:,.2f} vs máximo ${max_position_usd:,.2f} "
            f"({cfg.MAX_POSITION_PCT * 100:.0f}% del capital)",
        )

        add(
            "capital_suficiente",
            sizing["notional_usd"] <= cfg.CAPITAL_USD,
            f"${sizing['notional_usd']:,.2f} vs capital ${cfg.CAPITAL_USD:,.2f}",
        )

    if levels and levels.get("rr_ratio") is not None:
        add(
            "riesgo_recompensa",
            levels["rr_ratio"] >= cfg.MIN_RR - RR_EPS,
            f"R:R {levels['rr_ratio']:.2f} vs mínimo {cfg.MIN_RR:.2f}",
        )

    trades_today = _trades_today(log_path)
    add(
        "operaciones_del_dia",
        trades_today < cfg.MAX_TRADES_PER_DAY,
        f"{trades_today} señales BUY hoy vs máximo {cfg.MAX_TRADES_PER_DAY}",
    )

    status = "PASS" if all(c["passed"] for c in checks) else "BLOCK"
    return {"status": status, "checks": checks, "trades_today": trades_today}
