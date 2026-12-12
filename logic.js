// Dompet Kreator — pure logic (browser + Node testable, no deps)
(function (root) {
  "use strict";
  var BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  function isValidSolanaAddress(a) {
    return typeof a === "string" && BASE58.test(a.trim());
  }
  function formatIDR(n) {
    if (!isFinite(n)) return "Rp0";
    return "Rp" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }
  function formatUSD(n) {
    if (!isFinite(n)) return "$0.00";
    return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function formatAmount(n) {
    if (!isFinite(n)) return "0";
    if (Math.abs(n) >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
    if (Math.abs(n) >= 1) return n.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
    return n.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
  }
  // holdings: [{symbol,name,amount,priceIDR,priceUSD,change24h,stable}]
  function computePortfolio(holdings) {
    var rows = (holdings || []).map(function (h) {
      var valueIDR = (h.amount || 0) * (h.priceIDR || 0);
      var valueUSD = (h.amount || 0) * (h.priceUSD || 0);
      var prevIDR = h.change24h != null && h.change24h !== -100
        ? valueIDR / (1 + h.change24h / 100) : valueIDR;
      return Object.assign({}, h, { valueIDR: valueIDR, valueUSD: valueUSD, deltaIDR24h: valueIDR - prevIDR });
    }).sort(function (a, b) { return b.valueIDR - a.valueIDR; });
    var totalIDR = rows.reduce(function (s, r) { return s + r.valueIDR; }, 0);
    var totalUSD = rows.reduce(function (s, r) { return s + r.valueUSD; }, 0);
    var deltaIDR = rows.reduce(function (s, r) { return s + r.deltaIDR24h; }, 0);
    rows.forEach(function (r) { r.sharePct = totalIDR > 0 ? (r.valueIDR / totalIDR) * 100 : 0; });
    var stableIDR = rows.filter(function (r) { return r.stable; })
      .reduce(function (s, r) { return s + r.valueIDR; }, 0);
    return {
      rows: rows, totalIDR: totalIDR, totalUSD: totalUSD, deltaIDR24h: deltaIDR,
      deltaPct24h: totalIDR - deltaIDR > 0 ? (deltaIDR / (totalIDR - deltaIDR)) * 100 : 0,
      stableIDR: stableIDR, volatileIDR: totalIDR - stableIDR,
      stablePct: totalIDR > 0 ? (stableIDR / totalIDR) * 100 : 0
    };
  }
  function goalProgress(totalIDR, targetIDR, usdcPriceIDR) {
    var target = Math.max(0, targetIDR || 0);
    var pct = target > 0 ? Math.min(100, (totalIDR / target) * 100) : 0;
    var sisaIDR = Math.max(0, target - totalIDR);
    return {
      pct: pct, sisaIDR: sisaIDR, tercapai: target > 0 && totalIDR >= target,
      sisaUSDC: usdcPriceIDR > 0 ? sisaIDR / usdcPriceIDR : null
    };
  }
  // Rate-card quote: tarif rupiah -> USDC yang diminta ke brand (buffer opsional)
  function quoteIDRtoUSDC(tarifIDR, usdcPriceIDR, bufferPct) {
    if (!(tarifIDR > 0) || !(usdcPriceIDR > 0)) return null;
    var usdc = (tarifIDR / usdcPriceIDR) * (1 + (bufferPct || 0) / 100);
    return { usdc: usdc, usdcRounded: Math.ceil(usdc * 100) / 100, rateIDR: usdcPriceIDR };
  }
  function invoiceText(opts) {
    // opts: {nama, layanan, tarifIDR, usdc, wallet}
    return [
      "Halo kak, terima kasih sudah percaya 🙏",
      "Layanan: " + opts.layanan,
      "Tarif: " + formatIDR(opts.tarifIDR) + " ≈ " + opts.usdc.toFixed(2) + " USDC (jaringan Solana)",
      "Wallet tujuan: " + opts.wallet,
      "Kurs mengikuti CoinGecko saat invoice ini dibuat. Mohon konfirmasi sebelum transfer ya kak."
    ].join("\n");
  }
  function healthNote(stablePct, totalIDR) {
    if (!(totalIDR > 0)) return "Dompet masih kosong. Mulai dari target kecil dulu, misalnya ring light atau modal konten pertama.";
    if (stablePct >= 70) return "Sebagian besar sudah di stablecoin (uang aman). Nilai rupiahnya relatif tenang untuk target dekat.";
    if (stablePct >= 40) return "Campuran seimbang: ada uang aman, ada yang naik-turun. Cek lagi apakah target terdekat sudah cukup diamankan.";
    return "Sebagian besar masih naik-turun mengikuti pasar. Untuk target yang harus dibayar sebentar lagi, pertimbangkan mengamankan sebagian ke stablecoin. Ini bukan nasihat keuangan.";
  }
  var api = { isValidSolanaAddress: isValidSolanaAddress, formatIDR: formatIDR, formatUSD: formatUSD,
    formatAmount: formatAmount, computePortfolio: computePortfolio, goalProgress: goalProgress,
    quoteIDRtoUSDC: quoteIDRtoUSDC, invoiceText: invoiceText, healthNote: healthNote };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.DompetLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
