// Mismos defaults que btc-advisor/config.py, pero sin backend: todo vive en
// localStorage del teléfono.
const DEFAULT_CONFIG = {
  SYMBOL: "BTCUSDC",
  INTERVAL: "5m",
  KLINES_LIMIT: 150,
  BUY_TH: 25,
  SELL_TH: -25,
  ATR_SL_MULT: 1.5,
  ATR_TP_MULT: 2.25,
  MOOD_REFRESH_SECONDS: 1800,
  CAPITAL_USD: 1000,
  RISK_PER_TRADE_PCT: 0.01,
  MAX_POSITION_PCT: 0.25,
  MAX_TRADES_PER_DAY: 5,
  FEE_PCT: 0.001,
  MIN_RR: 1.0,
  MIN_NOTIONAL_USD: 10,
};

// Temporalidades del menú: clave = intervalo de Binance. refreshMin = cada cuánto
// auto-refresca: una vez por vela, salvo la diaria (cada hora).
const TIMEFRAMES = {
  "5m": { label: "5 minutos", refreshMin: 5 },
  "15m": { label: "15 minutos", refreshMin: 15 },
  "30m": { label: "30 minutos", refreshMin: 30 },
  "1d": { label: "Diaria (1 día)", refreshMin: 60 },
};

const SETTINGS_KEY = "btc-advisor.settings";

function getConfig() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  } catch (e) {
    stored = {};
  }
  return { ...DEFAULT_CONFIG, ...stored };
}

function saveConfig(partial) {
  const current = getConfig();
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...current, ...partial }));
}
