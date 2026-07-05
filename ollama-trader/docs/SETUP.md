# Setup local — Ollama Trader

## Requisitos

- Python 3.11+
- Node 18+ (recomendado 20+)
- [Ollama](https://ollama.com) corriendo localmente

## 1. Ollama

```bash
ollama serve &
ollama pull qwen2.5:7b
curl http://localhost:11434/api/tags
```

## 2. Variables de entorno

```bash
cp .env.example .env
```

Las API keys de Binance son opcionales: los endpoints de klines/precio son públicos. Solo necesitas keys si más adelante agregas trading real.

## 3. Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
python main.py
```

Debe salir `Uvicorn running on http://0.0.0.0:8000`. Verifica:

```bash
curl http://localhost:8000/api/health
curl "http://localhost:8000/api/crypto/BTCUSDT/analysis?timeframe=1h"
```

## 4. Frontend

En otra terminal:

```bash
cd frontend
npm install
npm run dev
```

Abre http://localhost:5173 — selecciona símbolo y timeframe, pulsa **Analizar**.

## 5. Docker (alternativa)

Con Ollama corriendo en el host:

```bash
docker compose up --build
```

- Backend: http://localhost:8000
- Frontend: http://localhost:5173
- El backend alcanza Ollama vía `host.docker.internal` (mapeado a `host-gateway` para Linux).

## Troubleshooting

**Backend no ve Ollama**
```bash
curl http://localhost:11434/api/tags
```

**Modelo no encontrado**: el default es `qwen2.5:7b`. Cambia `OLLAMA_MODEL` en `.env` a cualquier modelo que tengas instalado (`ollama list`).

**Port 8000 en uso**
```bash
lsof -i :8000
kill -9 <PID>
```

**Node modules roto**
```bash
rm -rf node_modules package-lock.json
npm install
```
