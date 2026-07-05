from binance.client import Client
from config import Config

class BinanceService:
    def __init__(self):
        self._client = None

    @property
    def client(self):
        if self._client is None:
            self._client = Client(Config.BINANCE_API_KEY or None, Config.BINANCE_API_SECRET or None)
        return self._client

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
            ticker = self.client.get_symbol_ticker(symbol=symbol)
            return float(ticker["price"])
        except Exception as e:
            print(f"Error fetching price: {e}")
            return None
