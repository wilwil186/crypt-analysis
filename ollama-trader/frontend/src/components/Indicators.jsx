export default function Indicators({ indicators }) {
  if (!indicators) return null;

  const getRSIColor = (rsi) => {
    if (rsi == null) return "bg-gray-800 border-gray-600";
    if (rsi < 30) return "bg-red-900/50 border-red-500";
    if (rsi > 70) return "bg-orange-900/50 border-orange-500";
    return "bg-green-900/50 border-green-500";
  };

  const fmt = (v, d = 2) => (v == null ? "-" : Number(v).toFixed(d));

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
      <div className={`p-4 border rounded ${getRSIColor(indicators.rsi)}`}>
        <div className="text-sm font-semibold">RSI (14)</div>
        <div className="text-2xl font-bold">{fmt(indicators.rsi)}</div>
        <div className="text-xs text-gray-400">0-100 (30 sobreventa, 70 sobrecompra)</div>
      </div>

      <div className="p-4 bg-blue-900/50 border border-blue-500 rounded">
        <div className="text-sm font-semibold">SMA 20</div>
        <div className="text-2xl font-bold">${fmt(indicators.sma_20)}</div>
        <div className="text-xs text-gray-400">Media móvil corta</div>
      </div>

      <div className="p-4 bg-blue-900/50 border border-blue-500 rounded">
        <div className="text-sm font-semibold">SMA 50</div>
        <div className="text-2xl font-bold">${fmt(indicators.sma_50)}</div>
        <div className="text-xs text-gray-400">Media móvil larga</div>
      </div>

      <div className="p-4 bg-gray-800 border border-gray-500 rounded">
        <div className="text-sm font-semibold">MACD</div>
        <div className="text-2xl font-bold">{fmt(indicators.macd_line, 4)}</div>
        <div className="text-xs text-gray-400">Signal: {fmt(indicators.macd_signal, 4)}</div>
      </div>

      <div className="p-4 bg-purple-900/50 border border-purple-500 rounded">
        <div className="text-sm font-semibold">BB Upper</div>
        <div className="text-2xl font-bold">${fmt(indicators.bb_upper)}</div>
        <div className="text-xs text-gray-400">Banda superior (resistencia)</div>
      </div>

      <div className="p-4 bg-purple-900/50 border border-purple-500 rounded">
        <div className="text-sm font-semibold">BB Lower</div>
        <div className="text-2xl font-bold">${fmt(indicators.bb_lower)}</div>
        <div className="text-xs text-gray-400">Banda inferior (soporte)</div>
      </div>
    </div>
  );
}
