// Antes esto se lo pasaba a Ollama (services/signal_service.py) y el LLM devolvía
// SIGNAL/CONFIANZA/RAZON en texto. La app del teléfono no depende de ningún LLM ni de
// la computadora: el score ya es determinístico (igual fórmula que technical_score() +
// mood_adjustment() en Python), así que el veredicto y la razón salen directo del
// score, con una plantilla de texto en vez de una respuesta generada.
function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function technicalScore(ind, price) {
  let score = 0;

  if (ind.ema9 != null && ind.ema21 != null && ind.ema21 !== 0) {
    const trendPct = ((ind.ema9 - ind.ema21) / ind.ema21) * 100;
    score += clamp(trendPct * 25, -30, 30);
  }

  if (ind.rsi != null) {
    if (ind.rsi <= 30) score += 20;
    else if (ind.rsi >= 70) score -= 20;
    else score += (50 - ind.rsi) * 0.4;
  }

  if (ind.macd_histogram != null && price) {
    const macdPct = (ind.macd_histogram / price) * 100;
    score += clamp(macdPct * 200, -15, 15);
  }

  if (ind.bb_upper != null && ind.bb_lower != null && ind.bb_upper !== ind.bb_lower) {
    const bbPct = (price - ind.bb_lower) / (ind.bb_upper - ind.bb_lower);
    score += clamp((0.5 - bbPct) * 40, -20, 20);
  }

  return clamp(score, -100, 100);
}

function moodAdjustment(mood) {
  let adj = 0;
  if (mood && mood.fng_value != null) {
    if (mood.fng_value <= 20) adj += 10;
    else if (mood.fng_value >= 80) adj -= 10;
  }
  if (mood && mood.news_score != null) {
    adj += clamp(mood.news_score * 10, -10, 10);
  }
  return adj;
}

function biasLabel(totalScore, cfg) {
  if (totalScore >= cfg.BUY_TH) return "BUY";
  if (totalScore <= cfg.SELL_TH) return "SELL";
  return "HOLD";
}

// Proxy de fuerza de señal, no una probabilidad calibrada — misma salvedad que ya
// hacía el repo sobre la CONFIANZA del LLM (ver CLAUDE.md): acá es directamente la
// distancia del score total al umbral que decidió el sesgo.
function computeConfidence(totalScore, bias, cfg) {
  if (bias === "BUY") return Math.round(clamp(50 + (totalScore - cfg.BUY_TH), 0, 100));
  if (bias === "SELL") return Math.round(clamp(50 + (cfg.SELL_TH - totalScore), 0, 100));
  return Math.round(clamp(50 - Math.abs(totalScore), 0, 50));
}

function buildReasoning(ind, techScore, moodAdj, mood) {
  const parts = [];

  if (ind.ema9 != null && ind.ema21 != null) {
    parts.push(
      ind.ema9 > ind.ema21
        ? "tendencia de corto plazo alcista (EMA9 > EMA21)"
        : "tendencia de corto plazo bajista (EMA9 < EMA21)"
    );
  }
  if (ind.rsi != null) {
    if (ind.rsi <= 30) parts.push(`RSI en sobreventa (${ind.rsi.toFixed(1)})`);
    else if (ind.rsi >= 70) parts.push(`RSI en sobrecompra (${ind.rsi.toFixed(1)})`);
    else parts.push(`RSI neutral (${ind.rsi.toFixed(1)})`);
  }
  if (mood && mood.fng_value != null) {
    if (mood.fng_value <= 20) parts.push(`miedo extremo en el mercado (FNG ${mood.fng_value})`);
    else if (mood.fng_value >= 80) parts.push(`codicia extrema en el mercado (FNG ${mood.fng_value})`);
  }
  if (moodAdj > 0) parts.push("sentimiento de noticias a favor");
  else if (moodAdj < 0) parts.push("sentimiento de noticias en contra");

  const detail = parts.length ? parts.join(", ") + "." : "";
  return `Score técnico ${techScore.toFixed(1)} + ajuste por sentimiento ${moodAdj.toFixed(1)}. ${detail}`;
}

function decide(price, ind, mood, cfg) {
  const techScore = technicalScore(ind, price);
  const moodAdj = moodAdjustment(mood);
  const total = techScore + moodAdj;
  const bias = biasLabel(total, cfg);

  return {
    technical_score: techScore,
    mood_adjustment: moodAdj,
    total_score: total,
    score_bias: bias,
    signal: bias,
    confidence: computeConfidence(total, bias, cfg),
    reasoning: buildReasoning(ind, techScore, moodAdj, mood),
  };
}
