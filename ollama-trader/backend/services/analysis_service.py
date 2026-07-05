from utils.indicators import calculate_sma, calculate_rsi, calculate_macd, calculate_bollinger_bands
from services.ollama_service import OllamaService

class AnalysisService:
    def __init__(self):
        self.ollama = OllamaService()

    def calculate_indicators(self, closes, symbol, timeframe):
        sma_20 = calculate_sma(closes, 20)
        sma_50 = calculate_sma(closes, 50)
        rsi = calculate_rsi(closes)
        macd_line, macd_signal, histogram = calculate_macd(closes)
        bb_upper, bb_middle, bb_lower = calculate_bollinger_bands(closes)

        return {
            "sma_20": sma_20,
            "sma_50": sma_50,
            "rsi": rsi,
            "macd_line": macd_line,
            "macd_signal": macd_signal,
            "macd_histogram": histogram,
            "bb_upper": bb_upper,
            "bb_middle": bb_middle,
            "bb_lower": bb_lower,
        }

    def generate_signal(self, indicators, price_current=None):
        rsi = indicators.get("rsi") or 50
        sma_20 = indicators.get("sma_20") or 0
        sma_50 = indicators.get("sma_50") or 0
        macd_line = indicators.get("macd_line") or 0
        macd_signal = indicators.get("macd_signal") or 0
        bb_upper = indicators.get("bb_upper") or 0
        bb_lower = indicators.get("bb_lower") or 0

        prompt = f"""Eres un analista tecnico de criptomonedas.

Precio actual: {price_current if price_current is not None else 'N/A'}
RSI (14): {rsi:.2f}
SMA 20: {sma_20:.2f}
SMA 50: {sma_50:.2f}
MACD: {macd_line:.4f} (signal: {macd_signal:.4f})
Bollinger Superior: {bb_upper:.2f}
Bollinger Inferior: {bb_lower:.2f}

Analiza estos indicadores tecnicos. Responde SOLO con el formato:
SIGNAL: BUY o SELL o HOLD
CONFIANZA: numero 0-100
RAZON: explicacion breve (maximo 20 palabras)"""

        response = self.ollama.analyze(prompt)

        signal = "HOLD"
        confidence = 50
        reasoning = "Sin análisis"

        for line in response.split("\n"):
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
                text = line.split("RAZON:")[1].strip()
                if text:
                    reasoning = text

        return signal, confidence, reasoning
