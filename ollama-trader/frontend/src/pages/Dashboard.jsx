import { useState, useEffect } from 'react';
import { getCryptoAnalysis } from '../services/api';
import Header from '../components/Header';
import Chart from '../components/Chart';
import Indicators from '../components/Indicators';
import SignalCard from '../components/SignalCard';

const SYMBOLS = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "ADAUSDT", "DOGEUSDT"];

export default function Dashboard() {
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [timeframe, setTimeframe] = useState("1h");
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchAnalysis = async () => {
    setLoading(true);
    setError(null);
    const data = await getCryptoAnalysis(symbol, timeframe);
    if (!data || data.error) {
      setError(data?.error || "No se pudo conectar con el backend");
      setAnalysis(null);
    } else {
      setAnalysis(data);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchAnalysis();
  }, [symbol, timeframe]);

  return (
    <div className="p-6 bg-gray-900 min-h-screen text-white">
      <Header />

      <div className="flex flex-wrap gap-4 mb-6">
        <select
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          className="bg-gray-800 border border-gray-600 p-2 rounded"
        >
          {SYMBOLS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select
          value={timeframe}
          onChange={(e) => setTimeframe(e.target.value)}
          className="bg-gray-800 border border-gray-600 p-2 rounded"
        >
          <option value="15m">15 min</option>
          <option value="1h">1 hora</option>
          <option value="4h">4 horas</option>
          <option value="1d">1 día</option>
        </select>

        <button
          onClick={fetchAnalysis}
          disabled={loading}
          className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2 rounded font-bold"
        >
          {loading ? "Analizando..." : "Analizar"}
        </button>
      </div>

      {loading && (
        <div className="text-gray-400 mb-6">Analizando {symbol} ({timeframe})... el modelo puede tardar unos segundos</div>
      )}

      {error && (
        <div className="bg-red-900/50 border border-red-500 p-4 rounded mb-6">
          Error: {error}
        </div>
      )}

      {analysis && !loading && (
        <>
          <div className="mb-6 grid md:grid-cols-3 gap-6">
            <SignalCard
              signal={analysis.signal}
              confidence={analysis.confidence}
              reasoning={analysis.reasoning}
              timestamp={analysis.timestamp}
            />
            <div className="md:col-span-2 bg-gray-800 p-4 rounded-lg">
              <div className="flex items-baseline gap-3 mb-2">
                <span className="text-gray-400">{analysis.symbol}</span>
                <span className="text-3xl font-bold">
                  ${Number(analysis.price_current).toLocaleString('en-US', { maximumFractionDigits: 2 })}
                </span>
                <span className="text-gray-500 text-sm">{analysis.timeframe}</span>
              </div>
              <Chart closes={analysis.closes} />
            </div>
          </div>

          <Indicators indicators={analysis.indicators} />
        </>
      )}
    </div>
  );
}
