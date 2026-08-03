from config import Config
from services.ollama_service import OllamaService


def technical_score(ind, price):
    """Score determinista -100..+100. Combina tendencia (EMA9/21), momentum
    (RSI + MACD) y valor de entrada (posición dentro de Bollinger)."""
    score = 0.0

    ema9, ema21 = ind.get("ema9"), ind.get("ema21")
    if ema9 is not None and ema21 is not None and ema21 != 0:
        trend_pct = (ema9 - ema21) / ema21 * 100
        score += max(-30.0, min(30.0, trend_pct * 25))

    rsi = ind.get("rsi")
    if rsi is not None:
        if rsi <= 30:
            score += 20.0
        elif rsi >= 70:
            score -= 20.0
        else:
            score += (50 - rsi) * 0.4

    macd_hist = ind.get("macd_histogram")
    if macd_hist is not None and price:
        macd_pct = macd_hist / price * 100
        score += max(-15.0, min(15.0, macd_pct * 200))

    bb_upper, bb_lower = ind.get("bb_upper"), ind.get("bb_lower")
    if bb_upper is not None and bb_lower is not None and bb_upper != bb_lower:
        bb_pct = (price - bb_lower) / (bb_upper - bb_lower)
        score += max(-20.0, min(20.0, (0.5 - bb_pct) * 40))

    return max(-100.0, min(100.0, score))


def mood_adjustment(mood):
    """-20..+20. FNG extremo = sesgo contrarian leve; noticias suman directo."""
    adj = 0.0
    fng = mood.get("fng_value") if mood else None
    if fng is not None:
        if fng <= 20:
            adj += 10.0
        elif fng >= 80:
            adj -= 10.0
    news_score = mood.get("news_score") if mood else None
    if news_score is not None:
        adj += max(-10.0, min(10.0, news_score * 10))
    return adj


def bias_label(total_score):
    if total_score >= Config.BUY_TH:
        return "BUY"
    if total_score <= Config.SELL_TH:
        return "SELL"
    return "HOLD"


def build_prompt(symbol, price, ind, tech_score, mood, mood_adj, bias):
    total = tech_score + mood_adj
    return f"""Eres un companero de trading experimentado ayudando a una persona a decidir manualmente
si operar {symbol} en velas de 5 minutos. Los niveles de precio (stop loss / take profit) se calculan
aparte con codigo; tu trabajo es SOLO dar el veredicto y explicarlo en lenguaje claro.

Precio actual: {price:.2f}
EMA9: {ind.get('ema9')} | EMA21: {ind.get('ema21')}
RSI(14): {ind.get('rsi')}
MACD: {ind.get('macd_line')} (signal: {ind.get('macd_signal')}, hist: {ind.get('macd_histogram')})
Bollinger: sup {ind.get('bb_upper')} / media {ind.get('bb_middle')} / inf {ind.get('bb_lower')}
ATR(14): {ind.get('atr')}

Sentimiento de mercado:
Fear & Greed Index: {mood.get('fng_value')} ({mood.get('fng_label')})
Sentimiento de noticias BTC (VADER, -1..1): {mood.get('news_score'):.3f} sobre {mood.get('news_n')} titulares

Score tecnico (-100..100): {tech_score:.1f}
Ajuste por sentimiento: {mood_adj:.1f}
Score total: {total:.1f}
Sesgo sugerido por el score: {bias}

Respeta el sesgo del score salvo que algo en los datos lo contradiga claramente; en ese caso explica
por que te apartas. La razon debe ser util para alguien que va a decidir manualmente si entrar o no.

Responde SOLO con el formato:
SIGNAL: BUY o SELL o HOLD
CONFIANZA: numero 0-100
RAZON: explicacion breve (maximo 30 palabras)"""


def parse_llm_response(text):
    signal = "HOLD"
    confidence = 50
    reasoning = "Sin análisis"
    for line in text.split("\n"):
        if "SIGNAL:" in line:
            candidate = line.split("SIGNAL:")[1].strip().split()
            if candidate and candidate[0].upper() in ("BUY", "SELL", "HOLD"):
                signal = candidate[0].upper()
        elif "CONFIANZA:" in line:
            try:
                confidence = int(line.split("CONFIANZA:")[1].strip().split()[0].rstrip("%"))
                confidence = max(0, min(100, confidence))
            except (ValueError, IndexError):
                pass
        elif "RAZON:" in line:
            value = line.split("RAZON:")[1].strip().strip("*").strip()
            if value:
                reasoning = value
    return signal, confidence, reasoning


class SignalService:
    def __init__(self):
        self.ollama = OllamaService()

    def decide(self, symbol, price, ind, mood):
        tech_score = technical_score(ind, price)
        mood_adj = mood_adjustment(mood)
        bias = bias_label(tech_score + mood_adj)

        prompt = build_prompt(symbol, price, ind, tech_score, mood, mood_adj, bias)
        raw = self.ollama.analyze(prompt)
        signal, confidence, reasoning = parse_llm_response(raw)

        return {
            "technical_score": tech_score,
            "mood_adjustment": mood_adj,
            "total_score": tech_score + mood_adj,
            "score_bias": bias,
            "signal": signal,
            "confidence": confidence,
            "reasoning": reasoning,
        }
