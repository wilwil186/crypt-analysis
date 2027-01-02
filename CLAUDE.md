# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

This repo holds three unrelated projects:

1. **`crypto_analysis.ipynb`** (repo root) — a single Jupyter notebook that runs an end-to-end quantitative analysis of the top-20 crypto market and produces a **monthly DCA investment alert** — the only visible output. No app, no test suite, no package. Code, comments, and output are in Spanish; keep new code in Spanish to match. This is the primary project and the rest of this file (up to `ollama-trader/`, below) documents it.
2. **`ollama-trader/`** — a separate full-stack MVP (FastAPI + React) that gets a local Ollama LLM to generate BUY/SELL/HOLD signals from Binance technical indicators. See [ollama-trader](#ollama-trader) below. It does not share code, data, or config with the notebook.
3. **`btc-advisor/`** — a one-shot Python CLI script (`advise.py`), not a server or bot: on each run it analyses BTC/USDC on 5-min candles plus market mood (Fear&Greed + news sentiment) and prints a BUY/SELL/HOLD verdict with confidence, reasoning, and (for BUY) code-computed stop-loss/take-profit levels. No dashboard, no HTML, no simulated portfolio — it's meant to be invoked repeatedly by Claude Code itself (e.g. on a ~5-min wakeup loop) and the output relayed to the user in chat as trading advice for a human to act on manually. See [btc-advisor](#btc-advisor) below.

**"La página web" means <https://wilwil186.github.io/btc-advisor/>.** When the user asks to update "la
página web" / "la web", that is the page they mean, not a local server. It lives in another repo,
`~/Documentos/wilwil186.github.io` (folder `btc-advisor/`), and GitHub Pages publishes its `main` branch.
It is a port of `btc-advisor/mobile-app/www/`, not a copy: keep its own APK link in the header, footer,
and `mood.js`/`http.js`/`signal.js` (no news, because of CORS). `styles.css` is identical in both (the look
comes from the TutorIA page; the layout uses the full window width), and `www/donar.js` is a copy of the
site's root `donar.js`: change both sides together. After
changing any JS or CSS, change the `?v=` in its `index.html`, and check the live page after pushing.

There is no test suite, linter or CI anywhere in the repo; verify changes by running the affected piece.
Each Python project has its own venv: `venv/` (notebook), `btc-advisor/venv/`, `ollama-trader/backend/venv/`.

`.claude/skills/` holds two project-specific skills (`btc-trader`, `btc-timemachine`) plus the vendored
`trader-*` set from day-trader-skill. The `trader-*` skills are for **US equities (Alpaca/NYSE)** and
have nothing to do with this repo's crypto pipelines; they keep their state in a `trader/` folder. For
anything about BTC use the `btc-*` skills.

## Environment & running

- Dependencies live in `venv/` (gitignored). Activate with `source venv/bin/activate`.
- `talib` requires the native TA-Lib C library — **not** pip-installable alone. `install_talib.sh` (uses `sudo apt-get`) builds it from source, then pip-installs `numpy`, `pandas`, `matplotlib`, `plotly`, `mplfinance`, `yfinance`, `TA-Lib` **system-wide** (`--break-system-packages`), not into `venv/`. The `test_talib.py` it mentions at the end does not exist.
- Also required in the venv, not covered by the script (the README says otherwise): `prophet`, `scikit-learn`, `scipy`, `riskfolio-lib`, `hmmlearn`, `feedparser`, `vaderSentiment`, `jupyter`.
- Run the notebook **top-to-bottom**. Cells are stateful and order-dependent — never run a later cell in isolation. Headless full run (~10 min):
  ```bash
  source venv/bin/activate
  jupyter nbconvert --to notebook --execute --inplace crypto_analysis.ipynb
  ```
  Don't edit the file while this runs; nbconvert rewrites the whole notebook at the end.
- **Editing the notebook**: with outputs it is ~5.7MB, too big for the Read tool (so NotebookEdit is out too). Edit it with a Python `json` script: find the cell by `id`, set `source` as `splitlines(keepends=True)`, and dump with `ensure_ascii=False, indent=1` plus a trailing newline to keep the git diff clean.
- Live network calls at execution time: CoinGecko (`api.coingecko.com`) for the dynamic universe, Yahoo Finance (`yfinance`) for prices, Alternative.me (`api.alternative.me/fng`) for Fear & Greed, and 4 RSS feeds for news sentiment. All have `try/except` fallbacks to hardcoded defaults — preserve that pattern. RSS feeds must be fetched with `requests` + `timeout` before `feedparser.parse()`: a dead feed otherwise hangs the whole run.

## Notebook architecture (64 cells)

One linear pipeline that **funnels to a single visible recommendation**. Sections §2–12 analyse `PRIMARY` (BTC-USD) in depth (research); §13–14 build + validate the investment engine **silently**; §15 renders the one actionable output. Cell indices below are approximate — the reorg deleted 9 redundant preview cells, so match by cell `id`/content, not by number.

### §1 Setup (cells 01–04)
- **Cell 03** `CONFIGURACIÓN GLOBAL` — defines `PRIMARY`, `INTERVAL`, `PERIOD`, the dynamic universe (`UNIVERSE` ticker→name from CoinGecko top-20, fallback hardcoded), `BUY_TH`/`SELL_TH`, `TARGET_WEIGHT`, `REBAL_THRESHOLD`, palette `COL`. **Everything depends on this cell.**
- **Cell 04** `fetch_fng()` — queries Alternative.me; exposes `FNG_VALUE` (int 0–100) and `FNG_LABEL`. Used by `dca_score()` (penalty −15 when FNG > 80) and `_lineas()` (badge in header).

### §2–6 BTC-USD deep analysis (cells 05–16)
`get_data`, `compute_indicators` (EMA/RSI/MACD/ATR/BB/ADX/SuperTrend etc.), Fibonacci + Volume Profile, support/resistance, candle patterns.

### §7–8 Scoring + backtest (cells 17–21)
Daily technical score, backtesting with fees.

### §9–10 Correlations + predictive models (cells 22–27)
Correlation matrix, Prophet 30-day forecast, GradientBoosting 5-day classifier (AUC typically ~0.45 — treat as weak signal).

### §16 Sentimiento de Noticias (cells 28–29)
`fetch_news_sentiment(tickers)` — reads up to 60 articles from 4 RSS feeds (CoinTelegraph, CoinDesk, CryptoSlate, Decrypt); applies VADER; produces `NEWS_SENTIMENT = {ticker: {score, n_articles, headlines}}`. Third pillar of `dca_score()`.

### §11 Dashboard multi-activo (cells 30–32)
Styled table with score + sentiment column (`_sent_emoji(NEWS_SENTIMENT[tk]['score'])`).

### §12 Conclusiones (cells 33–34)

### §13 Motor DCA (silent engine) — id prefix `dca_cd*`
Core investment engine. **All allocation previews here are silenced** (deleted or display-stripped) so nothing competes with the §15 recommendation.
- **`dca_cd01`** — `MONTHLY_CAPITAL`, `MAX_PER_ASSET`, `TOP_N`, `get_weekly()`. Downloads 5y weekly data into `WK`. **Stale filter**: assets whose last candle is >30 days old are excluded — catches delisted tickers without errors.
- **`dca_cd02`** — `supertrend_signal()`, `lt_features()`, `dca_score(x, ticker)` (3-pillar score 0–100: Tendencia 0–55 + Valor entrada 0–35 + Sentimiento 0–10). Builds `WKI` and `DCA`. Shows the DCA score ranking table (`dca_tbl`) — the one analytical table kept in §13.
- **`regime-code-01`** — `GaussianHMM(n_components=3)` on BTC weekly (ret4w, vol8w, RSIw); exposes `REGIME_NOW` (BULL/NEUTRAL/BEAR). **Guard in `opt_cd05`**: `REGIME_NOW = locals().get('REGIME_NOW', 'NEUTRAL')`.
- **`dca_cd04`** — eligibility filter (price > SMA40, trend_quality ≥ 35); ranks altcoins by MOM26, keeps top-`TOP_N` (BTC/ETH excluded from ranking); HRP-CVaR via `riskfolio_lib.HCPortfolio` → `weights`. Now **silent** (only a one-line print).
- **Deleted in reorg**: allocation donut, entry-zones table, DCA-vs-lump-sum sim, and the two big HTML "Plan DCA" cards. They duplicated the final recommendation.

### §14 Optimización + validación (silent engine) — id prefix `opt_cd*`
`perf_stats`, conviction sleeve (BTC+ETH, nominally 30%), regime/FNG adjustments. Weights are renormalised to 1 afterwards, so the effective conviction share is ~46% in NEUTRAL and 100% in BEAR (trend sleeve suspended). `opt_cd05` builds `final_w`/`conv_w`/`trend_w` (**display silenced**). Kept **visible as evidence**: risk metrics (`opt_cd02/03`) and the walk-forward backtest (`opt_cd07/08`, `weights_at(t, mode)` with modes `btc`/`equal`/`conviction`/`hrp`/`strategy`). These are validation, not recommendations. Note that mode `strategy` weights the trend sleeve by MOM26 and ignores HRP, `TOP_N`, regime, FNG and `ACCIÓN_FINAL`, so it does **not** validate the live allocation as built.

### §15 TU RECOMENDACIÓN DEL MES — THE PRODUCT — id prefix `al_cd*`, `nt_cd02`
- **`al_cd02`** — `final_w2` (base plan weights = conviction + trend) and `sleeve_of(tk)`. **Silent** (the base allocation is an engine input, never shown).
- **`al_cd04/05`** — strategy-comparison backtest (evidence). The old "sleeve de oro" markdown is vestigial — there is no gold in the crypto universe; markdown was relabeled to drop it.
- **`al_cd07`** — **`sell_score(tk)`** defined HERE first (needed before `monthly_alert` runs). Defines `APORTE_MULT` (see below) and **`monthly_alert(plan_weights)`** which:
  1. Classifies every universe asset by zone (EUFORIA / PULLBACK / OPORTUNIDAD / NORMAL / FUERA)
  2. Calls `sell_score(tk)` → `SELL_SCORE` column
  3. Applies **7-rule ACCIÓN_FINAL cascade** (see below) → `ACCIÓN_FINAL` column
  4. `Aporte base` = `final_w2` weight × capital; `Aporte ajustado` = base × `APORTE_MULT[acción]`, capped at `MAX_PER_ASSET × capital`
  5. Returns `alert` DataFrame — **source of truth for §15 and §17**
  Then builds the **two plans**: `PLAN_PRUDENTE`/`CASH_PRUDENTE` (deploy only what signals justify, hold the rest as cash; rescaled down if adjusted total > capital) and `PLAN_TODO`/`CASH_TODO` (redeploy the freed cash into the top-3 external 🔵/🟢 buy signals, proportional to DCA Score, per-asset capped).
- **`nt_cd02`** — `_lineas()` — the **only visible output of the notebook**. Single scannable panel: `▎ PLAN RECOMENDADO — prudente` (COMPRA AHORA + 💵 efectivo a guardar) · `▎ SI PREFIERES DESPLEGAR TODO` (freed cash → best buys) · `▎ 👀 EN OBSERVACIÓN` (top-6 weak candidates) · `▎ ⚫ NO ACUMULAR` (⚫/🔴) · footer "Cómo usarlo".

**`APORTE_MULT`** (in `al_cd07`) — makes deployed dollars coherent with the signal:
`🔴 REDUCIR/SALIR`→×0 · `⚫ PAUSAR`→×0 · `🟠 REDUCIR PARCIAL`→×0.5 · `🟡 NORMAL`→×1.0 · `🟢 SOBREPONDERAR`→×1.25 · `🔵 DOBLAR`→×1.5 (capped `MAX_PER_ASSET`).

### §17 Señales de Venta (`sell-code-01`) — secondary detail table
- Redefines `sell_score(tk)` (overwrites `al_cd07` definition, no conflict). Builds `sell_tbl` with `Zona DCA` and `Acción` **imported from `alert['ACCIÓN_FINAL']`** (never recalculated). Now **displays** a styled sell-signals/rebalance table (SELL_SCORE + technical signal + hypothetical 52w equal-weight deviation vs `TARGET_WEIGHT`) as a secondary detail view under the main recommendation. `_classify()` kept as fallback.

### §18 Órdenes OCO (`oco-md-01`, `oco-code-01`) — execution detail table
- `oco_levels(tk)` computes OCO order levels for every asset bought this month (`PLAN_TODO`, which ⊇ `PLAN_PRUDENTE`): **TP sell-limit** = price + 2.0×ATRw, trimmed to just under `ATH52` if that resistance sits between +3% and the TP, floor +2%, **ceiling +50%**; **SL stop** = price − 1.5×ATRw, raised to `SMA40×0.97` when that support is closer (classic stop-under-support), always between −2% and −30%; **SL limit** = stop × 0.99. Displays **broker-style HTML cards** (one per asset) that mirror the user's exchange OCO form field-by-field: `TP Limit` · `Activador SL` · `SL Limit` · `Monto` (units = aporte/price) · `Total ≈ al TP` (flags `MIN_TOTAL = 5` USDC minimum), plus a footer with TP/SL % and R:R. Invariant: `tp > price > sl_stop > sl_limit`. This is execution detail (how to place the orders), not a competing allocation — the $ amounts are imported from `PLAN_TODO`.

## ACCIÓN_FINAL — 7 rules (priority order)

```
1. SELL_SCORE > 70                           → 🔴 REDUCIR / SALIR
2. SELL_SCORE > 45                           → 🟠 REDUCIR PARCIAL
3. zona contains '⚫ FUERA'                  → ⚫ PAUSAR DCA
4. zona contains '🔴 EUFORIA'               → 🟠 REDUCIR PARCIAL
5. SELL_SCORE ≤ 45 AND zona '🔵 OPORTUNIDAD' → 🔵 DOBLAR APORTE
6. SELL_SCORE ≤ 45 AND zona '🟢 PULLBACK'    → 🟢 SOBREPONDERAR
7. else                                      → 🟡 APORTE NORMAL
```

Rules 1–2 (sell signals) always override buy zones — no contradictions.

In `monthly_alert()` the `⚫ FUERA` check (price < SMA40, BTC/ETH exempt) must stay **first** in the zone
cascade: PULLBACK and OPORTUNIDAD also match prices below SMA40, and when they ran first FUERA was
unreachable and assets without a trend were recommended as buys.

## Key invariants

- `sell_score()` is intentionally defined twice: `al_cd07` (early, for `monthly_alert`) and `sell-code-01` (§17, overwrites). Do not collapse into one — the ordering dependency is load-bearing.
- `ACCIÓN_FINAL` in `alert` is the single source of truth. §17's `sell_tbl['Acción']` must import from `alert`, never recalculate independently.
- **`Aporte ajustado` must stay coherent with `ACCIÓN_FINAL`** via `APORTE_MULT`. Never show a "reduce" action next to a full contribution again — that contradiction was the whole point of the reorg.
- `PLAN_PRUDENTE` + `CASH_PRUDENTE` must sum to `MONTHLY_CAPITAL`; `PLAN_TODO` = prudente + freed cash into external buys. Both are built in `al_cd07` and only rendered in `nt_cd02`.
- Stale filter threshold is 30 days (`dca_cd01`). If a ticker's last candle > 30 days old, it's excluded from `WK`, `WKI`, `DCA`, and therefore the alert.
- **`nt_cd02` (`_lineas()`) is the primary product output** (the buy recommendation). Other visible cells are supporting, not competing: `dca_cd02` (score ranking), `regime-code-01`, validation backtests (`opt_cd02/03`, `opt_cd07/08`, `al_cd04/05`), `sell-code-01` (§17 sell-signals detail table), and `oco-code-01` (§18 OCO execution levels — imports its $ amounts from `PLAN_TODO`, never computes its own allocation). The deleted preview cells were the ones that *duplicated* the recommendation — don't reintroduce a second $-allocation table.

## `_dynamic.py` — notebook patcher (LEGACY / defunct)

Not part of the analysis. It once converted a static universe/config into the dynamic (CoinGecko) version by substring-matching and rewriting cells. **All 4 of its anchors already fail to match the current notebook** (the dynamic universe is baked into the committed cells; params use `MONTHLY_CAPITAL` not the old `WEEKLY_CAPITAL`; the output cell was rewritten). Running `python3 _dynamic.py` today just trips its closing `assert`. Treat it as dead unless you deliberately resurrect it — if you do, rewrite the anchors against the current cells first.

## Conventions

- `*.html` files are gitignored — generated reports, never commit.
- Plotly charts use `template='plotly_dark'` and the `COL` palette.
- Never hardcode credentials — read from `os.environ` with empty-string default.
- No Telegram/email delivery cells in the notebook. The alert is printed to cell output only.
- The notebook is committed with outputs so the alert is visible on GitHub without running it.

## ollama-trader

MVP in `ollama-trader/`: FastAPI backend fetches Binance klines, computes 6 indicators (SMA20/50, RSI14, MACD, Bollinger Bands — `backend/utils/indicators.py`), builds a Spanish-language prompt and asks a local Ollama model for a BUY/SELL/HOLD signal with confidence + reasoning (`backend/services/analysis_service.py`, `ollama_service.py`). Every call to the analysis endpoint persists the resulting signal to SQLite (`backend/database/db.py`). React (Vite + Tailwind + Recharts) frontend polls the backend and renders a chart, indicator cards, and a signal card (`frontend/src/pages/Dashboard.jsx`).

### Running

```bash
# Ollama on the host
ollama serve &
ollama pull qwen2.5:7b        # default model, override with OLLAMA_MODEL

# Backend
cd ollama-trader/backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
python main.py                 # http://localhost:8000

# Frontend (separate terminal)
cd ollama-trader/frontend
npm install
npm run dev                    # http://localhost:5173
```

Or via Docker: `cp .env.example .env && docker compose up --build` (from `ollama-trader/`). The backend container reaches host Ollama via `host.docker.internal` (mapped to `host-gateway` in `docker-compose.yml` for Linux).

### Architecture

- **`backend/config.py`** — `Config` class reads all settings from env vars (`BINANCE_API_KEY/SECRET`, `OLLAMA_URL`, `OLLAMA_MODEL`, `DATABASE_PATH`, `PORT`). No hardcoded credentials; `BinanceService` lazily constructs its client so a key-less instance still works for public endpoints.
- **Request flow**: `GET /api/crypto/{symbol}/analysis?timeframe=` → `BinanceService.get_klines` (last 100 closes) → `AnalysisService.calculate_indicators` → `AnalysisService.generate_signal` (builds prompt, calls `OllamaService.analyze`, parses `SIGNAL:`/`CONFIANZA:`/`RAZON:` lines from the raw LLM text) → `db.save_signal` → JSON response including the raw `closes` array (frontend charts off this, not a separate klines call).
- **`GET /api/signals?limit=`** reads persisted signals back out of SQLite, most recent first. **`GET /api/health`** reports Ollama reachability via `OllamaService.is_available()` (hits `/api/tags`).
- Full endpoint contract + example payloads: `ollama-trader/docs/API.md`. Setup/troubleshooting detail: `ollama-trader/docs/SETUP.md`.
- `ollama-trader/README.md`'s Quick Start section is current; everything below it ("Guía original de desarrollo") is the original step-by-step build plan kept for reference — code snippets there (e.g. `calculate_macd`, the old `qwen2.5` model name without `:7b`) are stale relative to the real implementation and should not be copied from.
- No test suite in this subproject either.

## btc-advisor

`btc-advisor/advise.py` — a one-shot CLI script for BTC/USDC (`SYMBOL`, default `BTCUSDC`) on 5-minute
candles. Run with `cd btc-advisor && source venv/bin/activate && python advise.py` (after
`pip install -r requirements.txt`, Ollama running). Settings come from env vars / `.env`
(`.env.example` lists only some of them; `config.py` is the full list). Each invocation does one analysis and exits —
**there is no server, no dashboard, and no simulated portfolio.** It's designed to be called repeatedly
by Claude Code (e.g. via a ~5-min `ScheduleWakeup` loop) and the printed advice relayed to the user in
chat; the user acts on it manually. This is deliberately not a bot: the human stays in the loop on
every buy/sell decision.

**Primary interface is now two Claude Code skills in `.claude/skills/`: `btc-trader` and
`btc-timemachine`.** They adapt the SKILL.md-packaged architecture of
[jakeschincariol/day-trader-skill](https://github.com/jakeschincariol/day-trader-skill) (equities via
Alpaca) to this project's BTC/Binance stack — `btc-trader` wraps `advise.py` (unchanged underneath),
`btc-timemachine` wraps the new `btc-advisor/timemachine.py` Monte-Carlo bootstrap backtest. See
`btc-advisor/LEGACY.md` for what was ported and why, and for a real hang bug found and fixed in
`mood_service.py` (see below). Its "NO se instaló" section means "not ported to BTC": the original
`trader-*` skills are in fact vendored in `.claude/skills/`.

- **Why 5 min is the floor, not a compute constraint**: a 5-min candle only closes every 5 minutes, so
  polling faster just re-analyses the same candle. Measured end-to-end latency (Binance fetch +
  indicators + Ollama `qwen2.5:7b`) is ~5-45s depending on whether the mood cache needs a refresh —
  comfortably inside the window. Don't "optimize" the interval down; if faster updates are ever wanted,
  the candle `INTERVAL` in `config.py` would need to shrink too (with the tradeoff of noisier signals).
- **Market mood runs first**: `services/mood_service.get_mood(cache_path, ttl_seconds)` — Fear & Greed
  Index (Alternative.me) + VADER sentiment over BTC headlines from the same 4 RSS feeds as the notebook.
  Cached to a JSON file (`data/mood_cache.json`, TTL `MOOD_REFRESH_SECONDS` default 1800s) because this
  is a one-shot process with no long-lived memory between invocations — re-fetching news every 5 min
  would be pointless anyway. **Each feed fetch has an explicit `requests.get(url, timeout=10)` before
  handing the bytes to `feedparser.parse()`** — found by running the whole pipeline live: one feed
  (`cryptoslate.com/feed/`) hung for 7+ minutes because `feedparser.parse(url)` has no timeout of its
  own. Same fix principle as `trader-news/news.py`'s `urlopen(req, timeout=30)` in the skill repo above.
  Don't revert to passing a bare URL into `feedparser.parse()`.
- **Each run**: `BinanceService.get_ohlc` → `services/indicators.compute_all` (EMA9/21, RSI14, MACD,
  Bollinger, ATR14, same formulas as `ollama-trader/backend/utils/indicators.py`) →
  `services/signal_service.technical_score` (deterministic -100..+100: trend + momentum +
  Bollinger-position value) + `mood_adjustment` (-20..+20) → prompt sent to Ollama
  (`services/ollama_service.py`, same client pattern as `ollama-trader`) → parses
  `SIGNAL:`/`CONFIANZA:`/`RAZON:`. **The LLM has the final word on the signal**: the score only
  suggests a bias (logged as `score_bias`), so `signal` can differ from it, and from the Android app,
  which asks a different model. If Ollama fails or times out (90s; common on a cold model) the result
  silently degrades to `HOLD` / 50% / "Sin análisis": that is a failure, not advice.
- **`services/levels.compute_levels`** computes stop-loss/take-profit with code, never asks the LLM for
  price numbers (LLMs aren't reliable at numeric precision) — same principle as `oco_levels()` in the
  notebook. Only computed when `signal == "BUY"`: `stop_loss = price - ATR_SL_MULT*atr`,
  `take_profit = price + ATR_TP_MULT*atr` (defaults 1.5/2.25), plus risk/reward % and R:R, gross and net of fees.
- **`services/risk.py`** — position sizing + PASS/BLOCK risk gate, same pattern as
  `trader-budget`/`trader-risk` in [jakeschincariol/day-trader-skill](https://github.com/jakeschincariol/day-trader-skill).
  `size_position()`: `units = (CAPITAL_USD * RISK_PER_TRADE_PCT) / (price - stop_loss)`, capped at
  `MAX_POSITION_PCT` of capital (then `capped` is true and `max_loss_usd` is the lower, real loss at the
  stop). `evaluate_risk()`
  checks, independently: valid sizing, `MIN_NOTIONAL_USD`, `MAX_POSITION_PCT` of capital,
  `CAPITAL_USD` affordability, `MIN_RR`, and `MAX_TRADES_PER_DAY` (counts `BUY` signals already in
  `advice_log.jsonl` today, UTC — a proxy for "trades", since the script doesn't know which signals
  the user actually acted on). Any failing check blocks the whole gate. Only runs when `levels` is
  non-`None` (i.e. `signal == "BUY"`). Still not a daily *realized* loss limit — see known limitations.
- **`btc-advisor/timemachine.py`** — Monte Carlo bootstrap backtest, adapted from
  `trader-timemachine` in the skill repo above. Downloads `--days` (default 30) of 5m candles via
  `python-binance`'s `get_historical_klines` (paginated automatically), buckets every historical bar
  into one of 288 time-of-day slots (5m × 24h, since BTC trades 24/7 — no NYSE session to anchor on
  like the original), then replays `--replays` (default 10000) random walks of `--horizon` (default 48)
  bars forward from the current entry, drawing each step's OHLC ratios from a historically nearby slot,
  checking stop-before-target each bar (conservative tie-break, same as the original). Reports
  target-first / stop-first / still-open %, a verdict line (target's share of decided outcomes vs. the
  break-even share `1/(1+R)`), average R, and a price percentile band at the horizon. Unlike the
  original, does **not** replay the exact historical rule session-by-session (there's no session to
  replay it on) — bootstrap-only. Directly answers the "No outcome tracking yet" known limitation below,
  for a hypothetical entry — it is not a trade-outcome log of trades actually taken.
- **`btc-advisor/mobile-app/`** — a **standalone** Android app: no backend, no computer, no
  Ollama, no API key. It's a Capacitor project (`www/` is plain HTML/CSS/JS, no build step) whose WebView
  calls Binance/Alternative.me/4 news RSS feeds directly from the phone over HTTPS (via the
  native `CapacitorHttp` core plugin, enabled in `capacitor.config.json`, which bypasses CORS by
  making the request outside the WebView) and ports the whole pipeline to JavaScript:
  `www/js/indicators.js` (EMA/RSI/MACD/Bollinger/ATR, same formulas as `services/indicators.py`),
  `www/js/mood.js` (Fear&Greed + VADER sentiment over the same 4 feeds as `mood_service.py`,
  cached in `localStorage` with the same TTL), `www/js/signal.js` (same deterministic score as
  `signal_service.py`), `www/js/llm.js` (verdict and free-form questions from **Qwen on OVHcloud's
  anonymous tier**, as in the user's TutorIA project: 2 requests/minute per IP and 1000 characters
  per request, so prompts must stay short; the LLM has the final word on the signal, and on failure
  the app falls back to the score and says so), `www/js/timemachine.js` (port of `timemachine.py`,
  generalised to every timeframe; different RNG, so percentages match only up to sampling noise), and `www/js/levels.js`/`risk.js` (same ATR levels and PASS/BLOCK risk gate as
  `levels.py`/`risk.py`, with "trades today" counted from a `localStorage` log instead of
  `data/advice_log.jsonl`). The VADER analyzer is `www/vendor/vaderSentiment.bundle.js` (the
  `vader-sentiment` npm package's bundle, lexicon included, no extra network call). Every ported
  formula was checked number-for-number against its Python counterpart before this was written
  up. See `mobile-app/README.md` for building and installing the `.apk`. **`btc-advisor.apk`** (a
  built debug APK) is committed at the repo root, ready to install via `adb install` — unusual for
  a binary, but requested explicitly; a rebuild must replace it with a new commit, it won't update
  itself. `btc-advisor/api_server.py` (FastAPI wrapper over `advise.run()`) still exists as a
  desktop/CLI alternative with a local Ollama model, but
  the Android app no longer uses or depends on it. Same disclaimers as the rest of btc-advisor
  apply: no orders are placed, nothing runs unattended, decisions stay manual.
  **The app always outputs an OCO** (`www/js/oco.js`): market buy + sell OCO, or a sell OCO over coins
  already held. Never propose Stop Limit entries: the user rejected them explicitly because they mean
  waiting. So levels and gate are computed for every signal, unlike `advise.py` (BUY only), but the app
  only *recommends* buying when signal BUY + gate PASS + Time Machine share ≥ net-of-fees break-even.
  `www/js/entries.js` ("¿Cuándo comprar?") gives two daily-candle buy points: close crossing above SMA50,
  and a 1-ATR zone above the 60-day low once it stops falling. It backtests both live on the pair's full
  history and prints the result. As of 2027-01-01 neither shows an edge on BTC (crossing: n=49, +0.04%;
  dip: n=12, −0.7%), so never drop that line or present these points as proven.
  Pairs: `SYMBOLS` in `config.js` (BTCUSDC, XRPUSDC), with Binance tick/step decimals. `npm run web`
  serves `www/` locally for testing; the public page is a separate port (see the top of this file).
  The app asks for the candle timeframe on every launch (`TIMEFRAMES` in `www/js/config.js`: 5m, 15m,
  30m, 1h, 4h, 1d; deliberately no default). This is app-only: `advise.py` stays at 5m. Score weights and
  thresholds are the 5m ones in every timeframe, uncalibrated for the longer ones.
- Every run appends one JSON record to `data/advice_log.jsonl` (gitignored) — full indicators, mood,
  score breakdown, signal, and levels — for history/backtesting later. No SQLite here, a flat log is
  enough for a stateless advisor.
- No test suite in this subproject either.

- `python timemachine.py [--entry N --stop N --target N] [--json]`; without levels it uses the current
  hypothetical BUY levels. Android build: `npm install && npx cap sync android && cd android &&
  ./gradlew assembleDebug` from `mobile-app/` (JDK 17+, Android SDK). Edit `www/`, never the copy under
  `android/app/src/main/assets/`.
- **Logic is duplicated in Python and JS.** Changes to indicators, score, levels, risk gate, mood or
  defaults in `services/` / `config.py`, or to `timemachine.py`, must be mirrored in `mobile-app/www/js/`.

### Known limitations (most from the first live test run, 2026-08-02, 5 cycles / ~15 min, BTC ranging <0.2%)

- **The gate's R:R is net of fees** (`rr_neto` in `levels.py`/`levels.js`, `FEE_PCT` = 0.1% per side) and
  `MIN_RR` = 1.0 applies to that. Gross R:R is constant (2.25/1.5 = 1.5), so with the defaults the
  check amounts to "stop at least ~0.8% away"; quiet 5m markets will mostly `BLOCK`, by design.
  Slippage is not modelled, and `max_loss_usd` and Time Machine are still before fees.
- **The last candle is still open.** Binance returns the in-progress candle last and both `advise.py`
  and the app use it unfiltered as price and indicator input, so results can change within a candle.

- **No daily realized-loss limit.** `MAX_TRADES_PER_DAY` in `services/risk.py` counts `BUY` signals
  emitted, not trades actually taken or their outcome — a true daily-loss circuit breaker needs outcome
  tracking (next bullet) first.
- **LLM `CONFIANZA` is not calibrated to anything.** It's free-text from the model, not derived from a
  measurable quantity — treat the 0-100 number as flavor text, not a probability. `total_score`'s
  distance from `BUY_TH`/`SELL_TH` is the only grounded signal-strength proxy right now.
- **Single timeframe (5m only), no higher-timeframe confirmation** — more exposed to intra-candle noise
  than to real market structure. A 15m/1h trend filter would cut false positives.
- **No outcome tracking yet** for trades actually taken. `advice_log.jsonl` records every call but
  nothing replays it against actual subsequent price action to check whether a *real* fill's TP or SL
  would've hit first — there's no measured hit-rate for the tool's own track record.
  `btc-advisor/timemachine.py` (above) answers a related but different question — "if I entered now at
  these levels, how often would TP beat SL historically?" — via bootstrap simulation, not by replaying
  what actually happened after past signals. Build real outcome tracking before trusting the tool's
  track record on faith; Time Machine is not a substitute for that.
- First test window was short and one-sided (flat market, one BUY signal, no SELL fired) — not enough
  data to judge accuracy either way.
