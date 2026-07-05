from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime
from config import Config
from services.binance_service import BinanceService
from services.analysis_service import AnalysisService
from database import db

app = FastAPI(title="Ollama Trader", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

binance = BinanceService()
analysis = AnalysisService()

@app.on_event("startup")
async def startup():
    db.init_db()

@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "ollama_url": Config.OLLAMA_URL,
        "ollama_model": Config.OLLAMA_MODEL,
        "ollama_available": analysis.ollama.is_available(),
    }

@app.get("/api/crypto/{symbol}/analysis")
async def analyze_crypto(symbol: str, timeframe: str = "1h"):
    symbol = symbol.upper()
    closes = binance.get_klines(symbol, interval=timeframe, limit=100)
    if not closes:
        return {"error": "No data", "symbol": symbol, "timeframe": timeframe}

    price_current = closes[-1]
    indicators = analysis.calculate_indicators(closes, symbol, timeframe)
    signal, confidence, reasoning = analysis.generate_signal(indicators, price_current)
    timestamp = datetime.now().isoformat()

    db.save_signal(symbol, timeframe, price_current, signal, confidence, reasoning, timestamp)

    return {
        "symbol": symbol,
        "timeframe": timeframe,
        "price_current": price_current,
        "closes": closes,
        "indicators": indicators,
        "signal": signal,
        "confidence": confidence,
        "reasoning": reasoning,
        "timestamp": timestamp,
    }

@app.get("/api/signals")
async def get_signals(limit: int = 50):
    return {"signals": db.get_signals(limit)}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=Config.PORT)
