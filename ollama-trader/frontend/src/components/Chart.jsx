import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

function rollingSMA(values, period) {
  return values.map((_, idx) => {
    if (idx < period - 1) return null;
    const window = values.slice(idx - period + 1, idx + 1);
    return window.reduce((a, b) => a + b, 0) / period;
  });
}

export default function Chart({ closes }) {
  if (!closes || closes.length === 0) return null;

  const sma20 = rollingSMA(closes, 20);
  const sma50 = rollingSMA(closes, 50);

  const data = closes.map((price, idx) => ({
    index: idx,
    price,
    sma20: sma20[idx],
    sma50: sma50[idx],
  }));

  const fmt = (v) => (v == null ? '-' : Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 }));

  return (
    <ResponsiveContainer width="100%" height={400}>
      <LineChart data={data} margin={{ top: 5, right: 30, left: 10, bottom: 5 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
        <XAxis dataKey="index" stroke="#9ca3af" />
        <YAxis domain={['auto', 'auto']} stroke="#9ca3af" tickFormatter={fmt} width={80} />
        <Tooltip
          formatter={(value, name) => [fmt(value), name]}
          contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', color: '#f9fafb' }}
        />
        <Legend />
        <Line type="monotone" dataKey="price" stroke="#3b82f6" name="Precio" dot={false} strokeWidth={2} />
        <Line type="monotone" dataKey="sma20" stroke="#f97316" name="SMA20" dot={false} />
        <Line type="monotone" dataKey="sma50" stroke="#ef4444" name="SMA50" dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
