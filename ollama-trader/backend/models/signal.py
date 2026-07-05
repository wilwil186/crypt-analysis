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
