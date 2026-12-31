// Mismas fuentes que services/mood_service.py (Fear&Greed + VADER sobre 4 feeds RSS),
// pedidas directo desde el teléfono y cacheadas en localStorage (en vez de un archivo)
// con el mismo TTL (MOOD_REFRESH_SECONDS) — releer noticias en cada consulta no tiene
// sentido para un ciclo de 5 minutos.
const FEEDS = [
  "https://cointelegraph.com/rss",
  "https://www.coindesk.com/arc/outboundfeeds/rss/",
  "https://cryptoslate.com/feed/",
  "https://decrypt.co/feed",
];
const KEYWORDS = ["bitcoin", "btc"];
const MOOD_CACHE_KEY = "btc-advisor.moodCache";

async function fetchFearGreed() {
  try {
    const data = await httpGet("https://api.alternative.me/fng/?limit=1", 10000);
    const entry = (typeof data === "string" ? JSON.parse(data) : data).data[0];
    return { value: parseInt(entry.value, 10), label: entry.value_classification };
  } catch (e) {
    console.error("Fear&Greed error", e);
    return { value: 50, label: "Neutral" };
  }
}

async function fetchNewsSentiment(maxArticles = 40) {
  const analyzer = window.SentimentIntensityAnalyzer;
  const scores = [];
  const headlines = [];

  for (const url of FEEDS) {
    if (scores.length >= maxArticles) break;
    try {
      const xmlText = await httpGet(url, 10000);
      const doc = new DOMParser().parseFromString(
        typeof xmlText === "string" ? xmlText : "",
        "text/xml"
      );
      const items = Array.from(doc.querySelectorAll("item")).slice(0, 15);
      for (const item of items) {
        const titleNode = item.querySelector("title");
        const title = titleNode ? titleNode.textContent : "";
        const lower = title.toLowerCase();
        if (!KEYWORDS.some((k) => lower.includes(k))) continue;
        const score = analyzer.polarity_scores(title).compound;
        scores.push(score);
        headlines.push(title);
        if (scores.length >= maxArticles) break;
      }
    } catch (e) {
      console.error(`RSS error (${url})`, e);
    }
  }

  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  return { score: avg, n_articles: scores.length, headlines: headlines.slice(0, 5) };
}

async function buildMood() {
  const fng = await fetchFearGreed();
  const news = await fetchNewsSentiment();
  return {
    fng_value: fng.value,
    fng_label: fng.label,
    news_score: news.score,
    news_n: news.n_articles,
    news_headlines: news.headlines,
    fetched_at: new Date().toISOString(),
  };
}

async function getMood(ttlSeconds) {
  let cached = null;
  try {
    cached = JSON.parse(localStorage.getItem(MOOD_CACHE_KEY) || "null");
  } catch (e) {
    cached = null;
  }

  if (cached) {
    const age = (Date.now() - new Date(cached.fetched_at).getTime()) / 1000;
    if (age <= ttlSeconds) return { mood: cached, refreshed: false };
  }

  const mood = await buildMood();
  localStorage.setItem(MOOD_CACHE_KEY, JSON.stringify(mood));
  return { mood, refreshed: true };
}
