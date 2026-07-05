import sqlite3
import os
from config import Config

def _connect():
    os.makedirs(os.path.dirname(os.path.abspath(Config.DATABASE_PATH)), exist_ok=True)
    conn = sqlite3.connect(Config.DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = _connect()
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS signals (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            symbol TEXT NOT NULL,
            timeframe TEXT NOT NULL,
            price_current REAL NOT NULL,
            signal TEXT NOT NULL,
            confidence INTEGER NOT NULL,
            reasoning TEXT NOT NULL,
            timestamp TEXT NOT NULL
        )
        """
    )
    conn.commit()
    conn.close()

def save_signal(symbol, timeframe, price_current, signal, confidence, reasoning, timestamp):
    conn = _connect()
    conn.execute(
        "INSERT INTO signals (symbol, timeframe, price_current, signal, confidence, reasoning, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (symbol, timeframe, price_current, signal, confidence, reasoning, timestamp),
    )
    conn.commit()
    conn.close()

def get_signals(limit=50):
    conn = _connect()
    rows = conn.execute(
        "SELECT * FROM signals ORDER BY id DESC LIMIT ?", (limit,)
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]
