---
name: btc-timemachine
description: >-
  Time Machine para BTC/USDC. Antes de tratar una señal BUY de /btc-trader
  como algo más que una idea, remuestrea (bootstrap) las propias velas de 5m
  del par en los últimos N días y simula miles de caminos posibles desde la
  entrada actual, para ver con qué frecuencia el take-profit toca antes que
  el stop-loss, o ninguno de los dos. No es un modelo predictivo, es una
  simulación con el propio historial reciente del par. Usar cuando el
  usuario diga "corre el time machine", "simula esta entrada", "cuáles son
  las probabilidades", "monte carlo de BTC", "qué tan seguido pega el
  target", o después de una señal BUY de /btc-trader, antes de considerar
  operar.
argument-hint: "[--entry N --stop N --target N | nada, usa los niveles BUY actuales]"
---

# btc-timemachine

Adaptado de **trader-timemachine** en
[jakeschincariol/day-trader-skill](https://github.com/jakeschincariol/day-trader-skill)
(MIT, Jake Schincariol): mismo método de remuestreo Monte Carlo sobre las
propias velas del activo, llevado de una sesión bursátil NYSE (78 velas de
5m, 9:30-16:00 ET) a un mercado cripto 24/7 (slots de minuto-del-día sobre
288 velas de 5m/día, horizonte fijo en velas en vez de "hasta el cierre").
El backtest histórico de "la regla exacta en cada sesión pasada" del
original **no se portó** — aquí no hay apertura de sesión que marque una
regla de entrada reproducible; ver `../../btc-advisor/LEGACY.md`.

```bash
cd btc-advisor && source venv/bin/activate
python3 timemachine.py                                       # usa las levels BUY actuales (precio/ATR de ahora)
python3 timemachine.py --entry 63080 --stop 62968 --target 63230
python3 timemachine.py --days 45 --horizon 72 --replays 20000 --seed 7
python3 timemachine.py --json
```

| flag | default | qué hace |
| --- | --- | --- |
| `--entry/--stop/--target` | niveles BUY actuales | precio, SL y TP a simular |
| `--days` | 30 | días de velas de 5m a descargar de Binance para el pool |
| `--horizon` | 48 | velas de 5m hacia adelante por réplica (48 = 4h) |
| `--replays` | 10000 | número de caminos simulados |
| `--seed` | 19 | semilla — misma semilla y mismos datos dan el mismo resultado |
| `--window` | 2 | ventana de slots vecinos de los que se puede muestrear cada paso |

## Cómo leer el resultado

- **Target primero / Stop primero / Sigue abierto**: de todas las réplicas,
  qué tocó cada una en el horizonte de velas.
- **De los que se decidieron... vs ... de empate a esta R**: compara qué
  fracción de las réplicas que sí tocaron algo tocó el target, contra la
  fracción que empataría en valor esperado a ese mismo R (1/(1+R)). El
  veredicto de una línea viene de esa brecha.
- Si **"sigue abierto"** pasa de ~40%, el horizonte es corto para ese
  stop/target — el precio al final del horizonte decide esas réplicas; mira
  la banda de precio (p5/p25/mediana/p75/p95).
- Esto es una simulación con el propio historial reciente del par, no una
  predicción: una noticia, un halving o un evento sin precedente en esos
  días puede hacer algo que el pool nunca mostró.
