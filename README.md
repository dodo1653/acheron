# acheron

**Launch on Elysium with SOL.**

Connect Phantom. Your SOL crosses to Elysium as HYPE (through [Relay](https://relay.link)) into a fresh wallet made in your browser for that coin, and the coin launches on Montra, Elysium's biggest launchpad, in one transaction with your dev buy. No EVM wallet, no bridge.

Live: https://useacheron.vercel.app

$ACHERON: `ACHERoxpbSytUZemNa34RzUBbgNhSXTAJMraB9VY6YFd`

## How it works

| | |
|---|---|
| Chain | Elysium (Kinetiq's chain for Hyperliquid), chain id 99901, gas in HYPE |
| Crossing | Relay: SOL on Solana → HYPE (or KNTQ / MONTRA) on Elysium, about a second |
| Launch | Montra launcher `0x38d3ef3a06d18fa3286fb5deafe611be725fcd15` |
| Pairs | HYPE, KNTQ (Kinetiq) or MONTRA. On a token pair the dev buy is paid in that token |
| Fees | 1, 2, 3 or 5 % of every trade; Montra keeps 0.4 %, the rest goes to the coin's wallet |
| Custody | none: the coin's wallet is made in your browser and its key is yours |

Every launch is simulated on Elysium before it is sent. "Crossing unseen" (funding through Privacy Rings) is coming.

## Layout

```
site/            the website (static) · app.js = the crossing · assets/elysium.js = the launcher (viem + Relay)
brand/           ticker, banner, preview (brand/mark.html renders them) · src/ = the source engraving
launch/          (local only) X posts
```

Pictures and metadata are stored through dzz's upload route (`/api/r`, a rewrite in `site/vercel.json`).

## Credits

Art: Gustave Doré, *Inferno*, plate 9, "Charon" (1857–67), public domain, via Wikimedia Commons. Type: Instrument Serif (OFL).

Independent. Not affiliated with Montra, Kinetiq, Hyperliquid or Relay. MIT licensed.
