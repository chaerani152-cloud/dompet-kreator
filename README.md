# Dompet Kreator — Creator Wallet in Rupiah

**Bayaran USDC masuk, target tetap rupiah.** A read-only Solana wallet companion for Indonesian
UGC/affiliate creators who get paid in USDC/SOL but think in rupiah: a new phone for content,
a ring light, next month's content budget.

Paste a public Solana address — **no wallet connect, no signing, no seed phrase** — and see:
- Total wallet value in **IDR + USD**, 24h change in rupiah
- "Uang aman vs naik-turun" (stablecoin vs volatile) split with a plain-Indonesian health note
- Holdings table + allocation donut
- **Creator goals** (ring light, phone, content budget, emergency fund + custom) with progress
  and "kurang berapa USDC lagi" (how many more USDC to reach the goal)
- **Rate-card quote tool**: rupiah tariff → USDC amount at the live CoinGecko rate (+ buffer),
  with a copy-paste WhatsApp invoice for brands
- Daily snapshots (localStorage) with a progress chart, CSV export, share text

Built for **Long Tail: CoinGecko API Hackathon on Solana** (Superteam Earn), **Consumer Apps** track.
Built from scratch during the hackathon window (from 1 Dec 2026). AI coding tools were used, as
explicitly allowed by the hackathon.

## Run it (30 seconds, no build, no dependencies)

```bash
git clone <repo-url> && cd dompet-kreator
python3 -m http.server 8000
# open http://localhost:8000
```

Or just open `index.html` in a browser. Click **"Coba Data Contoh"** for a clearly-labelled demo
dataset, or paste any public Solana address for live data.

Tests (pure logic, Node ≥ 18):

```bash
node --test tests/logic.test.js   # 8 tests
```

## How CoinGecko API is used

CoinGecko data is the core of the product — every rupiah figure on screen is derived from it:

1. **Prices (public API, no key):**
   `GET https://api.coingecko.com/api/v3/simple/price?ids=solana,usd-coin,tether&vs_currencies=idr,usd&include_24hr_change=true`
   — SOL/USDC/USDT in IDR and USD with 24h change. IDR is a first-class CoinGecko `vs_currency`,
   which is exactly what makes a rupiah-native creator tool possible.
2. **Wallet balances (Analyst plan key, hackathon complimentary access):**
   `GET https://pro-api.coingecko.com/api/v3/onchain/wallets/{address}/balances?networks=solana`
   with `x-cg-pro-api-key` — top holdings by value with price + 24h change, native SOL included.
   The key is pasted by the user in the UI and stored **only in their browser** (localStorage);
   there is no backend. See `.env.example` — never commit a real key.
3. With a key, prices also switch to the Pro base URL (`pro-api.coingecko.com`) for higher limits.

Fallbacks are honest and labelled: without a key you get live SOL balance + live prices
("LIVE · SOL saja"); demo mode is labelled **DATA CONTOH** everywhere. No fabricated results.

Data provided by [CoinGecko](https://www.coingecko.com) — attribution shown in the app header/footer.

## How Solana is used

- Reads a real Solana wallet: token balances via CoinGecko's onchain wallet endpoint
  (`networks=solana`), or native SOL via public Solana RPC `getBalance`
  (`https://api.mainnet-beta.solana.com`) when no key is present.
- The product exists because creator payouts land on Solana (USDC/SOL); the invoice tool quotes
  payment **on Solana** to the creator's own address.
- Deliberately read-only: no signing, no transactions — safe for crypto newcomers, which is the
  Consumer Apps lens ("could someone new to crypto use it without help?").

## Why this user, why now

Indonesian micro-creators increasingly earn from global brands/platforms in USDC, but their goals
and bills are in rupiah and most wallet apps speak English + USD. Dompet Kreator speaks Indonesian,
thinks in rupiah, and turns a balance into a goal ("78% menuju HP baru, kurang 62 USDC") and a
rate card ("tarif Rp500.000 ≈ 27,2 USDC, ini invoice-nya"). Not a radar, not a screener, not a
trading dashboard.

## Project structure

```
index.html      UI (Bahasa Indonesia)
styles.css      styling, no framework
logic.js        pure logic (portfolio, goals, quotes, formatting) — browser + Node
app.js          CoinGecko/Solana fetching, rendering, snapshots, export
tests/          node --test unit tests for logic.js
docs/           submission draft + 3-minute demo script
```

## Roadmap (not built yet — honest list)

- CoinGecko wallet PnL endpoint → "penghasilan bulan ini" (realised income view)
- Price/goal alerts via Telegram bot
- Multi-wallet (Solana + Base) for creators paid on both
- Shareable goal card image for X/WhatsApp

## Disclaimer

Not financial advice. Rates move; re-confirm before any transfer. Never share your seed phrase
with anyone — this app will never ask for it.
