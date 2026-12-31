// Mismo endpoint público que services/binance_service.py (python-binance), pedido
// directo desde el teléfono — no necesita API key para datos de mercado.
async function getOhlc(cfg) {
  const url =
    `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(cfg.SYMBOL)}` +
    `&interval=${encodeURIComponent(cfg.INTERVAL)}&limit=${cfg.KLINES_LIMIT}`;
  const klines = await httpGet(url, 10000);
  if (!Array.isArray(klines) || klines.length < 30) {
    throw new Error("No se pudieron obtener velas de Binance.");
  }
  return {
    highs: klines.map((k) => parseFloat(k[2])),
    lows: klines.map((k) => parseFloat(k[3])),
    closes: klines.map((k) => parseFloat(k[4])),
  };
}
