import os
from dotenv import load_dotenv

load_dotenv()

_BASE_DIR = os.path.dirname(os.path.abspath(__file__))


class Config:
    BINANCE_API_KEY = os.getenv("BINANCE_API_KEY", "")
    BINANCE_API_SECRET = os.getenv("BINANCE_API_SECRET", "")
    SYMBOL = os.getenv("SYMBOL", "BTCUSDC")
    INTERVAL = "5m"
    KLINES_LIMIT = 150

    OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")
    OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:7b")

    DATA_DIR = os.path.join(_BASE_DIR, "data")
    MOOD_CACHE_PATH = os.getenv("MOOD_CACHE_PATH", os.path.join(DATA_DIR, "mood_cache.json"))
    LOG_PATH = os.getenv("LOG_PATH", os.path.join(DATA_DIR, "advice_log.jsonl"))

    BUY_TH = float(os.getenv("BUY_TH", 25))
    SELL_TH = float(os.getenv("SELL_TH", -25))

    ATR_SL_MULT = float(os.getenv("ATR_SL_MULT", 1.5))
    ATR_TP_MULT = float(os.getenv("ATR_TP_MULT", 2.25))

    MOOD_REFRESH_SECONDS = int(os.getenv("MOOD_REFRESH_SECONDS", 1800))

    CAPITAL_USD = float(os.getenv("CAPITAL_USD", 1000))
    RISK_PER_TRADE_PCT = float(os.getenv("RISK_PER_TRADE_PCT", 0.01))
    MAX_POSITION_PCT = float(os.getenv("MAX_POSITION_PCT", 0.25))
    MAX_TRADES_PER_DAY = int(os.getenv("MAX_TRADES_PER_DAY", 5))
    # Comisión por lado (taker spot de Binance = 0.1%); MIN_RR se compara con el R:R neto.
    FEE_PCT = float(os.getenv("FEE_PCT", 0.001))
    MIN_RR = float(os.getenv("MIN_RR", 1.0))
    MIN_NOTIONAL_USD = float(os.getenv("MIN_NOTIONAL_USD", 10))
