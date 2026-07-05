import { useState, useEffect } from 'react';
import { Activity } from 'lucide-react';
import { getHealth } from '../services/api';

export default function Header() {
  const [online, setOnline] = useState(false);

  useEffect(() => {
    let mounted = true;
    const check = async () => {
      const health = await getHealth();
      if (mounted) setOnline(health?.status === "ok");
    };
    check();
    const interval = setInterval(check, 15000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  return (
    <header className="flex items-center justify-between mb-6 pb-4 border-b border-gray-700">
      <div className="flex items-center gap-3">
        <Activity className="text-blue-500" size={32} />
        <h1 className="text-3xl font-bold">Ollama Trader</h1>
      </div>
      <div className="flex items-center gap-2">
        <span className={`w-3 h-3 rounded-full ${online ? "bg-green-500" : "bg-red-500"}`} />
        <span className="text-sm text-gray-400">{online ? "Backend conectado" : "Backend offline"}</span>
      </div>
    </header>
  );
}
