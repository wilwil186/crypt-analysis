from dotenv import load_dotenv
import os

load_dotenv()

class Config:
    BINANCE_API_KEY = os.getenv("BINANCE_API_KEY", "")
    BINANCE_API_SECRET = os.getenv("BINANCE_API_SECRET", "")
    OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")
    OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:7b")
    DATABASE_PATH = os.getenv("DATABASE_PATH", "./data/signals.db")
    PORT = int(os.getenv("PORT", 8000))
