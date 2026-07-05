const API_BASE = "http://localhost:8000";

export async function getCryptoAnalysis(symbol, timeframe = "1h") {
  try {
    const response = await fetch(`${API_BASE}/api/crypto/${symbol}/analysis?timeframe=${timeframe}`);
    return await response.json();
  } catch (error) {
    console.error("Analysis error:", error);
    return null;
  }
}

export async function getSignals() {
  try {
    const response = await fetch(`${API_BASE}/api/signals`);
    return await response.json();
  } catch (error) {
    console.error("Signals error:", error);
    return { signals: [] };
  }
}

export async function getHealth() {
  try {
    const response = await fetch(`${API_BASE}/api/health`);
    return await response.json();
  } catch (error) {
    console.error("Health error:", error);
    return { status: "error" };
  }
}
