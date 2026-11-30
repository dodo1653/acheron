# acheron

**Every coin pays the ferryman.**

Launch a coin on Meteora, paired with $ACHERON. Every trade on it, up or down, alive or dead, pays a toll in $ACHERON, and the toll is locked away forever.

Live: https://useacheron.vercel.app

$ACHERON: `ACHERx7HN56GcVj7k5npwNaxFRMh5U2Bq2emRq5wvuw4`

## The lore

Thousands of coins are born on Solana every day, and most die on the bank within hours. A coin paired with SOL dies and leaves nothing behind. In the myth, the dead paid one obol to cross the river Acheron. Here every coin pays its obol in $ACHERON: a pump pays it, a rug pays it, a coin nobody remembers pays it on its last sell. More coins, more trades, more deaths: less $ACHERON.

## How it works

| | |
|---|---|
| Launchpad | Meteora Dynamic Bonding Curve (`dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN`), launched from the creator's own wallet |
| Quote | every coin is priced in $ACHERON; buyers pay SOL, which becomes $ACHERON on the way in |
| Fee | 1, 2, 3 or 5 % of every trade, taken in $ACHERON. Meteora keeps 20 %; the rest splits 50 / 50 |
| Creator | 50 % of the fee after Meteora's cut, claimable any time |
| The toll | the other 50 %: each coin's config names `1nc1nerator11111111111111111111111111111111` as its partner fee claimer. Nobody holds that key, so the toll stays locked in the pool forever |
| Curve | starts at a 2M $ACHERON market cap, graduates at 200M (about 18.2M $ACHERON in the curve) to a DAMM v2 pool with locked liquidity. Meteora's keeper only graduates SOL / USDC pairs, so anyone can press Graduate |
| Custody | none |

## Layout

```
site/            the website (static) · app.js = the launch, the river, your crossings · assets/acheron.js = the engine (Meteora DBC SDK + Jupiter)
brand/           ticker, banner, preview (brand/mark.html renders them) · src/ = the source engraving
```

Pictures and metadata are stored through dzz's upload route (`/api/r`, a rewrite in `site/vercel.json`).

## Credits

Art: Gustave Doré, *Inferno*, plate 9, "Charon" (1857–67), public domain, via Wikimedia Commons. Type: Instrument Serif (OFL).

Independent. Not affiliated with Meteora or Jupiter. MIT licensed.
