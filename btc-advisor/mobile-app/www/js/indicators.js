// Mismas fórmulas que btc-advisor/services/indicators.py, portadas a JS puro
// (sin numpy) para correr en el teléfono.

function emaSeries(data, period) {
  const alpha = 2 / (period + 1);
  const ema = new Array(data.length);
  ema[0] = data[0];
  for (let i = 1; i < data.length; i++) {
    ema[i] = alpha * data[i] + (1 - alpha) * ema[i - 1];
  }
  return ema;
}

function calcEma(data, period) {
  if (data.length < period) return null;
  return emaSeries(data, period)[data.length - 1];
}

function calcRsi(data, period = 14) {
  if (data.length < period + 1) return null;
  const deltas = [];
  for (let i = 1; i < data.length; i++) deltas.push(data[i] - data[i - 1]);
  const gains = deltas.map((d) => (d > 0 ? d : 0)).slice(-period);
  const losses = deltas.map((d) => (d < 0 ? -d : 0)).slice(-period);
  const avgGain = gains.reduce((a, b) => a + b, 0) / period;
  const avgLoss = losses.reduce((a, b) => a + b, 0) / period;
  if (avgLoss === 0) return avgGain > 0 ? 100 : 50;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function calcMacd(data) {
  if (data.length < 26) return [null, null, null];
  const ema12 = emaSeries(data, 12);
  const ema26 = emaSeries(data, 26);
  const macdLine = ema12.map((v, i) => v - ema26[i]);
  const signalLine = emaSeries(macdLine, 9);
  const hist = macdLine.map((v, i) => v - signalLine[i]);
  const last = (arr) => arr[arr.length - 1];
  return [last(macdLine), last(signalLine), last(hist)];
}

function calcBollinger(data, period = 20, stdDevMult = 2) {
  if (data.length < period) return [null, null, null];
  const win = data.slice(-period);
  const mean = win.reduce((a, b) => a + b, 0) / period;
  const variance = win.reduce((a, b) => a + (b - mean) ** 2, 0) / period;
  const std = Math.sqrt(variance);
  return [mean + std * stdDevMult, mean, mean - std * stdDevMult];
}

function calcAtr(highs, lows, closes, period = 14) {
  if (closes.length < period + 1) return null;
  const trs = [];
  for (let i = 1; i < closes.length; i++) {
    trs.push(
      Math.max(
        highs[i] - lows[i],
        Math.abs(highs[i] - closes[i - 1]),
        Math.abs(lows[i] - closes[i - 1])
      )
    );
  }
  const last = trs.slice(-period);
  return last.reduce((a, b) => a + b, 0) / period;
}

function computeAll(highs, lows, closes) {
  const [macdLine, macdSignal, macdHist] = calcMacd(closes);
  const [bbUpper, bbMiddle, bbLower] = calcBollinger(closes, 20, 2);
  return {
    ema9: calcEma(closes, 9),
    ema21: calcEma(closes, 21),
    rsi: calcRsi(closes, 14),
    macd_line: macdLine,
    macd_signal: macdSignal,
    macd_histogram: macdHist,
    bb_upper: bbUpper,
    bb_middle: bbMiddle,
    bb_lower: bbLower,
    atr: calcAtr(highs, lows, closes, 14),
  };
}
