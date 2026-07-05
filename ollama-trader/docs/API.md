# API — Ollama Trader

Base URL: `http://localhost:8000`

## GET /api/health

Estado del backend y disponibilidad de Ollama.

```bash
curl http://localhost:8000/api/health
```

```json
{
  "status": "ok",
  "ollama_url": "http://localhost:11434",
  "ollama_model": "qwen2.5:7b",
  "ollama_available": true
}
```

## GET /api/crypto/{symbol}/analysis?timeframe=1h

Análisis técnico completo de un símbolo. Descarga las últimas 100 velas de Binance, calcula 6 indicadores y pide a Ollama una señal BUY/SELL/HOLD. La señal se persiste en SQLite.

Parámetros:
- `symbol` (path): par de Binance, ej. `BTCUSDT`, `ETHUSDT`
- `timeframe` (query): `15m` | `1h` | `4h` | `1d` (default `1h`)

```bash
curl "http://localhost:8000/api/crypto/BTCUSDT/analysis?timeframe=1h"
```

```json
{
  "symbol": "BTCUSDT",
  "timeframe": "1h",
  "price_current": 108250.0,
  "closes": [107800.0, "..."],
  "indicators": {
    "sma_20": 108100.5,
    "sma_50": 107500.2,
    "rsi": 55.3,
    "macd_line": 120.5,
    "macd_signal": 95.1,
    "macd_histogram": 25.4,
    "bb_upper": 109200.0,
    "bb_middle": 108100.5,
    "bb_lower": 107000.9
  },
  "signal": "HOLD",
  "confidence": 60,
  "reasoning": "RSI neutral y precio entre bandas, sin señal clara",
  "timestamp": "2026-07-04T12:00:00.000000"
}
```

Si Binance no devuelve datos: `{"error": "No data", "symbol": "...", "timeframe": "..."}`.

## GET /api/signals?limit=50

Histórico de señales generadas (persistidas en SQLite), más recientes primero.

```bash
curl "http://localhost:8000/api/signals?limit=10"
```

```json
{
  "signals": [
    {
      "id": 1,
      "symbol": "BTCUSDT",
      "timeframe": "1h",
      "price_current": 108250.0,
      "signal": "HOLD",
      "confidence": 60,
      "reasoning": "...",
      "timestamp": "2026-07-04T12:00:00.000000"
    }
  ]
}
```
