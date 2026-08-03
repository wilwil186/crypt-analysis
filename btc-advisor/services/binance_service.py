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

    def get_ohlc(self, symbol=None, interval=None, limit=None):
        symbol = symbol or Config.SYMBOL
        interval = interval or Config.INTERVAL
        limit = limit or Config.KLINES_LIMIT
        try:
            klines = self.client.get_klines(symbol=symbol, interval=interval, limit=limit)
            return {
                "opens": [float(k[1]) for k in klines],
                "highs": [float(k[2]) for k in klines],
                "lows": [float(k[3]) for k in klines],
                "closes": [float(k[4]) for k in klines],
                "volumes": [float(k[5]) for k in klines],
                "close_times": [int(k[6]) for k in klines],
            }
        except Exception as e:
            print(f"Error fetching klines: {e}")
            return None

    def get_current_price(self, symbol=None):
        symbol = symbol or Config.SYMBOL
        try:
            ticker = self.client.get_symbol_ticker(symbol=symbol)
            return float(ticker["price"])
        except Exception as e:
            print(f"Error fetching price: {e}")
            return None
