---
name: btc-trader
description: >-
  Asesor de trading para BTC/USDC en velas de 5 minutos. Trae el mood del
  mercado (Fear&Greed + sentimiento de noticias), calcula indicadores
  técnicos (EMA9/21, RSI14, MACD, Bollinger, ATR14) sobre las últimas velas
  de Binance, y le pide a un LLM local (Ollama) un veredicto BUY/SELL/HOLD
  con confianza y razón. Para BUY calcula con código (nunca con el LLM)
  stop-loss/take-profit por ATR, tamaño de posición sugerido y pasa todo por
  un risk gate PASS/BLOCK (monto mínimo, tamaño máximo, capital disponible,
  R:R mínimo, operaciones del día) antes de mostrarlo. No coloca ninguna
  orden — la persona decide y ejecuta manualmente. Usar cuando el usuario
  pida "señal de BTC", "qué hago con bitcoin", "dame la recomendación",
  "corre el advisor", o en un loop de ~5 min con ScheduleWakeup.
argument-hint: "[ninguno; usa btc-advisor/.env si existe]"
---

# btc-trader

Adaptado de la arquitectura de skills de
[jakeschincariol/day-trader-skill](https://github.com/jakeschincariol/day-trader-skill)
(SKILL.md + script, risk gate PASS/BLOCK, sizing por riesgo) aplicada a
BTC/USDC vía Binance + Ollama en vez de acciones de EE.UU. vía Alpaca. Ver
`../../btc-advisor/LEGACY.md` para qué queda del enfoque anterior (script
suelto invocado a mano) y qué se adaptó de la skill original.

**No es un bot.** No coloca, cancela ni modifica ninguna orden. Es una
segunda opinión automatizada por corrida; la persona decide y ejecuta.

```bash
cd btc-advisor && source venv/bin/activate && python3 advise.py
```

Requiere Ollama corriendo (`ollama serve`, modelo `qwen2.5:7b` por defecto —
precaliéntalo con una llamada corta a `/api/generate` si la primera corrida
del día va a tardar, el timeout del cliente son 90s) y red para Binance,
Alternative.me (Fear&Greed) y 4 feeds RSS de noticias cripto.

## Qué hace cada corrida

1. Mood de mercado (Fear&Greed + VADER sobre titulares BTC), cacheado 30 min.
2. Indicadores técnicos de las últimas velas de 5m de Binance.
3. Score técnico determinista (-100..+100) + ajuste de sentimiento (-20..+20).
4. Veredicto `SIGNAL`/`CONFIANZA`/`RAZON` de Ollama.
5. Si `BUY`: stop-loss/take-profit por ATR14 (código, no LLM), tamaño de
   posición (`services/risk.py`: `unidades = (capital × riesgo%) / riesgo_por_BTC`),
   y risk gate PASS/BLOCK (monto mínimo, tamaño máximo, capital suficiente,
   R:R mínimo, operaciones ya emitidas hoy).
6. Imprime el reporte y guarda el registro en `btc-advisor/data/advice_log.jsonl`.

## Antes de confiar en una señal BUY

Si el risk gate dice `BLOCK`, no sugieras la operación tal cual — explica
cuál chequeo falló (ver el detalle de cada uno en la salida) y qué cambiaría
el resultado (más capital, un target más amplio, esperar al día siguiente si
ya se tocó `MAX_TRADES_PER_DAY`). Antes de tratar una señal `BUY` como algo
más que una idea, considera correr `/btc-timemachine` con esos mismos niveles
— simula cientos de caminos posibles con las propias velas históricas del
par para ver si el stop o el target suele tocar primero.

## Limitaciones conocidas (ver `../../CLAUDE.md`)

- El SL/TP por defecto (1.5/2.25 × ATR14) puede quedar más ajustado que el
  costo de ida y vuelta de las comisiones de Binance spot (~0.2%), y el
  risk gate no lo detecta: recorta el tamaño al tope y puede dar `PASS`. Si el
  SL está a menos de ~0.3%, avísalo aunque el gate diga `PASS`.
- `CONFIANZA` del LLM es texto libre, no una probabilidad calibrada.
- Una sola temporalidad (5m), sin confirmación de marco mayor.
- `MAX_TRADES_PER_DAY` cuenta señales `BUY` emitidas, no operaciones
  realmente ejecutadas ni su resultado — no hay límite de pérdida diaria
  *realizada* todavía.
