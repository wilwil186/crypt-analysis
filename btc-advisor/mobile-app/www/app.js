const STORAGE_KEY = "btc-advisor.backendUrl";

const el = (id) => document.getElementById(id);

function getBackendUrl() {
  return (localStorage.getItem(STORAGE_KEY) || "").replace(/\/+$/, "");
}

function setStatus(msg) {
  el("status").textContent = msg;
}

function fmtUsd(n) {
  if (n === null || n === undefined) return "—";
  return "$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function fmtPct(n) {
  if (n === null || n === undefined) return "—";
  return Number(n).toFixed(2) + "%";
}

function renderResult(r) {
  el("symbol-tag").textContent = r.symbol;
  el("result").classList.remove("hidden");

  const badge = el("badge");
  badge.textContent = `${r.signal} (${r.confidence}%)`;
  badge.className = "badge " + r.signal;

  el("price-line").textContent = `${r.symbol}  ${fmtUsd(r.price)}`;
  el("reasoning").textContent = r.reasoning;

  el("s-tech").textContent = r.technical_score.toFixed(1);
  el("s-mood").textContent = r.mood_adjustment.toFixed(1);
  el("s-total").textContent = `${r.total_score.toFixed(1)} (${r.score_bias})`;

  const m = r.mood;
  const tag = r.mood_refreshed ? " [recién actualizado]" : "";
  el("mood-line").textContent =
    `Fear & Greed ${m.fng_value} (${m.fng_label}) · noticias BTC ${m.news_score.toFixed(2)} ` +
    `sobre ${m.news_n} titulares${tag}`;

  const levelsBlock = el("levels-block");
  if (r.levels) {
    levelsBlock.classList.remove("hidden");
    const lv = r.levels;
    el("lv-entry").textContent = fmtUsd(lv.entrada);
    el("lv-sl").textContent = `${fmtUsd(lv.stop_loss)} (-${fmtPct(lv.riesgo_pct)})`;
    el("lv-tp").textContent = `${fmtUsd(lv.take_profit)} (+${fmtPct(lv.recompensa_pct)})`;
    el("lv-rr").textContent = lv.rr_ratio !== null ? lv.rr_ratio.toFixed(2) : "—";

    const sz = r.sizing;
    el("sizing-line").textContent = sz
      ? `Tamaño sugerido: ${sz.units.toFixed(6)} BTC (~${fmtUsd(sz.notional_usd)}) · ` +
        `riesgo máx ${fmtUsd(sz.max_loss_usd)}`
      : "";

    const gate = r.risk_gate;
    const gateStatus = el("gate-status");
    const checksList = el("gate-checks");
    checksList.innerHTML = "";
    if (gate) {
      gateStatus.textContent = gate.status;
      gateStatus.className = gate.status;
      gate.checks.forEach((c) => {
        const li = document.createElement("li");
        li.textContent = `${c.passed ? "✓" : "✗"} ${c.name}: ${c.detail}`;
        checksList.appendChild(li);
      });
    } else {
      gateStatus.textContent = "";
    }
  } else {
    levelsBlock.classList.add("hidden");
  }

  el("timestamp").textContent = new Date(r.timestamp).toLocaleString();
}

async function fetchSignal() {
  const backend = getBackendUrl();
  if (!backend) {
    setStatus("Configurá primero la URL del backend (⚙️ arriba a la derecha).");
    openSettings();
    return;
  }

  setStatus("Consultando señal… puede tardar hasta ~45s (indicadores + mood + Ollama).");
  el("refresh-btn").disabled = true;

  try {
    const res = await fetch(`${backend}/api/signal`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    renderResult(data);
    setStatus("");
  } catch (err) {
    setStatus(
      `No se pudo conectar al backend (${err.message}). Verificá que uvicorn esté corriendo ` +
        `y que el teléfono esté en la misma red Wi-Fi que la computadora.`
    );
  } finally {
    el("refresh-btn").disabled = false;
  }
}

let autoTimer = null;
function toggleAutoRefresh(on) {
  if (autoTimer) clearInterval(autoTimer);
  autoTimer = null;
  if (on) {
    autoTimer = setInterval(fetchSignal, 5 * 60 * 1000);
  }
}

function openSettings() {
  el("backend-url").value = getBackendUrl();
  el("settings").classList.remove("hidden");
}
function closeSettings() {
  el("settings").classList.add("hidden");
}

el("settings-btn").addEventListener("click", openSettings);
el("close-settings").addEventListener("click", closeSettings);
el("save-settings").addEventListener("click", () => {
  const val = el("backend-url").value.trim();
  localStorage.setItem(STORAGE_KEY, val);
  closeSettings();
  setStatus(val ? "URL guardada. Tocá \"Consultar señal\"." : "");
});
el("refresh-btn").addEventListener("click", fetchSignal);
el("auto-refresh").addEventListener("change", (e) => toggleAutoRefresh(e.target.checked));

if (!getBackendUrl()) openSettings();
