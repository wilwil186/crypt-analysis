// Modelo abierto (Qwen) en línea, sin cuenta ni API key: nivel anónimo de OVHcloud AI
// Endpoints. Límites: 2 peticiones por minuto por IP y 1000 caracteres por petición.
const LLM_URL = "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions";
const LLM_MODEL = "Qwen3.8-27B";
const LLM_MAX_CHARS = 1000;
const LLM_MAX_WAIT_S = 65;

async function askLlm(system, user, onWait) {
  if (system.length + user.length > LLM_MAX_CHARS) {
    throw new Error("el texto es muy largo para la IA gratuita");
  }
  const body = {
    model: LLM_MODEL,
    reasoning_effort: "none",
    temperature: 0.3,
    max_tokens: 400,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };

  let waited = 0;
  for (;;) {
    const res = await httpPost(LLM_URL, body, 40000);
    if (res.status === 200) {
      const data = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
      const text = data?.choices?.[0]?.message?.content;
      if (!text) throw new Error("la IA devolvió una respuesta vacía");
      return text;
    }
    if (res.status !== 429) throw new Error(`la IA no está disponible (código ${res.status})`);

    const pause = (parseInt(res.retryAfter, 10) || 20) + 1;
    if (waited + pause > LLM_MAX_WAIT_S) {
      throw new Error("la IA gratuita llegó a su límite, probá en un minuto");
    }
    if (onWait) onWait(pause);
    await new Promise((resolve) => setTimeout(resolve, pause * 1000));
    waited += pause;
  }
}

function num(v, decimals = 1) {
  return v === null || v === undefined ? "s/d" : v.toFixed(decimals);
}

// XRP cotiza con 4 decimales: con uno solo la IA vería todos los niveles iguales.
const priceDec = (symbol) => (SYMBOLS[symbol].priceDecimals > 2 ? 4 : 1);

function marketLines(symbol, interval, price, ind, mood) {
  const d = priceDec(symbol);
  return [
    `${symbol}, velas ${interval}, precio ${num(price, d)}`,
    `EMA9 ${num(ind.ema9, d)}, EMA21 ${num(ind.ema21, d)}, RSI ${num(ind.rsi)}, MACD hist ${num(ind.macd_histogram, d + 1)}`,
    `Bollinger ${num(ind.bb_lower, d)} a ${num(ind.bb_upper, d)}, ATR ${num(ind.atr, d)}`,
    `Fear&Greed ${mood.fng_value}, noticias BTC ${num(mood.news_score, 2)} (-1 a 1, ${mood.news_n} titulares)`,
  ].join("\n");
}

// Versión corta de build_prompt() en services/signal_service.py, para caber en el límite.
const VERDICT_SYSTEM = `Eres un analista que ayuda a una persona a decidir manualmente si operar cripto al contado.
Da el veredicto y explícalo en español claro. No des precios de stop ni de objetivo: los calcula el código.
Respeta el sesgo del score salvo que los datos lo contradigan claramente; si te apartas, di por qué.
Responde SOLO:
SIGNAL: BUY o SELL o HOLD
CONFIANZA: 0-100
RAZON: máximo 30 palabras`;

// A diferencia de parse_llm_response() en Python, si falta SIGNAL o RAZON falla: así la app usa
// el score y lo avisa, en vez de mostrar un HOLD que nadie decidió.
function parseVerdict(text) {
  const clean = text.replace(/\*/g, "");
  const signal = clean.match(/SIGNAL:\s*(BUY|SELL|HOLD)\b/i);
  const confidence = clean.match(/CONFIANZA:\s*(\d+)/i);
  const reasoning = clean.match(/RAZ[OÓ]N:\s*(\S[^\n]*)/i);
  if (!signal || !reasoning) throw new Error("la IA respondió en un formato inesperado");
  return {
    signal: signal[1].toUpperCase(),
    confidence: confidence ? clamp(parseInt(confidence[1], 10), 0, 100) : 50,
    reasoning: reasoning[1].trim(),
  };
}

async function askVerdict(symbol, interval, price, ind, mood, scored, cfg, onWait) {
  const user =
    marketLines(symbol, interval, price, ind, mood) +
    `\nScore técnico ${num(scored.technical_score)}, sentimiento ${num(scored.mood_adjustment)}, ` +
    `total ${num(scored.total_score)} (BUY desde ${cfg.BUY_TH}, SELL desde ${cfg.SELL_TH}, en medio HOLD). Sesgo: ${scored.score_bias}`;
  return parseVerdict(await askLlm(VERDICT_SYSTEM, user, onWait));
}

const QUESTION_SYSTEM = `Explicas en español simple un análisis cripto ya hecho. Usa solo estos datos; si no alcanzan, dilo.
No inventes precios, no prometas ganancias ni supongas que la persona ya tiene la moneda. Si el plan es ESPERAR, no sugieras entrar. El plan usa compra a mercado + OCO; no sugieras Stop Limit. Máximo 70 palabras, sin markdown.`;

// No se manda el capital ni el tamaño de la posición: solo datos de mercado y del análisis.
function askQuestion(question, r, tm, onWait) {
  const d = priceDec(r.symbol);
  const lines = [marketLines(r.symbol, r.interval, r.price, r.indicators, r.mood)];
  lines.push(`Señal ${r.signal}, score total ${num(r.total_score)}`);
  if (r.levels) {
    const failed = r.risk_gate.checks.filter((c) => !c.passed).map((c) => c.name).join(", ");
    lines.push(
      `Stop ${num(r.levels.stop_loss, d)}, objetivo ${num(r.levels.take_profit, d)}, R:R neto ${num(r.levels.rr_neto, 2)}`,
      `Risk gate ${r.risk_gate.status}${failed ? `: falla ${failed}` : ""}`
    );
  }
  if (tm) {
    const o = tm.outcomes_pct;
    lines.push(`Simulación: objetivo primero ${num(o.target)}%, stop primero ${num(o.stop)}%, abierto ${num(o.open)}%`);
  }
  lines.push(`Plan: ${buyAdvice(r, tm).buy ? "COMPRAR con OCO" : "ESPERAR"}`);
  lines.push(`Pregunta: ${question}`);
  return askLlm(QUESTION_SYSTEM, lines.join("\n"), onWait);
}
