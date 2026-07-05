export default function SignalCard({ signal, confidence, reasoning, timestamp }) {
  const getSignalColor = () => {
    if (signal === "BUY") return "bg-green-600";
    if (signal === "SELL") return "bg-red-600";
    return "bg-gray-600";
  };

  const time = timestamp ? new Date(timestamp).toLocaleTimeString() : new Date().toLocaleTimeString();

  return (
    <div className={`${getSignalColor()} p-8 rounded-lg text-white`}>
      <div className="text-sm opacity-90">Signal</div>
      <div className="text-5xl font-bold">{signal}</div>

      <div className="mt-4">
        <div className="text-sm opacity-90">Confianza</div>
        <div className="text-3xl font-bold">{confidence}%</div>
        <div className="bg-white/30 rounded-full h-2 mt-2">
          <div
            className="bg-white h-2 rounded-full"
            style={{ width: `${confidence}%` }}
          />
        </div>
      </div>

      <div className="mt-4 text-sm">
        {reasoning}
      </div>

      <div className="mt-4 text-xs opacity-75">
        {time}
      </div>
    </div>
  );
}
