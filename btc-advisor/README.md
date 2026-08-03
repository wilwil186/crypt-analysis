# btc-advisor

Compañero de trading para BTC/USDC en velas de 5 minutos — **no es un bot**. No coloca órdenes, no
simula un portafolio, no tiene dashboard. Es un script de una sola pasada (`advise.py`) que analiza el
mercado y da una recomendación BUY/SELL/HOLD con niveles de stop-loss/take-profit; la persona decide y
ejecuta manualmente. Pensado para que **Claude Code lo invoque en un loop de ~5 min** y te pase la
recomendación directamente en el chat — sin generar ninguna página web.

No comparte código, datos ni configuración con `../crypto_analysis.ipynb` ni `../ollama-trader/`,
aunque reutiliza sus mismos patrones (indicadores + cliente Ollama de `ollama-trader`, Fear&Greed +
sentimiento de noticias del notebook).

## Qué hace cada corrida

1. Trae el mood de mercado (Fear & Greed Index + sentimiento VADER sobre noticias BTC de 4 feeds RSS),
   cacheado en disco 30 min — no tiene sentido releer noticias cada 5 minutos.
2. Descarga las últimas velas de 5m de Binance y calcula EMA9/21, RSI14, MACD, Bollinger, ATR14.
3. Calcula un **score técnico determinista** (-100..+100) y le suma un ajuste por sentimiento
   (-20..+20).
4. Le pasa todo a Ollama, que da el veredicto final `SIGNAL`/`CONFIANZA`/`RAZON` en texto.
5. Si la señal es `BUY`, calcula stop-loss y take-profit **con código** (nunca le pide precios exactos
   al LLM) usando ATR14: `SL = precio - 1.5×ATR`, `TP = precio + 2×ATR`.
6. Imprime el reporte y guarda un registro JSON en `data/advice_log.jsonl` (gitignored) para
   histórico/backtesting.

## Quick start

```bash
ollama serve &
ollama pull qwen2.5:7b

cd btc-advisor
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # opcional, los defaults ya funcionan
python advise.py
```

Salida típica:

```
BTCUSDC  $63,080.45   2026-08-03T02:10:54Z
Señal: BUY  (confianza 65%)  |  score total 30.3 (técnico 32.4 + sentimiento -2.1)
Razón: El sentimiento técnico es ligeramente negativo, pero el precio está cerca de la
       media Bollinger y hay una posible reversión al alza.
RSI 28.9 | EMA9 63132.3 / EMA21 63188.9 | MACD hist 1.22 | ATR 75.02
Mood: Fear&Greed 28 (Fear) | noticias BTC -0.21 sobre 13 titulares
Entrada ~$63,080.45  |  Stop Loss $62,967.92 (-0.18%)  |  Take Profit $63,230.49 (+0.24%)  |  R:R 1.33
```

## ¿Por qué 5 minutos?

No es una limitación de cómputo: Ollama (`qwen2.5:7b`) responde en 5-45s, muy por debajo de la
ventana. El límite real es que una vela de 5m solo cierra cada 5 minutos — preguntar más seguido
solo re-analizaría la misma vela con ruido de precio intra-vela. Si en algún momento se quiere más
frecuencia, hay que bajar también el `INTERVAL` de las velas (con el costo de señales más ruidosas).

## Configuración (`.env`)

| Variable | Default | Descripción |
|---|---|---|
| `SYMBOL` | `BTCUSDC` | Par de Binance a analizar |
| `BUY_TH` / `SELL_TH` | `25` / `-25` | Umbrales del score técnico+mood para el sesgo sugerido a Ollama |
| `ATR_SL_MULT` / `ATR_TP_MULT` | `1.5` / `2.0` | Multiplicadores de ATR14 para stop-loss / take-profit |
| `OLLAMA_MODEL` | `qwen2.5:7b` | Modelo local usado para el veredicto |
| `MOOD_REFRESH_SECONDS` | `1800` | Cada cuánto se re-consulta Fear&Greed + noticias |

## Notas

- **No es asesoría financiera ni ejecuta nada.** Es una segunda opinión automatizada; la decisión y la
  ejecución son siempre manuales.
- Los niveles de SL/TP solo se calculan para señales `BUY` (una recomendación de entrada). Para `SELL`
  la lectura es "si tienes posición, considera cerrarla"; no hay niveles porque no se rastrea si el
  usuario tiene o no una posición abierta.
- Sin suite de tests, igual que `ollama-trader`.
