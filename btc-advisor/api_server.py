#!/usr/bin/env python3
"""Servidor HTTP mínimo sobre advise.py, para que la app móvil (WebView) pueda
pedir una señal sin pasar por Claude Code. No reemplaza el flujo de los
skills `btc-trader`/`btc-timemachine`: es la misma lógica de advise.py
(incluye el mismo log en data/advice_log.jsonl) expuesta por HTTP.

Uso:
    uvicorn api_server:app --host 0.0.0.0 --port 8787

CORS abierto a cualquier origen a propósito: el WebView de la app Android
(esquema capacitor://localhost) y el navegador del teléfono necesitan poder
llamarlo desde la red local sin configuración adicional. No expone nada que
no imprima ya advise.py por stdout, y no acepta parámetros del cliente.
"""
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

import advise

app = FastAPI(title="btc-advisor API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/signal")
def signal():
    try:
        return advise.run()
    except SystemExit:
        raise HTTPException(status_code=502, detail="No se pudieron obtener velas de Binance.")
