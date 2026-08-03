import numpy as np


def calculate_sma(data, period):
    if len(data) < period:
        return None
    return float(np.mean(data[-period:]))


def calculate_ema_series(data, period):
    data = np.asarray(data, dtype=float)
    alpha = 2.0 / (period + 1)
    ema = np.empty_like(data)
    ema[0] = data[0]
    for i in range(1, len(data)):
        ema[i] = alpha * data[i] + (1 - alpha) * ema[i - 1]
    return ema


def calculate_ema(data, period):
    if len(data) < period:
        return None
    return float(calculate_ema_series(data, period)[-1])


def calculate_rsi(data, period=14):
    if len(data) < period + 1:
        return None
    deltas = np.diff(np.asarray(data, dtype=float))
    gains = np.where(deltas > 0, deltas, 0.0)
    losses = np.where(deltas < 0, -deltas, 0.0)
    avg_gain = np.mean(gains[-period:])
    avg_loss = np.mean(losses[-period:])
    if avg_loss == 0:
        return 100.0 if avg_gain > 0 else 50.0
    rs = avg_gain / avg_loss
    return float(100 - (100 / (1 + rs)))


def calculate_macd(data):
    if len(data) < 26:
        return None, None, None
    ema_12 = calculate_ema_series(data, 12)
    ema_26 = calculate_ema_series(data, 26)
    macd_line = ema_12 - ema_26
    signal_line = calculate_ema_series(macd_line, 9)
    histogram = macd_line - signal_line
    return float(macd_line[-1]), float(signal_line[-1]), float(histogram[-1])


def calculate_bollinger_bands(data, period=20, std_dev=2):
    if len(data) < period:
        return None, None, None
    window = np.asarray(data[-period:], dtype=float)
    sma = np.mean(window)
    std = np.std(window)
    upper = sma + (std * std_dev)
    lower = sma - (std * std_dev)
    return float(upper), float(sma), float(lower)


def calculate_atr(highs, lows, closes, period=14):
    if len(closes) < period + 1:
        return None
    highs = np.asarray(highs, dtype=float)
    lows = np.asarray(lows, dtype=float)
    closes = np.asarray(closes, dtype=float)
    trs = []
    for i in range(1, len(closes)):
        tr = max(
            highs[i] - lows[i],
            abs(highs[i] - closes[i - 1]),
            abs(lows[i] - closes[i - 1]),
        )
        trs.append(tr)
    return float(np.mean(trs[-period:]))


def compute_all(highs, lows, closes):
    ema9 = calculate_ema(closes, 9)
    ema21 = calculate_ema(closes, 21)
    rsi = calculate_rsi(closes, 14)
    macd_line, macd_signal, macd_hist = calculate_macd(closes)
    bb_upper, bb_middle, bb_lower = calculate_bollinger_bands(closes, 20, 2)
    atr = calculate_atr(highs, lows, closes, 14)
    return {
        "ema9": ema9,
        "ema21": ema21,
        "rsi": rsi,
        "macd_line": macd_line,
        "macd_signal": macd_signal,
        "macd_histogram": macd_hist,
        "bb_upper": bb_upper,
        "bb_middle": bb_middle,
        "bb_lower": bb_lower,
        "atr": atr,
    }
