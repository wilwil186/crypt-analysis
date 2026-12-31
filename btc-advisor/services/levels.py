def compute_levels(signal, price, atr, sl_mult, tp_mult, fee_pct=0.0):
    """Niveles de stop-loss / take-profit calculados con código, no pedidos
    al LLM (los modelos de lenguaje no son fiables calculando precisión
    numérica de precios). Basado en ATR14 de 5m, mismo principio que
    oco_levels() en el notebook pero sin contexto semanal."""
    if signal != "BUY" or not atr or atr <= 0:
        return None

    stop_loss = price - sl_mult * atr
    take_profit = price + tp_mult * atr
    risk = price - stop_loss
    reward = take_profit - price
    # Neto: la comisión se paga al entrar y al salir, se gane o se pierda.
    net_risk = risk + fee_pct * (price + stop_loss)
    net_reward = reward - fee_pct * (price + take_profit)

    return {
        "entrada": price,
        "stop_loss": stop_loss,
        "take_profit": take_profit,
        "riesgo_pct": risk / price * 100,
        "recompensa_pct": reward / price * 100,
        "rr_ratio": (reward / risk) if risk > 0 else None,
        "rr_neto": (net_reward / net_risk) if net_risk > 0 else None,
    }
