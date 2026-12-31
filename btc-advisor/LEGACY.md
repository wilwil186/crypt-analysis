> El código en `../.claude/skills/trader-*` viene, parcial o totalmente sin modificar, de
> [jakeschincariol/day-trader-skill](https://github.com/jakeschincariol/day-trader-skill) (MIT). Su
> aviso de licencia está en `../.claude/skills/LICENSE-day-trader-skill`, como pide esa licencia.

# btc-advisor — de script suelto a skill de Claude Code

Este documento registra el cambio de arquitectura hecho el 2026-12-30/31:
de un script invocado a mano (`python advise.py`) a dos skills de Claude
Code instaladas en `../.claude/skills/` (`btc-trader`, `btc-timemachine`),
adaptando la arquitectura de
[jakeschincariol/day-trader-skill](https://github.com/jakeschincariol/day-trader-skill)
(MIT) — pensada para acciones de EE.UU. vía Alpaca — a BTC/USDC vía
Binance + Ollama, que es lo que este proyecto ya tenía.

## Qué sigue igual

Todo el stack de servicios de `btc-advisor/services/` (`binance_service.py`,
`indicators.py`, `mood_service.py`, `ollama_service.py`, `signal_service.py`,
`levels.py`) y el propio `advise.py` **no se tiraron** — la skill
`btc-trader` es un envoltorio sobre ellos, no un reemplazo. `advise.py`
sigue corriendo exactamente igual a mano si hace falta.

## Qué se adaptó del repo original

| De day-trader-skill | A btc-advisor | Qué cambió |
| --- | --- | --- |
| `trader-budget/size.py` (tamaño por riesgo) + `trader-risk/check.py` (gate PASS/BLOCK) | `services/risk.py` | Misma matemática (`unidades = riesgo_max / riesgo_por_unidad`, gate con chequeos independientes), pero sin cuenta de corretaje real: `operaciones_del_dia` cuenta señales `BUY` emitidas en `advice_log.jsonl`, no fills confirmados. No hay límite de pérdida diaria *realizada* — eso requiere rastrear resultados reales (ver limitaciones abajo) |
| `trader-timemachine/timemachine.py` (956 líneas, bootstrap Monte Carlo sobre velas de 5m de una sesión NYSE) | `btc-advisor/timemachine.py` | Mismo método (remuestreo de las propias velas del activo, replay vela a vela, stop revisado antes que target), pero sin sesión bursátil: slots de minuto-del-día sobre 288 velas/día (BTC es 24/7) en vez de posición dentro de una sesión de 78 velas; horizonte fijo en velas en vez de "hasta el cierre". El backtest histórico de "la regla exacta en cada sesión pasada" del original (ORB de apertura) **no se portó** — no hay apertura de sesión para esa regla en un mercado 24/7 |

## Qué del repo original NO se instaló, y por qué

`trader-scanner`, `trader-news`, `trader-entry`, `trader-exit`,
`trader-broker`, `trader-alerts`, `trader-analyst`, `trader-pelosi` se
quedaron fuera de esta adaptación:

- **`trader-scanner`** escanea ~5,900 tickers de Nasdaq buscando setups —
  este proyecto sigue un solo par (BTC/USDC), no un universo.
- **`trader-broker`** arma tickets de bracket order para Alpaca — este
  proyecto no coloca órdenes en ningún lado, nunca lo hizo.
- **`trader-analyst`** (SEC EDGAR 8-Ks/XBRL) y **`trader-pelosi`**
  (transacciones del Congreso) no tienen equivalente en cripto.
- **`trader-entry`/`trader-exit`** (timing de entrada/salida por ruptura de
  rango de apertura) asumen una sesión bursátil con apertura — `advise.py`
  ya resuelve esto con su propio score técnico 5m continuo.
- **`trader-news`** sí tiene equivalente (`mood_service.fetch_news_sentiment`,
  mismos 4 feeds RSS que el notebook), simplemente no se renombró ni se
  volvió a empaquetar como skill aparte.

Si en algún momento se quiere operar de verdad (no solo recibir la señal),
`trader-broker`/`trader-risk` del repo original siguen siendo la referencia
más madura para eso — tienen 43 tests pasando sobre casos reales (PDT,
cuenta en margen, short sales, etc.) que este proyecto no reprodujo.

## Bug real encontrado y corregido al verificar todo esto

Al correr `advise.py` de punta a punta para validar la adaptación,
`mood_service.fetch_news_sentiment()` se quedó colgado **más de 7 minutos**
(se mató el proceso a mano) porque `feedparser.parse(url)` no tiene timeout
propio y uno de los 4 feeds (`cryptoslate.com/feed/`) no respondía. Se
comparó contra cómo lo resuelve `trader-news/news.py` del repo original
(`urllib.request.urlopen(req, timeout=30)` en cada request) y se aplicó el
mismo principio: ahora se hace `requests.get(url, timeout=10)` primero y se
le pasa el contenido ya descargado a `feedparser.parse()`, en vez de dejar
que `feedparser` arme su propia conexión sin límite de tiempo. Verificado:
con el fix, el feed caído se salta en ~10s con un mensaje de error en vez de
colgar el proceso indefinidamente.

## Limitaciones que siguen abiertas (ver también `../CLAUDE.md`)

- **No hay límite de pérdida diaria realizada.** El repo original lo logra
  porque tiene `trader/state/broker.json` con fills reales de Alpaca; acá no
  hay brokerage conectado, solo señales emitidas.
- **El Time Machine no reproduce el backtest histórico de regla exacta**,
  solo el remuestreo Monte Carlo (ver tabla arriba).
- **`qwen2.5:7b` sin precalentar puede tardar más de los 90s de timeout** del
  cliente de Ollama (`services/ollama_service.py`) en la primera llamada del
  día — se observó al verificar esta adaptación. Si la primera corrida falla
  con "Ollama error: ... Read timed out", es esto; una llamada corta previa
  a `/api/generate` lo precalienta.
