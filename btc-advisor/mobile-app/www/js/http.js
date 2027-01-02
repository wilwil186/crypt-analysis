// Pide todo por la API nativa de Capacitor (CapacitorHttp): corre fuera del WebView,
// así que no choca con CORS al llamar a Binance/Alternative.me/los feeds RSS directo
// desde el teléfono. Si no está disponible (p. ej. abriendo www/ en un navegador de
// escritorio para probar), cae a fetch() normal — ahí sí puede toparse con CORS.
async function httpGet(url, timeoutMs = 10000) {
  const http = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorHttp;
  if (http) {
    const res = await http.get({ url, connectTimeout: timeoutMs, readTimeout: timeoutMs });
    return res.data;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    const contentType = res.headers.get("content-type") || "";
    return contentType.includes("json") ? await res.json() : await res.text();
  } finally {
    clearTimeout(timer);
  }
}

// Devuelve también el estado y Retry-After: la IA gratuita contesta 429 al llegar a su límite.
async function httpPost(url, body, timeoutMs = 10000) {
  const headers = { "Content-Type": "application/json" };
  const http = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.CapacitorHttp;
  if (http) {
    const res = await http.post({ url, headers, data: body, connectTimeout: 10000, readTimeout: timeoutMs });
    const key = Object.keys(res.headers || {}).find((k) => k.toLowerCase() === "retry-after");
    return { status: res.status, data: res.data, retryAfter: key ? res.headers[key] : null };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: controller.signal });
    return { status: res.status, data: await res.text(), retryAfter: res.headers.get("retry-after") };
  } finally {
    clearTimeout(timer);
  }
}
