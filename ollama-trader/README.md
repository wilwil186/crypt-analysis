# ollama-trader

MVP de análisis técnico de criptomonedas: backend FastAPI que trae velas de Binance, calcula 6 indicadores (SMA20/50, RSI, MACD, Bollinger) y le pide a un modelo local de Ollama una señal BUY/SELL/HOLD con confianza y razonamiento. Frontend React (Vite + Tailwind + Recharts) con dashboard interactivo. Señales persistidas en SQLite.

## Quick Start

```bash
# 1. Ollama (host)
ollama serve &
ollama pull qwen2.5:7b

# 2. Backend
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
python main.py            # http://localhost:8000

# 3. Frontend (otra terminal)
cd frontend
npm install
npm run dev               # http://localhost:5173
```

### Con Docker

```bash
cp .env.example .env      # keys de Binance opcionales
docker compose up --build
```

El backend en Docker alcanza el Ollama del host vía `host.docker.internal` (`host-gateway` en Linux).

- Endpoints: [docs/API.md](docs/API.md)
- Setup detallado y troubleshooting: [docs/SETUP.md](docs/SETUP.md)
- Modelo configurable con `OLLAMA_MODEL` en `.env` (default `qwen2.5:7b`)

---

# Guía original de desarrollo (referencia)

Instrucciones paso a paso para desarrollar el proyecto con Claude Code en tu máquina Debian. Nota: las versiones de dependencias del plan original (2023) se actualizaron en el código real para compatibilidad con Python 3.13 / Node 20.

---

## 🎯 Objetivos Fase 1

- Backend FastAPI con análisis técnico
- Integración Ollama (qwen2.5:7b)
- Integración Binance API
- Frontend React con gráficos
- SQLite database

**Duración:** 2 semanas | **Commits:** ~15

---

## 📋 PASO 1: Setup Inicial (Día 1)

### Crear estructura:

```bash
mkdir -p backend/{services,models,routes,database,utils}
mkdir -p frontend/src/{pages,components,services,styles}
mkdir -p frontend/public
mkdir docs
touch README.md
touch .gitignore
touch .env.example
```

### Archivos base:

**.gitignore**
```
venv/
node_modules/
.env
__pycache__/
*.pyc
*.db
.DS_Store
.vscode/
```

**.env.example**
```
BINANCE_API_KEY=tu_key
BINANCE_API_SECRET=tu_secret
OLLAMA_URL=http://localhost:11434
DATABASE_PATH=./data/signals.db
PORT=8000
```

### Comando para Claude Code:
```
Crea los archivos .gitignore y .env.example con los contenidos anteriores
```

**Commit:** 
```bash
git add .
git commit -m "Initial: Project structure"
```

---

## 🔧 PASO 2: Backend Setup (Días 2-3)

### 2A. Requirements.txt

**Archivo:** `backend/requirements.txt`

```
fastapi==0.104.1
uvicorn==0.24.0
python-binance==1.0.17
pandas==2.1.3
numpy==1.24.3
requests==2.31.0
pydantic==2.5.0
python-dotenv==1.0.0
```

**Comando para Claude Code:**
```
Crea backend/requirements.txt con los packages listados (versiones exactas)
```

### 2B. Config Backend

**Archivo:** `backend/config.py`

**Prompt para Claude Code:**
```
Crea backend/config.py que:
- Cargue variables de .env (BINANCE_API_KEY, BINANCE_API_SECRET, OLLAMA_URL, DATABASE_PATH)
- Use dotenv.load_dotenv()
- Variables como atributos de clase Config
- Sin comentarios
```

**Referencia de estructura:**
```python
from dotenv import load_dotenv
import os

load_dotenv()

class Config:
    BINANCE_API_KEY = os.getenv("BINANCE_API_KEY")
    BINANCE_API_SECRET = os.getenv("BINANCE_API_SECRET")
    OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")
    DATABASE_PATH = os.getenv("DATABASE_PATH", "./data/signals.db")
    PORT = int(os.getenv("PORT", 8000))
```

### 2C. Database Models

**Archivo:** `backend/models/signal.py`

**Prompt para Claude Code:**
```
Crea backend/models/signal.py usando Pydantic:
- Clase Signal con campos: id, symbol, timeframe, price_current, timestamp, signal (enum: BUY/SELL/HOLD), confidence (0-100), reasoning
- Clase Analysis con campos: id, symbol, timeframe, sma_20, sma_50, rsi, macd_line, macd_signal, bb_upper, bb_lower, timestamp
- Usa datetime de datetime
- Sin comentarios
```

**Referencia:**
```python
from pydantic import BaseModel
from datetime import datetime
from enum import Enum

class SignalType(str, Enum):
    BUY = "BUY"
    SELL = "SELL"
    HOLD = "HOLD"

class Signal(BaseModel):
    id: int
    symbol: str
    timeframe: str
    price_current: float
    timestamp: datetime
    signal: SignalType
    confidence: int
    reasoning: str

class Analysis(BaseModel):
    id: int
    symbol: str
    timeframe: str
    sma_20: float
    sma_50: float
    rsi: float
    macd_line: float
    macd_signal: float
    bb_upper: float
    bb_lower: float
    timestamp: datetime
```

### 2D. Indicators Utils

**Archivo:** `backend/utils/indicators.py`

**Prompt para Claude Code:**
```
Crea backend/utils/indicators.py con funciones para calcular indicadores técnicos:
- calculate_sma(data: list, period: int) -> float (Simple Moving Average)
- calculate_rsi(data: list, period: int = 14) -> float (0-100, 30=oversold, 70=overbought)
- calculate_macd(data: list) -> tuple (macd_line, signal_line, histogram)
- calculate_bollinger_bands(data: list, period: int = 20, std_dev: int = 2) -> tuple (upper, middle, lower)
- Usa numpy para cálculos
- Sin comentarios
```

**Referencia:**
```python
import numpy as np

def calculate_sma(data, period):
    if len(data) < period:
        return None
    return np.mean(data[-period:])

def calculate_rsi(data, period=14):
    if len(data) < period + 1:
        return None
    deltas = np.diff(data)
    gains = np.where(deltas > 0, deltas, 0)
    losses = np.where(deltas < 0, -deltas, 0)
    avg_gain = np.mean(gains[-period:])
    avg_loss = np.mean(losses[-period:])
    rs = avg_gain / avg_loss if avg_loss != 0 else 0
    rsi = 100 - (100 / (1 + rs))
    return rsi

def calculate_macd(data):
    ema_12 = calculate_ema(data, 12)
    ema_26 = calculate_ema(data, 26)
    macd_line = ema_12 - ema_26
    signal_line = calculate_ema([macd_line], 9)
    histogram = macd_line - signal_line
    return macd_line, signal_line, histogram

def calculate_ema(data, period):
    return np.mean(data[-period:]) if len(data) >= period else None

def calculate_bollinger_bands(data, period=20, std_dev=2):
    if len(data) < period:
        return None, None, None
    sma = np.mean(data[-period:])
    std = np.std(data[-period:])
    upper = sma + (std * std_dev)
    lower = sma - (std * std_dev)
    return upper, sma, lower
```

### 2E. Binance Service

**Archivo:** `backend/services/binance_service.py`

**Prompt para Claude Code:**
```
Crea backend/services/binance_service.py:
- Clase BinanceService
- Método get_klines(symbol: str, interval: str = "1h", limit: int = 100) que retorna lista de precios (cierre)
- Usa python-binance Client
- Sin keys hardcodeadas (leer de config)
- Manejo de errores básico (try/except)
- Sin comentarios
```

**Referencia:**
```python
from binance.client import Client
from backend.config import Config

class BinanceService:
    def __init__(self):
        self.client = Client(Config.BINANCE_API_KEY, Config.BINANCE_API_SECRET)
    
    def get_klines(self, symbol, interval="1h", limit=100):
        try:
            klines = self.client.get_klines(symbol=symbol, interval=interval, limit=limit)
            closes = [float(k[4]) for k in klines]
            return closes
        except Exception as e:
            print(f"Error fetching klines: {e}")
            return []
    
    def get_current_price(self, symbol):
        try:
            price = self.client.get_symbol_info(symbol)
            return float(price['lastPrice'])
        except:
            return None
```

### 2F. Ollama Service

**Archivo:** `backend/services/ollama_service.py`

**Prompt para Claude Code:**
```
Crea backend/services/ollama_service.py:
- Clase OllamaService
- Método analyze(prompt: str) -> str que envía request a Ollama
- POST a {OLLAMA_URL}/api/generate
- Usa model qwen2.5 (parámetro "qwen2.5")
- timeout de 30 segundos
- Retorna solo el "response"
- Sin comentarios
```

**Referencia:**
```python
import requests
from backend.config import Config

class OllamaService:
    def __init__(self):
        self.url = Config.OLLAMA_URL
        self.model = "qwen2.5"
    
    def analyze(self, prompt):
        try:
            response = requests.post(
                f"{self.url}/api/generate",
                json={
                    "model": self.model,
                    "prompt": prompt,
                    "stream": False,
                    "temperature": 0.7,
                },
                timeout=30
            )
            return response.json().get("response", "")
        except Exception as e:
            print(f"Ollama error: {e}")
            return "ERROR"
```

### 2G. Analysis Service

**Archivo:** `backend/services/analysis_service.py`

**Prompt para Claude Code:**
```
Crea backend/services/analysis_service.py:
- Clase AnalysisService
- Método calculate_indicators(closes: list, symbol: str, timeframe: str) -> dict
  Retorna dict con sma_20, sma_50, rsi, macd_line, macd_signal, bb_upper, bb_lower
- Método generate_signal(indicators: dict) -> tuple (signal_type, confidence, reasoning)
  Usa OllamaService para generar reasoning
  Retorna (BUY/SELL/HOLD, 0-100, string)
- Sin comentarios
```

**Referencia parcial:**
```python
from backend.utils.indicators import calculate_sma, calculate_rsi, calculate_macd, calculate_bollinger_bands
from backend.services.ollama_service import OllamaService

class AnalysisService:
    def __init__(self):
        self.ollama = OllamaService()
    
    def calculate_indicators(self, closes, symbol, timeframe):
        sma_20 = calculate_sma(closes, 20)
        sma_50 = calculate_sma(closes, 50)
        rsi = calculate_rsi(closes)
        macd_line, macd_signal, histogram = calculate_macd(closes)
        bb_upper, bb_middle, bb_lower = calculate_bollinger_bands(closes)
        
        return {
            "sma_20": sma_20,
            "sma_50": sma_50,
            "rsi": rsi,
            "macd_line": macd_line,
            "macd_signal": macd_signal,
            "bb_upper": bb_upper,
            "bb_lower": bb_lower,
            "bb_middle": bb_middle
        }
    
    def generate_signal(self, indicators):
        rsi = indicators.get("rsi", 50)
        sma_20 = indicators.get("sma_20", 0)
        sma_50 = indicators.get("sma_50", 0)
        
        prompt = f"""
        RSI: {rsi:.2f}
        SMA 20: {sma_20:.2f}
        SMA 50: {sma_50:.2f}
        Bollinger Superior: {indicators['bb_upper']:.2f}
        Bollinger Inferior: {indicators['bb_lower']:.2f}
        
        Analiza estos indicadores técnicos. Responde SOLO con el formato:
        SIGNAL: BUY o SELL o HOLD
        CONFIANZA: número 0-100
        RAZON: explicación breve (máximo 20 palabras)
        """
        
        response = self.ollama.analyze(prompt)
        lines = response.split("\n")
        
        signal = "HOLD"
        confidence = 50
        reasoning = "Sin análisis"
        
        for line in lines:
            if "SIGNAL:" in line:
                signal = line.split("SIGNAL:")[1].strip().split()[0]
            elif "CONFIANZA:" in line:
                confidence = int(line.split("CONFIANZA:")[1].strip().split()[0])
            elif "RAZON:" in line:
                reasoning = line.split("RAZON:")[1].strip()
        
        return signal, confidence, reasoning
```

### 2H. FastAPI Main

**Archivo:** `backend/main.py`

**Prompt para Claude Code:**
```
Crea backend/main.py:
- FastAPI app
- CORS habilitado (allow_origins=["*"])
- 3 endpoints:
  1. GET /api/crypto/{symbol}/analysis?timeframe=1h
     Retorna: {symbol, timeframe, price_current, indicators, signal, confidence, reasoning, timestamp}
  2. GET /api/health
     Retorna: {status: "ok", ollama_url: ...}
  3. GET /api/signals
     Retorna lista de últimas signals (dummy, lista vacía por ahora)
- Usa BinanceService, AnalysisService, OllamaService
- Sin comentarios
```

**Referencia:**
```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime
from backend.config import Config
from backend.services.binance_service import BinanceService
from backend.services.analysis_service import AnalysisService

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

@app.get("/api/health")
async def health():
    return {"status": "ok", "ollama_url": Config.OLLAMA_URL}

@app.get("/api/crypto/{symbol}/analysis")
async def analyze_crypto(symbol: str, timeframe: str = "1h"):
    closes = binance.get_klines(symbol, interval=timeframe, limit=100)
    if not closes:
        return {"error": "No data"}
    
    price_current = closes[-1]
    indicators = analysis.calculate_indicators(closes, symbol, timeframe)
    signal, confidence, reasoning = analysis.generate_signal(indicators)
    
    return {
        "symbol": symbol,
        "timeframe": timeframe,
        "price_current": price_current,
        "indicators": indicators,
        "signal": signal,
        "confidence": confidence,
        "reasoning": reasoning,
        "timestamp": datetime.now().isoformat()
    }

@app.get("/api/signals")
async def get_signals():
    return {"signals": []}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=Config.PORT)
```

**Commit:**
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
git add -A
git commit -m "Feat: Backend FastAPI con indicadores y Ollama"
```

---

## ⚛️ PASO 3: Frontend Setup (Días 4-5)

### 3A. Crear proyecto React

```bash
cd frontend
npm create vite@latest . -- --template react
npm install recharts axios lucide-react
```

**Commit:**
```bash
git add -A
git commit -m "Feat: React boilerplate con Vite"
```

### 3B. API Service

**Archivo:** `frontend/src/services/api.js`

**Prompt para Claude Code:**
```
Crea frontend/src/services/api.js:
- Función getCryptoAnalysis(symbol, timeframe) -> fetch GET /api/crypto/{symbol}/analysis?timeframe=...
- Función getSignals() -> fetch GET /api/signals
- Función getHealth() -> fetch GET /api/health
- Base URL: http://localhost:8000
- Try/catch con console.error
- Retorna JSON
- Sin comentarios
```

**Referencia:**
```javascript
const API_BASE = "http://localhost:8000";

export async function getCryptoAnalysis(symbol, timeframe = "1h") {
  try {
    const response = await fetch(`${API_BASE}/api/crypto/${symbol}/analysis?timeframe=${timeframe}`);
    return await response.json();
  } catch (error) {
    console.error("Analysis error:", error);
    return null;
  }
}

export async function getSignals() {
  try {
    const response = await fetch(`${API_BASE}/api/signals`);
    return await response.json();
  } catch (error) {
    console.error("Signals error:", error);
    return { signals: [] };
  }
}

export async function getHealth() {
  try {
    const response = await fetch(`${API_BASE}/api/health`);
    return await response.json();
  } catch (error) {
    console.error("Health error:", error);
    return { status: "error" };
  }
}
```

### 3C. Chart Component

**Archivo:** `frontend/src/components/Chart.jsx`

**Prompt para Claude Code:**
```
Crea frontend/src/components/Chart.jsx:
- Componente React que recibe props: closes (array de precios), sma_20, sma_50
- Usa Recharts LineChart
- 3 líneas: Precio (azul), SMA20 (naranja), SMA50 (rojo)
- Ancho 100%, altura 400px
- Eje X: índice (0, 20, 40, etc)
- Eje Y: valores de precio
- Tooltip al pasar mouse
- Legend abajo
- DataLabel para mostrar últimas 3 velas con valores exactos
- Sin comentarios
```

**Referencia:**
```javascript
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, DataLabel } from 'recharts';

export default function Chart({ closes, sma_20, sma_50 }) {
  const data = closes.map((price, idx) => ({
    index: idx,
    price,
    sma20: idx >= 19 ? sma_20 : null,
    sma50: idx >= 49 ? sma_50 : null
  }));

  return (
    <LineChart width={100%} height={400} data={data} margin={{ top: 5, right: 30, left: 0, bottom: 5 }}>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey="index" />
      <YAxis domain={['dataMin - 500', 'dataMax + 500']} />
      <Tooltip />
      <Legend />
      <Line type="monotone" dataKey="price" stroke="#3b82f6" name="Precio" />
      <Line type="monotone" dataKey="sma20" stroke="#f97316" name="SMA20" />
      <Line type="monotone" dataKey="sma50" stroke="#ef4444" name="SMA50" />
    </LineChart>
  );
}
```

### 3D. Indicators Component

**Archivo:** `frontend/src/components/Indicators.jsx`

**Prompt para Claude Code:**
```
Crea frontend/src/components/Indicators.jsx:
- Recibe props: indicators (dict con sma_20, sma_50, rsi, macd_line, bb_upper, bb_lower)
- Grid de 6 cards
- Cada card: nombre + valor grande + rango de referencia
- Colores según condición:
  - RSI < 30: rojo (sobreventa), 30-70: verde, > 70: naranja (sobrecompra)
  - SMA: azul
  - MACD: gris
- Sin comentarios
```

**Referencia:**
```javascript
export default function Indicators({ indicators }) {
  const getRSIColor = (rsi) => {
    if (rsi < 30) return "bg-red-100 border-red-300";
    if (rsi > 70) return "bg-orange-100 border-orange-300";
    return "bg-green-100 border-green-300";
  };

  return (
    <div className="grid grid-cols-3 gap-4">
      <div className={`p-4 border rounded ${getRSIColor(indicators.rsi)}`}>
        <div className="text-sm font-semibold">RSI (14)</div>
        <div className="text-2xl font-bold">{indicators.rsi?.toFixed(2)}</div>
        <div className="text-xs text-gray-600">0-100 (30 sobreventa, 70 sobrecompra)</div>
      </div>
      
      <div className="p-4 bg-blue-100 border border-blue-300 rounded">
        <div className="text-sm font-semibold">SMA 20</div>
        <div className="text-2xl font-bold">${indicators.sma_20?.toFixed(2)}</div>
      </div>
      
      <div className="p-4 bg-blue-100 border border-blue-300 rounded">
        <div className="text-sm font-semibold">SMA 50</div>
        <div className="text-2xl font-bold">${indicators.sma_50?.toFixed(2)}</div>
      </div>

      <div className="p-4 bg-gray-100 border border-gray-300 rounded">
        <div className="text-sm font-semibold">MACD</div>
        <div className="text-2xl font-bold">{indicators.macd_line?.toFixed(4)}</div>
      </div>

      <div className="p-4 bg-purple-100 border border-purple-300 rounded">
        <div className="text-sm font-semibold">BB Upper</div>
        <div className="text-2xl font-bold">${indicators.bb_upper?.toFixed(2)}</div>
      </div>

      <div className="p-4 bg-purple-100 border border-purple-300 rounded">
        <div className="text-sm font-semibold">BB Lower</div>
        <div className="text-2xl font-bold">${indicators.bb_lower?.toFixed(2)}</div>
      </div>
    </div>
  );
}
```

### 3E. Signal Card

**Archivo:** `frontend/src/components/SignalCard.jsx`

**Prompt para Claude Code:**
```
Crea frontend/src/components/SignalCard.jsx:
- Props: signal (BUY/SELL/HOLD), confidence (0-100), reasoning
- Fondo grande con color según signal:
  BUY: verde (#10b981)
  SELL: rojo (#ef4444)
  HOLD: gris (#6b7280)
- Texto blanco
- Confidence como barra de progreso o porcentaje grande
- Reasoning debajo
- Timestamp (format: HH:MM:SS)
- Sin comentarios
```

**Referencia:**
```javascript
export default function SignalCard({ signal, confidence, reasoning }) {
  const getSignalColor = () => {
    if (signal === "BUY") return "bg-green-500";
    if (signal === "SELL") return "bg-red-500";
    return "bg-gray-500";
  };

  return (
    <div className={`${getSignalColor()} p-8 rounded-lg text-white`}>
      <div className="text-sm opacity-90">Signal</div>
      <div className="text-5xl font-bold">{signal}</div>
      
      <div className="mt-4">
        <div className="text-sm opacity-90">Confianza</div>
        <div className="text-3xl font-bold">{confidence}%</div>
        <div className="bg-white/30 rounded-full h-2 mt-2">
          <div 
            className="bg-white h-2 rounded-full" 
            style={{ width: `${confidence}%` }}
          />
        </div>
      </div>

      <div className="mt-4 text-sm">
        {reasoning}
      </div>

      <div className="mt-4 text-xs opacity-75">
        {new Date().toLocaleTimeString()}
      </div>
    </div>
  );
}
```

### 3F. Dashboard Page

**Archivo:** `frontend/src/pages/Dashboard.jsx`

**Prompt para Claude Code:**
```
Crea frontend/src/pages/Dashboard.jsx:
- useState para symbol (default: "BTCUSDT"), timeframe (default: "1h"), analysis data
- useEffect que llama getCryptoAnalysis() al montar y cuando cambia symbol/timeframe
- Loading state
- Input/selector para symbol (BTCUSDT, ETHUSDT, BNBUSDT, ADAUSDT, DOGEUSDT)
- Selector para timeframe (15m, 1h, 4h, 1d)
- Botón "Analizar"
- Renderiza Chart, Indicators, SignalCard cuando hay data
- Error message si falla la llamada
- Sin comentarios
```

**Referencia parcial:**
```javascript
import { useState, useEffect } from 'react';
import { getCryptoAnalysis } from '../services/api';
import Chart from '../components/Chart';
import Indicators from '../components/Indicators';
import SignalCard from '../components/SignalCard';

export default function Dashboard() {
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [timeframe, setTimeframe] = useState("1h");
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchAnalysis = async () => {
    setLoading(true);
    const data = await getCryptoAnalysis(symbol, timeframe);
    setAnalysis(data);
    setLoading(false);
  };

  useEffect(() => {
    fetchAnalysis();
  }, [symbol, timeframe]);

  return (
    <div className="p-6 bg-gray-900 min-h-screen text-white">
      <h1 className="text-4xl font-bold mb-6">Ollama Trader</h1>

      <div className="flex gap-4 mb-6">
        <select 
          value={symbol} 
          onChange={(e) => setSymbol(e.target.value)}
          className="bg-gray-800 p-2 rounded"
        >
          <option>BTCUSDT</option>
          <option>ETHUSDT</option>
          <option>BNBUSDT</option>
          <option>ADAUSDT</option>
          <option>DOGEUSDT</option>
        </select>

        <select 
          value={timeframe} 
          onChange={(e) => setTimeframe(e.target.value)}
          className="bg-gray-800 p-2 rounded"
        >
          <option value="15m">15 min</option>
          <option value="1h">1 hora</option>
          <option value="4h">4 horas</option>
          <option value="1d">1 día</option>
        </select>

        <button 
          onClick={fetchAnalysis}
          className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded font-bold"
        >
          Analizar
        </button>
      </div>

      {loading && <div>Analizando...</div>}

      {analysis && (
        <>
          <div className="mb-6">
            <SignalCard 
              signal={analysis.signal} 
              confidence={analysis.confidence} 
              reasoning={analysis.reasoning}
            />
          </div>

          <div className="mb-6 bg-gray-800 p-4 rounded">
            <Chart closes={analysis.closes} sma_20={analysis.indicators.sma_20} sma_50={analysis.indicators.sma_50} />
          </div>

          <div>
            <Indicators indicators={analysis.indicators} />
          </div>
        </>
      )}
    </div>
  );
}
```

### 3G. App.jsx y main.jsx

**Archivo:** `frontend/src/App.jsx`

**Prompt para Claude Code:**
```
Reemplaza frontend/src/App.jsx con:
- Import Dashboard de pages/Dashboard
- Retorna <Dashboard />
- Sin comentarios
```

**Archivo:** `frontend/src/main.jsx`

Déjalo por defecto (importa App y renderiza)

### 3H. Tailwind CSS

**Archivo:** `frontend/src/styles/globals.css`

**Prompt para Claude Code:**
```
Crea frontend/src/styles/globals.css con:
- @tailwind base;
- @tailwind components;
- @tailwind utilities;
```

**Instalar Tailwind:**
```bash
cd frontend
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

Editar `tailwind.config.js`:
```javascript
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx}",
  ],
  theme: {
    extend: {},
  },
  plugins: [],
}
```

**Commit:**
```bash
git add -A
git commit -m "Feat: React frontend con Dashboard, Charts y componentes"
```

---

## 🧪 PASO 4: Testing Local (Día 6)

### Asegurar que Ollama corre:
```bash
ollama serve &
ollama pull qwen2.5
```

### Terminal 1: Backend
```bash
cd backend
source venv/bin/activate
python main.py
```

Debe salir:
```
Uvicorn running on http://0.0.0.0:8000
```

### Terminal 2: Frontend
```bash
cd frontend
npm run dev
```

Debe salir:
```
VITE Local: http://localhost:5173/
```

### Verificar endpoints:
```bash
curl http://localhost:8000/api/health
curl http://localhost:8000/api/crypto/BTCUSDT/analysis?timeframe=1h
```

**Commit:**
```bash
git add -A
git commit -m "Test: MVP funcionando localmente"
```

---

## 📊 PASO 5: Mejoras UI (Día 7)

### 5A. Header Component

**Archivo:** `frontend/src/components/Header.jsx`

**Prompt para Claude Code:**
```
Crea frontend/src/components/Header.jsx:
- Logo/título "Ollama Trader"
- Status indicator (verde si backend responde, rojo si no)
- Import Dashboard y renderiza Header en el top
- Sin comentarios
```

### 5B. Error Boundary

**Archivo:** `frontend/src/components/ErrorBoundary.jsx`

**Prompt para Claude Code:**
```
Crea frontend/src/components/ErrorBoundary.jsx:
- Class component con error boundary
- Catch errors y muestra mensaje amigable
- Botón para resetear
- Sin comentarios
```

### 5C. Tema oscuro mejorado

Actualizar `frontend/src/pages/Dashboard.jsx` para agregar tema consitente (gris-900, colores accent)

**Commit:**
```bash
git add -A
git commit -m "Polish: Header, error boundary, tema mejorado"
```

---

## 📦 PASO 6: Docker (Días 8-9)

### Dockerfile backend

**Archivo:** `backend/Dockerfile`

**Prompt para Claude Code:**
```
Crea backend/Dockerfile:
- FROM python:3.11-slim
- WORKDIR /app
- COPY requirements.txt .
- RUN pip install -r requirements.txt
- COPY . .
- EXPOSE 8000
- CMD ["python", "main.py"]
- Sin comentarios
```

### Dockerfile frontend

**Archivo:** `frontend/Dockerfile`

**Prompt para Claude Code:**
```
Crea frontend/Dockerfile:
- FROM node:18-alpine
- WORKDIR /app
- COPY package.json .
- RUN npm install
- COPY . .
- EXPOSE 5173
- CMD ["npm", "run", "dev"]
- Sin comentarios
```

### docker-compose.yml

**Archivo:** `docker-compose.yml`

**Prompt para Claude Code:**
```
Crea docker-compose.yml:
- Backend service (port 8000)
- Frontend service (port 5173)
- Ambos con volumes para desarrollo
- Environment variables desde .env
- Sin comentarios
```

**Referencia:**
```yaml
version: '3.8'

services:
  backend:
    build:
      context: ./backend
    ports:
      - "8000:8000"
    environment:
      BINANCE_API_KEY: ${BINANCE_API_KEY}
      BINANCE_API_SECRET: ${BINANCE_API_SECRET}
      OLLAMA_URL: http://host.docker.internal:11434
    volumes:
      - ./backend:/app

  frontend:
    build:
      context: ./frontend
    ports:
      - "5173:5173"
    volumes:
      - ./frontend:/app
      - /app/node_modules
    depends_on:
      - backend
```

**Test:**
```bash
docker-compose up
```

**Commit:**
```bash
git add -A
git commit -m "Feat: Docker setup para backend y frontend"
```

---

## 📝 PASO 7: Documentación (Día 10)

### README.md final

**Ya tienes uno, solo actualiza con instrucciones Docker**

### API.md

**Archivo:** `docs/API.md`

Lista de endpoints con ejemplos curl

### SETUP.md

**Archivo:** `docs/SETUP.md`

Instrucciones paso a paso para reproducir localmente

**Commit:**
```bash
git add -A
git commit -m "Docs: API, SETUP completos"
```

---

## ✅ Checklist Final MVP

- [ ] Backend con FastAPI corriendo
- [ ] Ollama integrando qwen2.5
- [ ] Binance API trayendo datos reales
- [ ] 6 indicadores calculándose correctamente
- [ ] Frontend mostrando gráficos
- [ ] Dashboard interactivo
- [ ] Docker funcionando
- [ ] Tests locales OK
- [ ] Documentación completa
- [ ] Repo con 15+ commits

---

## 🎯 Next Steps (Después de MVP)

1. Agregar Discord webhook para alertas
2. Database persistente (histórico de signals)
3. Backtesting engine
4. Multi-chart en timeframes diferentes
5. Sentiment analysis on-chain

---

## 💡 Tips para Claude Code

1. **Toma dos pasos a la vez:** Si necesitas test, di "actualiza X y test Y"
2. **Errores comunes:** CORS, imports relativos, missing dependencies
3. **Refactor:** Si algo se repite en 2+ archivos, pide refactor
4. **Debugging:** Usa `console.log()` en frontend, `print()` en backend, luego elimina

---

## 📞 Troubleshooting Rápido

**Backend no ve Ollama:**
```bash
curl http://localhost:11434/api/tags
```

**Port 8000 en uso:**
```bash
lsof -i :8000
kill -9 <PID>
```

**Node modules roto:**
```bash
rm -rf node_modules package-lock.json
npm install
```

**Binance API error:**
- Verifica .env tiene keys correctas
- Binance debe tener saldo (mínimo)

---

¡A programar! 🚀