import json
import os
from datetime import datetime, timezone

import feedparser
import requests
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

FEEDS = [
    "https://cointelegraph.com/rss",
    "https://www.coindesk.com/arc/outboundfeeds/rss/",
    "https://cryptoslate.com/feed/",
    "https://decrypt.co/feed",
]
KEYWORDS = ("bitcoin", "btc")

_analyzer = SentimentIntensityAnalyzer()


def fetch_fear_greed():
    try:
        r = requests.get("https://api.alternative.me/fng/?limit=1", timeout=10)
        data = r.json()["data"][0]
        return int(data["value"]), data["value_classification"]
    except Exception as e:
        print(f"Fear&Greed error: {e}")
        return 50, "Neutral"


def fetch_news_sentiment(max_articles=40):
    scores = []
    headlines = []
    for url in FEEDS:
        try:
            resp = requests.get(url, timeout=10)
            feed = feedparser.parse(resp.content)
        except Exception as e:
            print(f"RSS error ({url}): {e}")
            continue
        for entry in feed.entries[:15]:
            title = entry.get("title", "")
            if not any(k in title.lower() for k in KEYWORDS):
                continue
            score = _analyzer.polarity_scores(title)["compound"]
            scores.append(score)
            headlines.append(title)
            if len(scores) >= max_articles:
                break
    avg = sum(scores) / len(scores) if scores else 0.0
    return {"score": avg, "n_articles": len(scores), "headlines": headlines[:5]}


def build_mood():
    fng_value, fng_label = fetch_fear_greed()
    news = fetch_news_sentiment()
    return {
        "fng_value": fng_value,
        "fng_label": fng_label,
        "news_score": news["score"],
        "news_n": news["n_articles"],
        "news_headlines": news["headlines"],
        "fetched_at": datetime.now(timezone.utc).isoformat(),
    }


def get_mood(cache_path, ttl_seconds):
    """Lee el mood cacheado en disco; si no existe o expiró (TTL), lo
    refresca y lo persiste. El cache vive en archivo (no en memoria) porque
    este es un script one-shot invocado una vez por ciclo, sin proceso
    persistente entre invocaciones. Devuelve (mood, refreshed_bool)."""
    cached = None
    if os.path.exists(cache_path):
        try:
            with open(cache_path, encoding="utf-8") as f:
                cached = json.load(f)
        except (json.JSONDecodeError, OSError):
            cached = None

    if cached is not None:
        fetched_at = datetime.fromisoformat(cached["fetched_at"])
        age = (datetime.now(timezone.utc) - fetched_at).total_seconds()
        if age <= ttl_seconds:
            return cached, False

    mood = build_mood()
    os.makedirs(os.path.dirname(cache_path), exist_ok=True)
    with open(cache_path, "w", encoding="utf-8") as f:
        json.dump(mood, f, ensure_ascii=False, indent=2)
    return mood, True
