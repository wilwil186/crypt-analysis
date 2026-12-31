// Igual que services/levels.py: stop-loss/take-profit calculados con código, nunca
// pedidos a un LLM (no son fiables calculando precisión numérica de precios).
function computeLevels(signal, price, atr, slMult, tpMult, feePct = 0) {
  if (signal !== "BUY" || !atr || atr <= 0) return null;

  const stopLoss = price - slMult * atr;
  const takeProfit = price + tpMult * atr;
  const risk = price - stopLoss;
  const reward = takeProfit - price;
  // Neto: la comisión se paga al entrar y al salir, se gane o se pierda.
  const netRisk = risk + feePct * (price + stopLoss);
  const netReward = reward - feePct * (price + takeProfit);

  return {
    entrada: price,
    stop_loss: stopLoss,
    take_profit: takeProfit,
    riesgo_pct: (risk / price) * 100,
    recompensa_pct: (reward / price) * 100,
    rr_ratio: risk > 0 ? reward / risk : null,
    rr_neto: netRisk > 0 ? netReward / netRisk : null,
  };
}
