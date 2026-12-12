"use strict";
const L = window.DompetLogic;
const $ = (id) => document.getElementById(id);
const COLORS = ["#8bc34a", "#ffc857", "#4fc3f7", "#ba68c8", "#ff8a65", "#90a4ae"];
const STABLES = new Set(["USDC", "USDT", "PYUSD", "USDG"]);
const PRESET_GOALS = [
  { name: "💡 Ring light + tripod", targetIDR: 750000 },
  { name: "📱 HP baru buat konten", targetIDR: 4000000 },
  { name: "🎬 Modal konten sebulan", targetIDR: 1500000 },
  { name: "🛟 Dana darurat kreator", targetIDR: 10000000 },
];
// Data CONTOH (berlabel jelas di UI) — harga contoh, bukan klaim harga live.
const DEMO = {
  label: "DATA CONTOH",
  holdings: [
    { symbol: "USDC", name: "USD Coin", amount: 184.5, priceIDR: 18400, priceUSD: 1, change24h: 0.01, stable: true },
    { symbol: "SOL", name: "Solana", amount: 2.35, priceIDR: 1064000, priceUSD: 57.8, change24h: 3.4, stable: false },
    { symbol: "USDT", name: "Tether", amount: 40, priceIDR: 18450, priceUSD: 1.001, change24h: -0.02, stable: true },
  ],
};
let state = { portfolio: null, prices: null, wallet: "", label: "", goals: loadGoals() };

function loadGoals() {
  try { return JSON.parse(localStorage.getItem("dk_goals")) || PRESET_GOALS.slice(); }
  catch { return PRESET_GOALS.slice(); }
}
function setStatus(msg, isError) {
  const el = $("status"); el.textContent = msg; el.classList.toggle("error", !!isError);
}
function apiKey() { return localStorage.getItem("dk_cg_key") || ""; }

// --- CoinGecko: harga publik (tanpa key) atau Pro/Analyst (dengan key) ---
async function fetchPrices() {
  const key = apiKey();
  const qs = "ids=solana,usd-coin,tether&vs_currencies=idr,usd&include_24hr_change=true";
  const url = key
    ? `https://pro-api.coingecko.com/api/v3/simple/price?${qs}`
    : `https://api.coingecko.com/api/v3/simple/price?${qs}`;
  const res = await fetch(url, { headers: key ? { "x-cg-pro-api-key": key } : {} });
  if (!res.ok) throw new Error(`CoinGecko harga: HTTP ${res.status}`);
  const j = await res.json();
  return {
    SOL: { idr: j.solana.idr, usd: j.solana.usd, change24h: j.solana.idr_24h_change },
    USDC: { idr: j["usd-coin"].idr, usd: j["usd-coin"].usd, change24h: j["usd-coin"].idr_24h_change },
    USDT: { idr: j.tether.idr, usd: j.tether.usd, change24h: j.tether.idr_24h_change },
    fetchedAt: new Date(),
  };
}
// --- CoinGecko Analyst: saldo token wallet Solana (butuh key) ---
async function fetchWalletBalancesCG(address) {
  const res = await fetch(
    `https://pro-api.coingecko.com/api/v3/onchain/wallets/${address}/balances?networks=solana`,
    { headers: { "x-cg-pro-api-key": apiKey() } });
  if (!res.ok) throw new Error(`CoinGecko wallet balances: HTTP ${res.status}`);
  const j = await res.json();
  const list = (j.data && j.data.attributes && j.data.attributes.balances) || j.balances || [];
  return list.filter((b) => Number(b.balance) > 0).map((b) => ({
    symbol: (b.symbol || "?").toUpperCase(), name: b.name || b.symbol || "Token",
    amount: Number(b.balance), priceUSD: Number(b.price_usd) || 0,
    change24h: b.price_24h_change_percentage != null ? Number(b.price_24h_change_percentage) : null,
    stable: STABLES.has((b.symbol || "").toUpperCase()),
    valueUSDcg: b.value_usd != null ? Number(b.value_usd) : null,
  }));
}
// --- Solana RPC publik: saldo SOL saja (tanpa key) ---
// Endpoint resmi sering HTTP 403 dari sebagian jaringan/browser, jadi coba
// beberapa RPC publik tanpa key secara berurutan sampai satu berhasil.
const SOLANA_RPCS = [
  "https://solana-rpc.publicnode.com",
  "https://public-solana-mainnet.rpcnode.dev",
  "https://public.rpc.solanavibestation.com",
  "https://rpc.magicblock.app/mainnet",
  "https://api.mainnet-beta.solana.com",
];
async function fetchSolBalance(address) {
  const errors = [];
  for (const rpc of SOLANA_RPCS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(rpc, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBalance", params: [address] }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      if (j.error) throw new Error(j.error.message || "RPC error");
      if (!j.result || typeof j.result.value !== "number") throw new Error("respons tidak valid");
      return j.result.value / 1e9;
    } catch (e) {
      errors.push(`${new URL(rpc).hostname}: ${e.name === "AbortError" ? "timeout" : e.message}`);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error("Solana RPC semua gagal (" + errors.join("; ") + ")");
}

async function loadWallet(address) {
  if (!L.isValidSolanaAddress(address)) {
    setStatus("Alamat tidak valid. Alamat Solana itu 32–44 karakter base58 (tanpa 0, O, I, l). Cek lagi ya.", true);
    return;
  }
  state.wallet = address.trim();
  setStatus("Mengambil harga CoinGecko + saldo wallet…");
  try {
    const prices = await fetchPrices();
    state.prices = prices;
    let holdings, label;
    if (apiKey()) {
      const raw = await fetchWalletBalancesCG(state.wallet);
      const idrPerUsd = prices.USDC.idr / prices.USDC.usd;
      holdings = raw.map((h) => ({ ...h, priceIDR: h.priceUSD * idrPerUsd }));
      label = "LIVE · CoinGecko Analyst";
      if (!holdings.length) setStatus("Wallet terbaca, tapi saldonya kosong / token tidak terdaftar harga. Target tetap bisa direncanakan di bawah.");
    } else {
      const sol = await fetchSolBalance(state.wallet);
      holdings = [{ symbol: "SOL", name: "Solana", amount: sol,
        priceIDR: prices.SOL.idr, priceUSD: prices.SOL.usd, change24h: prices.SOL.change24h, stable: false }];
      label = "LIVE · SOL saja (tanpa key)";
      setStatus("Saldo SOL live terbaca. Token lain (USDC dll) tampil bila key Analyst ditempel di atas — klaim gratis untuk peserta hackathon.");
    }
    render(holdings, label);
    if (apiKey() && holdings.length) setStatus("Berhasil. Data live CoinGecko, " + prices.fetchedAt.toLocaleTimeString("id-ID") + " WIB.");
  } catch (e) {
    setStatus("Gagal ambil data live (" + e.message + "). Coba lagi sebentar, atau pakai Data Contoh untuk lihat tampilannya.", true);
  }
}

function render(holdings, label) {
  state.portfolio = L.computePortfolio(holdings);
  state.label = label;
  const p = state.portfolio;
  $("summary").classList.remove("hidden");
  $("data-label").textContent = label;
  $("total-idr").textContent = L.formatIDR(p.totalIDR);
  $("total-usd").textContent = "≈ " + L.formatUSD(p.totalUSD);
  const d = $("delta-24h");
  d.textContent = (p.deltaIDR24h >= 0 ? "▲ " : "▼ ") + L.formatIDR(Math.abs(p.deltaIDR24h)) +
    " (" + p.deltaPct24h.toFixed(2) + "%) dalam 24 jam";
  d.className = "delta " + (p.deltaIDR24h >= 0 ? "up" : "down");
  $("stable-bar").style.width = p.stablePct.toFixed(1) + "%";
  $("split-text").textContent = `Uang aman (stablecoin) ${L.formatIDR(p.stableIDR)} (${p.stablePct.toFixed(0)}%) · Naik-turun ${L.formatIDR(p.volatileIDR)}`;
  $("health-note").textContent = L.healthNote(p.stablePct, p.totalIDR);
  $("holdings-body").innerHTML = p.rows.map((r) => `<tr>
    <td><b>${r.symbol}</b><br><span class="muted">${r.name}</span></td>
    <td>${L.formatAmount(r.amount)}</td><td>${L.formatIDR(r.priceIDR)}</td>
    <td><b>${L.formatIDR(r.valueIDR)}</b><br><span class="muted">${L.formatUSD(r.valueUSD)}</span></td>
    <td class="${(r.change24h || 0) >= 0 ? "delta up" : "delta down"}">${r.change24h == null ? "—" : r.change24h.toFixed(2) + "%"}</td>
    <td>${r.sharePct.toFixed(1)}%</td></tr>`).join("") ||
    `<tr><td colspan="6" class="muted">Belum ada aset bernilai di wallet ini.</td></tr>`;
  renderDonut(p); renderGoals(); renderHistory(); updateQuote();
}
function renderDonut(p) {
  const svg = $("donut"); let acc = 0; const R = 45, C = 2 * Math.PI * R;
  svg.innerHTML = p.rows.filter((r) => r.sharePct > 0).map((r, i) => {
    const frac = r.sharePct / 100, off = acc; acc += frac;
    return `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${COLORS[i % COLORS.length]}" stroke-width="18"
      stroke-dasharray="${frac * C} ${C}" stroke-dashoffset="${-off * C}" transform="rotate(-90 60 60)"/>`;
  }).join("") || `<circle cx="60" cy="60" r="${R}" fill="none" stroke="#26362c" stroke-width="18"/>`;
  $("legend").innerHTML = p.rows.map((r, i) =>
    `<li><span class="dot" style="background:${COLORS[i % COLORS.length]}"></span>${r.symbol} ${r.sharePct.toFixed(1)}%</li>`).join("");
}
function usdcPriceIDR() {
  if (state.prices) return state.prices.USDC.idr;
  const row = state.portfolio && state.portfolio.rows.find((r) => r.symbol === "USDC");
  return row ? row.priceIDR : 18400; // contoh, hanya sebelum data live dimuat
}
function renderGoals() {
  const total = state.portfolio ? state.portfolio.totalIDR : 0;
  $("goals").innerHTML = state.goals.map((g, i) => {
    const pr = L.goalProgress(total, g.targetIDR, usdcPriceIDR());
    return `<div class="goal ${pr.tercapai ? "done" : ""}">
      <h3>${g.name}</h3><p class="muted">Target ${L.formatIDR(g.targetIDR)}</p>
      <div class="bar"><div class="fill" style="width:${pr.pct.toFixed(1)}%"></div></div>
      <p><b>${pr.pct.toFixed(1)}%</b> ${pr.tercapai ? "🎉 Tercapai!" :
        `· kurang ${L.formatIDR(pr.sisaIDR)}${pr.sisaUSDC ? ` ≈ ${pr.sisaUSDC.toFixed(2)} USDC` : ""}`}</p>
      <button class="btn small ghost" data-del-goal="${i}">Hapus</button></div>`;
  }).join("");
  document.querySelectorAll("[data-del-goal]").forEach((b) => b.onclick = () => {
    state.goals.splice(Number(b.dataset.delGoal), 1);
    localStorage.setItem("dk_goals", JSON.stringify(state.goals)); renderGoals();
  });
}
function snapshots() { try { return JSON.parse(localStorage.getItem("dk_snaps")) || []; } catch { return []; } }
function renderHistory() {
  const snaps = snapshots();
  $("history-box").classList.toggle("hidden", snaps.length < 2);
  if (snaps.length < 2) return;
  const max = Math.max(...snaps.map((s) => s.totalIDR)) * 1.1 || 1;
  const pts = snaps.map((s, i) =>
    `${(i / (snaps.length - 1)) * 580 + 10},${150 - (s.totalIDR / max) * 140}`).join(" ");
  $("history-chart").innerHTML = `<polyline points="${pts}" fill="none" stroke="#8bc34a" stroke-width="3"/>`;
  const first = snaps[0], last = snaps[snaps.length - 1];
  $("history-text").textContent = `${snaps.length} snapshot · dari ${L.formatIDR(first.totalIDR)} (${first.date}) ke ${L.formatIDR(last.totalIDR)} (${last.date}).`;
}
function updateQuote() {
  const tarif = Number($("q-tarif").value), buffer = Number($("q-buffer").value);
  const q = L.quoteIDRtoUSDC(tarif, usdcPriceIDR(), buffer);
  if (!q) { $("quote-result").textContent = "—"; $("invoice").value = ""; return; }
  $("quote-result").textContent = `${L.formatIDR(tarif)} ≈ ${q.usdcRounded.toFixed(2)} USDC`;
  $("quote-rate").textContent = `Kurs acuan 1 USDC = ${L.formatIDR(q.rateIDR)} (CoinGecko${state.prices ? ", live" : ", contoh — muat wallet dulu untuk kurs live"}) + buffer ${buffer}%.`;
  $("invoice").value = L.invoiceText({
    nama: $("q-nama").value, layanan: $("q-layanan").value || "Layanan konten",
    tarifIDR: tarif, usdc: q.usdcRounded, wallet: state.wallet || "(isi alamat wallet Solana kamu)",
  });
}

// --- events ---
$("wallet-form").addEventListener("submit", (e) => { e.preventDefault(); loadWallet($("wallet-input").value); });
$("demo-btn").onclick = () => {
  state.wallet = ""; state.prices = null;
  render(DEMO.holdings, DEMO.label + " — bukan saldo asli");
  setStatus("Mode Data Contoh: angka contoh berlabel jelas untuk demo. Tempel alamat wallet untuk data live.");
};
$("save-key").onclick = () => {
  const k = $("api-key").value.trim();
  if (k) { localStorage.setItem("dk_cg_key", k); $("api-key").value = ""; setStatus("Key tersimpan di browser ini saja. Muat ulang wallet untuk saldo token lengkap."); }
};
$("clear-key").onclick = () => { localStorage.removeItem("dk_cg_key"); setStatus("Key dihapus dari browser ini."); };
$("custom-goal").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("goal-name").value.trim(), amount = Number($("goal-amount").value);
  if (!name || !(amount > 0)) return;
  state.goals.push({ name, targetIDR: amount });
  localStorage.setItem("dk_goals", JSON.stringify(state.goals));
  e.target.reset(); renderGoals();
});
["q-nama", "q-layanan", "q-tarif", "q-buffer"].forEach((id) => $(id).addEventListener("input", updateQuote));
$("copy-invoice").onclick = async () => { await navigator.clipboard.writeText($("invoice").value); setStatus("Invoice tersalin. Tempel ke WhatsApp brand ya."); };
$("snapshot-btn").onclick = () => {
  if (!state.portfolio) return;
  const snaps = snapshots(), today = new Date().toISOString().slice(0, 10);
  const entry = { date: today, totalIDR: Math.round(state.portfolio.totalIDR), label: state.label };
  const idx = snaps.findIndex((s) => s.date === today);
  if (idx >= 0) snaps[idx] = entry; else snaps.push(entry);
  localStorage.setItem("dk_snaps", JSON.stringify(snaps)); renderHistory();
  setStatus("Snapshot hari ini tersimpan di browser ini.");
};
$("export-csv").onclick = () => {
  if (!state.portfolio) return;
  const csv = "symbol,name,amount,price_idr,value_idr,value_usd,change_24h_pct\n" +
    state.portfolio.rows.map((r) => [r.symbol, r.name, r.amount, Math.round(r.priceIDR),
      Math.round(r.valueIDR), r.valueUSD.toFixed(2), r.change24h ?? ""].join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "dompet-kreator.csv"; a.click(); URL.revokeObjectURL(a.href);
};
$("share-btn").onclick = async () => {
  if (!state.portfolio) return;
  const top = state.goals[0];
  const pr = top ? L.goalProgress(state.portfolio.totalIDR, top.targetIDR, usdcPriceIDR()) : null;
  await navigator.clipboard.writeText(
    `Dompet Kreator-ku: ${L.formatIDR(state.portfolio.totalIDR)}${pr ? ` — ${pr.pct.toFixed(0)}% menuju ${top.name}` : ""}. ` +
    `Bayaran USDC di Solana, target tetap rupiah. Data harga oleh CoinGecko. (${state.label})`);
  setStatus("Teks posting tersalin.");
};
renderGoals(); updateQuote();
