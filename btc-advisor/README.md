# btc-advisor

Compañero de trading para BTC/USDC en velas de 5 minutos — **no es un bot**. No coloca órdenes, no
simula un portafolio, no tiene dashboard. Es un script de una sola pasada (`advise.py`) que analiza el
mercado y da una recomendación BUY/SELL/HOLD con niveles de stop-loss/take-profit; la persona decide y
ejecuta manualmente. Pensado para que **Claude Code lo invoque en un loop de ~5 min** y te pase la
recomendación directamente en el chat — sin generar ninguna página web.

**Interfaz principal: dos skills de Claude Code** en `../.claude/skills/` — `btc-trader` (este
pipeline) y `btc-timemachine` (`timemachine.py`, backtest Monte Carlo sobre los niveles de una señal
BUY). Adaptan la arquitectura de
[jakeschincariol/day-trader-skill](https://github.com/jakeschincariol/day-trader-skill) (SKILL.md +
script, risk gate PASS/BLOCK, Time Machine bootstrap) de acciones de EE.UU./Alpaca a BTC/Binance. Ver
[`LEGACY.md`](LEGACY.md) para qué se adaptó, qué se dejó afuera y un bug real que encontramos y
corregimos al verificarlo. `advise.py` y `timemachine.py` siguen corriendo igual a mano si hace falta.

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
6. Si la señal es `BUY`, calcula el tamaño de posición sugerido (`services/risk.py`, mismo patrón que
   `trader-budget`/`trader-risk` del repo [day-trader-skill](https://github.com/jakeschincariol/day-trader-skill)):
   `unidades = (capital × riesgo_por_operación%) / riesgo_por_BTC`. Luego corre un **risk gate**
   PASS/BLOCK que valida monto mínimo de orden, tamaño máximo por posición, capital disponible, R:R
   mínimo y operaciones ya emitidas hoy — bloquea la señal si cualquiera falla.
7. Imprime el reporte y guarda un registro JSON en `data/advice_log.jsonl` (gitignored) para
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
Entrada ~$63,080.45  |  Stop Loss $62,967.92 (-0.18%)  |  Take Profit $63,249.24 (+0.27%)  |  R:R 1.50 (neto 0.18)
Tamaño sugerido: 0.003963 BTC (~$250.00)  |  riesgo máx $0.45 (0.0% de $1,000 de capital)  |  recortado al tope del 25%
Risk gate: 🛑 BLOCK
  ✓ tamaño_valido: 0.003963 BTC (~$250.00)
  ✓ monto_minimo: $250.00 vs mínimo $10.00
  ✓ tamaño_maximo: $250.00 vs máximo $250.00 (25% del capital)
  ✓ capital_suficiente: $250.00 vs capital $1,000.00
  ✗ riesgo_recompensa: R:R neto de comisiones 0.18 vs mínimo 1.00
  ✓ operaciones_del_dia: 0 señales BUY hoy vs máximo 5
```

(Niveles y tamaño recalculados con los defaults actuales.) Arriesgar 1% del capital con un stop tan
cercano exigiría ~5.6 veces el capital, así que el tamaño se recorta al tope del 25%. El gate
bloquea por comisiones: el stop (-0.18%) es menor que el costo de ida y vuelta (~0.2%). Con los
defaults hace falta un stop de al menos ~0.8% para pasar.

## App móvil (Android)

`mobile-app/` — app Android **standalone**, sin backend ni computadora: corre en el teléfono,
llamando directo a Binance/Fear&Greed/RSS desde el propio dispositivo y calculando indicadores +
score + niveles + risk gate en JavaScript (mismas fórmulas que las de arriba). El veredicto lo da
Qwen, un modelo abierto en línea, gratis y sin API key; si no responde, sale del score. Incluye
Time Machine y preguntas a la IA. Para instalarla, abrí
[`btc-advisor.apk`](https://github.com/wilwil186/crypt-analysis/raw/main/btc-advisor.apk) desde el
celular. Detalles y compilación en [`mobile-app/README.md`](mobile-app/README.md).

`api_server.py` (FastAPI, wrapper de una sola ruta sobre `advise.run()`: `GET /api/signal`) sigue
existiendo como alternativa de escritorio si alguna vez se quiere volver a usar Ollama desde un
cliente HTTP — pero la app Android ya no lo usa.

## Time Machine (`timemachine.py`)

Antes de tratar una señal `BUY` como algo más que una idea: remuestrea (bootstrap) las propias velas
de 5m de BTC de los últimos N días y simula miles de caminos posibles desde la entrada actual, para ver
con qué frecuencia el take-profit toca antes que el stop-loss. Adaptado de
`trader-timemachine` del repo [day-trader-skill](https://github.com/jakeschincariol/day-trader-skill)
(mismo método de remuestreo, pero sin sesión bursátil — ver [`LEGACY.md`](LEGACY.md)).

```bash
python3 timemachine.py                     # usa los niveles BUY actuales (precio/ATR de ahora)
python3 timemachine.py --days 45 --horizon 72 --replays 20000
```

```
Time Machine — BTCUSDC  entrada $51,253.20  stop $50,826.64  target $51,821.95  (R 1.33)
10000 réplicas × 48 velas de 5m, pool de 30 días, seed 19
Target primero: 36.0%  |  Stop primero: 55.8%  |  Sigue abierto: 8.3%
De los que se decidieron: 39.2% target vs 42.9% de empate a esta R.  Cerca de un empate (coin flip / break-even).
R promedio: -0.07
Precio a las 48 velas (p5/p25/mediana/p75/p95): $50,827 / $50,827 / $50,827 / $51,822 / $51,822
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
| `ATR_SL_MULT` / `ATR_TP_MULT` | `1.5` / `2.25` | Multiplicadores de ATR14 para stop-loss / take-profit |
| `OLLAMA_MODEL` | `qwen2.5:7b` | Modelo local usado para el veredicto |
| `MOOD_REFRESH_SECONDS` | `1800` | Cada cuánto se re-consulta Fear&Greed + noticias |
| `CAPITAL_USD` | `1000` | Capital total asumido, para dimensionar posiciones |
| `RISK_PER_TRADE_PCT` | `0.01` | % del capital a arriesgar por operación (1%) |
| `MAX_POSITION_PCT` | `0.25` | Tope de una posición como % del capital (25%) |
| `MAX_TRADES_PER_DAY` | `5` | Máximo de señales `BUY` aceptadas por día (UTC) |
| `FEE_PCT` | `0.001` | Comisión por lado (0.1% = taker spot de Binance) |
| `MIN_RR` | `1.0` | Relación riesgo:recompensa mínima, **neta de comisiones**, para pasar el risk gate |
| `MIN_NOTIONAL_USD` | `10` | Monto mínimo de orden (equivalente al `MIN_TOTAL` del notebook) |

## Notas

- **No es asesoría financiera ni ejecuta nada.** Es una segunda opinión automatizada; la decisión y la
  ejecución son siempre manuales.
- Los niveles de SL/TP solo se calculan para señales `BUY` (una recomendación de entrada). Para `SELL`
  la lectura es "si tienes posición, considera cerrarla"; no hay niveles porque no se rastrea si el
  usuario tiene o no una posición abierta.
- Sin suite de tests, igual que `ollama-trader`.
- El risk gate (`services/risk.py`) solo bloquea la **señal mostrada**, nunca coloca ni cancela nada —
  sigue sin haber bot. `operaciones_del_dia` cuenta señales `BUY` emitidas hoy en `advice_log.jsonl`
  como proxy de "operaciones", porque el script no sabe si el usuario realmente las ejecutó. Por la
  misma razón **no hay límite de pérdida diaria realizada** (ver "No outcome tracking yet" en el
  `CLAUDE.md` del repo): eso requeriría rastrear resultados reales, no solo señales emitidas.
