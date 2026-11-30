// acheron: every coin pays the ferryman. Coins launch on Meteora (Dynamic Bonding Curve) paired with $ACHERON, straight from Phantom
// (window.AcheronLaunch, assets/acheron.js). Fees are taken in $ACHERON: after Meteora's fifth, half goes to the coin's creator and half
// is the toll, owed to the incinerator address (no key), so it stays locked in the pool forever.
;(() => {
  const $ = (id) => document.getElementById(id), C = window.ACHERON || {}, A = window.AcheronLaunch
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '')
  const toast = (t) => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 1900) }
  const copy = async (t, what) => { try { await navigator.clipboard.writeText(t); toast(what + ' copied') } catch { prompt('Copy:', t) } }
  const say = (t, bad) => { $('msg').textContent = t || ''; $('msg').classList.toggle('bad', !!bad) }
  const num = (n, d = 0) => (n == null || !isFinite(n) ? '–' : n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : n.toLocaleString('en-US', { maximumFractionDigits: d }))
  const usd = (n) => (n == null || !isFinite(n) ? '' : '$' + (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : n.toFixed(n < 10 ? 2 : 0)))
  // every coin's curve, in $ACHERON: starts at a 2M $ACHERON market cap and graduates at 200M (about 18.2M $ACHERON in the curve)
  const START_AT = 2_000_000, GRADUATE_AT = 200_000_000, LAUNCH_SOL = 0.02, TOLL = '1nc1nerator11111111111111111111111111111111'
  const THRESHOLD = Number(A.rules({ startAt: START_AT, graduateAt: GRADUATE_AT, feeBps: 100 }).migrationQuoteThreshold.toString()) / 1e6

  if (C.x) { $('xl').href = C.x; $('xl').hidden = false }
  if (C.ca) { $('ca').hidden = false; $('caT').textContent = C.ca; $('ca').onclick = () => copy(C.ca, 'CA') }

  // ------------------------------------------------------------ $ACHERON itself: live on chain yet? price, pool
  const R = { live: false, pool: C.pool || '', price: null, mc: null }
  async function readRoot() {
    if (!C.ca) return
    try { R.live = !!(await A.conn().getAccountInfo(new A.PublicKey(C.ca))) } catch {}
    try {
      const j = await (await fetch('https://api.dexscreener.com/token-pairs/v1/solana/' + C.ca)).json(), list = Array.isArray(j) ? j : []
      const own = list.filter((p) => p.baseToken?.address === C.ca).sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0]
      if (own) { R.price = +own.priceUsd || null; R.mc = own.marketCap || own.fdv || null; if (!R.pool && /meteora/i.test(own.dexId) && (own.labels || []).some((l) => /dbc/i.test(l))) R.pool = own.pairAddress }
      R.pairs = list.filter((p) => p.quoteToken?.address === C.ca)
    } catch {}
    $('gate').hidden = R.live; if (!owner) $('go').textContent = R.live ? 'Connect Phantom' : 'Opens when $ACHERON is live'
    $('go').disabled = !R.live; summary(); drawTollFact()
  }

  // ------------------------------------------------------------ sheets + intro / panel
  document.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => { $(b.dataset.open).hidden = false; if (b.dataset.open === 'mine') drawMine(); if (b.dataset.open === 'river') drawRiver() }))
  document.querySelectorAll('.sheet').forEach((s) => s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-close]')) s.hidden = true }))
  addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.sheet').forEach((s) => (s.hidden = true)) })
  $('start').onclick = () => { $('intro').hidden = true; $('panel').hidden = false; summary() }
  $('back').onclick = () => { $('panel').hidden = true; $('intro').hidden = false }

  // ------------------------------------------------------------ the form
  let fee = 1, pic = null
  const feeNote = () => { const each = (fee * 0.4).toFixed(1); $('feeNote').textContent = `${fee}% of every trade, taken in $ACHERON. Meteora keeps a fifth. The rest splits in half: ${each}% of volume is yours, ${each}% is the toll, locked forever.` }
  $('fee').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; fee = +b.dataset.v; $('fee').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); feeNote() }
  feeNote()
  $('file').onchange = async () => {
    const f = $('file').files[0]; if (!f) return
    if (!/^image\//.test(f.type)) return say('Pick a png, jpg, webp or gif.', true)
    if (f.type === 'image/gif' && f.size < 1_000_000) pic = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f) })
    else { const bmp = await createImageBitmap(f), side = Math.min(bmp.width, bmp.height), cv = document.createElement('canvas'); cv.width = cv.height = 512; cv.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 512, 512); pic = cv.toDataURL('image/jpeg', 0.9) }
    $('picImg').src = pic; $('picImg').hidden = false; $('picTxt').hidden = true; say('')
  }
  $('sym').addEventListener('input', () => ($('sym').value = $('sym').value.replace(/[^A-Za-z0-9]/g, '').toUpperCase()))

  // ------------------------------------------------------------ Phantom
  let owner = null
  async function connect() { owner = await A.connect(); $('go').textContent = 'Launch on Meteora'; summary(); return owner }

  function summary() {
    const buy = Math.max(0, +$('buy').value || 0), total = +(buy + LAUNCH_SOL).toFixed(4)
    const grad = R.price ? ` (about ${usd(THRESHOLD * R.price)} today)` : ''
    $('sum').innerHTML = `You pay about <b>${total} SOL</b> from ${owner ? 'Phantom <b>' + short(owner) + '</b>' : 'Phantom'} · ${buy > 0 ? 'dev buy ' + buy + ' SOL, turned into $ACHERON first, + ' : ''}≈ ${LAUNCH_SOL} SOL to launch<br>graduates when <b>${num(THRESHOLD)} $ACHERON</b> is in its curve${grad}`
  }
  $('buy').addEventListener('input', summary)

  // ------------------------------------------------------------ the launch
  const KEY = 'acheron-coins'
  const list = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] } }
  const save = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l)) } catch {} }
  const upsert = (c) => { const l = list(), i = l.findIndex((x) => x.mint === c.mint); if (i >= 0) l[i] = { ...l[i], ...c }; else l.unshift(c); save(l); count() }
  const count = () => { const n = list().length; $('mineN').hidden = !n; $('mineN').textContent = n }
  count()
  const steps = (k, s) => { if (!k) return $('steps').querySelectorAll('li').forEach((li) => (li.className = '')); const li = $('steps').querySelector(`[data-k="${k}"]`); if (li) li.className = s }

  function check() {
    if (!pic) return 'Add a picture first.'
    if (!$('name').value.trim()) return 'Give the coin a name.'
    if (!/^[A-Z0-9]{1,10}$/.test($('sym').value.trim())) return 'The ticker is 1 to 10 letters or digits.'
  }
  $('go').onclick = async () => {
    const b = $('go'); if (b.disabled) return
    if (!owner) { try { await connect() } catch (e) { say(String(e.message || e), true) } return }
    const bad = check(); if (bad) return say(bad, true)
    b.disabled = true; steps(); $('done').hidden = true; let cur = 'pic'
    const buy = Math.max(0, +$('buy').value || 0), mintKeypair = A.Keypair.generate(), name = $('name').value.trim(), symbol = $('sym').value.trim()
    const nice = (t) => {
      if (/approve your buy/.test(t)) { steps('pic', 'ok'); cur = 'quote'; steps('quote', 'run') }
      if (/building the launch/.test(t)) { if (cur === 'quote') steps('quote', 'ok'); else { steps('pic', 'ok'); steps('quote', 'ok') } cur = 'launch'; steps('launch', 'run') }
      say(t.charAt(0).toUpperCase() + t.slice(1))
    }
    try {
      steps('pic', 'run')
      const r = await A.launch({ owner, mintKeypair, name, symbol, description: $('desc').value.trim(), image: pic, twitter: $('x').value, website: $('web').value, telegram: $('tg').value, startAt: START_AT, graduateAt: GRADUATE_AT, feeBps: fee * 100, axis: { mint: C.ca, pool: R.pool }, buySol: buy }, nice)
      upsert({ mint: r.mint, pool: r.pool, name, symbol, image: r.image, fee, at: Date.now(), owner }); steps('launch', 'ok'); steps('live', 'ok'); say('')
      $('done').hidden = false
      $('done').innerHTML = `<h3>$${esc(symbol)} crossed.</h3><code>${esc(r.mint)}</code>
        <div class="row"><a href="https://jup.ag/tokens/${esc(r.mint)}" target="_blank" rel="noopener">Trade on Jupiter ↗</a><a href="https://dexscreener.com/solana/${esc(r.mint)}" target="_blank" rel="noopener">DexScreener ↗</a><button id="cpCa">Copy CA</button><button id="toMine">Your crossings</button></div>
        <div class="key"><b>Your fees build up in $ACHERON.</b> Claim them under Your crossings with this same wallet. The toll on every trade is locked in the pool for good.</div>`
      $('cpCa').onclick = () => copy(r.mint, 'CA'); $('toMine').onclick = () => { $('mine').hidden = false; drawMine() }
    } catch (e) {
      steps(cur, 'no'); let m = String(e?.message || e); if (/rejected|denied|cancel/i.test(m)) m = 'Cancelled in the wallet.' + (cur === 'launch' && buy > 0 ? ' Your $ACHERON is still in your wallet: press launch again.' : ' Nothing was sent.')
      say(m.slice(0, 260), true)
    }
    b.disabled = false
  }

  // ------------------------------------------------------------ the river: every coin paired with $ACHERON, and the toll so far
  async function coinsOnChain() {
    if (!C.ca) return []
    const j = R.pairs || []; return j.map((p) => ({ mint: p.baseToken?.address, pool: p.pairAddress, name: p.baseToken?.name, symbol: p.baseToken?.symbol, image: p.info?.imageUrl, mc: p.marketCap || p.fdv, vol: p.volume?.h24 })).filter((x) => x.mint)
  }
  async function tollOf(pools) {
    let sum = 0; const out = {}
    await Promise.all(pools.map(async (pool) => { try { const st = await A.state(pool); const v = Number(st.p.partnerQuoteFee?.toString?.() || 0) / 1e6; out[pool] = { toll: v, st }; sum += v } catch {} }))
    return { sum, out }
  }
  async function drawTollFact() {
    const coins = await coinsOnChain(); if (!coins.length) return
    const t = await tollOf(coins.map((c) => c.pool)); $('tollFact').textContent = num(t.sum) + ' $ACHERON'
  }
  async function drawRiver() {
    const el = $('riverList'); el.innerHTML = '<p class="empty">Reading the river…</p>'
    if (!R.live) { el.innerHTML = '<p class="empty">$ACHERON is not live yet. Coins appear here as they launch.</p>'; return }
    const coins = await coinsOnChain(); if (!coins.length) { el.innerHTML = '<p class="empty">No coins on the river yet. Be the first.</p>'; return }
    const t = await tollOf(coins.map((c) => c.pool)); $('riverSum').textContent = `${coins.length} coin${coins.length > 1 ? 's' : ''} · ${num(t.sum)} $ACHERON locked by the toll`
    el.innerHTML = coins.map((c, i) => { const s = t.out[c.pool]?.st, prog = s ? Math.min(1, s.progress) : 0
      return `<div class="mrow"><img src="${esc(c.image || '/fav.png')}" alt=""><div><b>${esc(c.name || '')}</b> <span class="tk">$${esc(c.symbol || '')}</span>
      <small>${usd(c.mc) || '–'} mc · toll ${num(t.out[c.pool]?.toll || 0)} $ACHERON · ${s?.migrated ? 'graduated' : Math.round(prog * 100) + '% to graduation'}</small></div>
      <div class="r"><div class="acts"><a class="p" href="https://jup.ag/tokens/${esc(c.mint)}" target="_blank" rel="noopener">Trade</a>${s?.full && !s.migrated ? `<button data-g="${i}">Graduate</button>` : ''}</div></div></div>` }).join('')
    el.onclick = async (e) => { const b = e.target.closest('button[data-g]'); if (!b) return; b.disabled = true; try { if (!owner) await connect(); await A.graduate({ owner, pool: coins[+b.dataset.g].pool }); toast('Graduated'); drawRiver() } catch (err) { toast(String(err.message || err).slice(0, 120)); b.disabled = false } }
  }

  // ------------------------------------------------------------ your crossings: coins launched from this browser, fees + claim, graduate
  async function drawMine() {
    const l = list(), el = $('mineList')
    if (!l.length) { el.innerHTML = '<p class="empty">Nothing launched from this browser yet.</p>'; return }
    el.innerHTML = l.map((c, i) => `<div class="mrow"><img src="${esc(c.image || '/fav.png')}" alt=""><div><b>${esc(c.name)}</b> <span class="tk">$${esc(c.symbol)}</span>
      <small><a href="https://dexscreener.com/solana/${esc(c.mint)}" target="_blank" rel="noopener">${short(c.mint)} ↗</a> · creator ${short(c.owner)}</small></div>
      <div class="r"><span class="amtv" id="w${i}">…</span><div class="acts"><button class="p" data-a="claim" data-i="${i}" disabled>Claim</button><button data-a="ca" data-i="${i}">CA</button><button data-a="grad" data-i="${i}" hidden>Graduate</button></div></div></div>`).join('')
    l.forEach(async (c, i) => {
      const w = $('w' + i); try {
        const [f, st] = await Promise.all([A.feesOf(c.pool, c.owner), A.state(c.pool)])
        w.textContent = `${num(f.sol, 2)} $ACHERON fees · ${st.migrated ? 'graduated' : Math.round(Math.min(1, st.progress) * 100) + '% to graduation'}`
        el.querySelector(`[data-a=claim][data-i="${i}"]`).disabled = !(f.sol > 0); el.querySelector(`[data-a=grad][data-i="${i}"]`).hidden = !(st.full && !st.migrated)
      } catch { w.textContent = '–' }
    })
    el.onclick = async (e) => {
      const btn = e.target.closest('button[data-a]'); if (!btn) return; const c = l[+btn.dataset.i]
      if (btn.dataset.a === 'ca') return copy(c.mint, 'CA')
      btn.disabled = true
      try {
        if (!owner) await connect()
        if (owner !== c.owner && btn.dataset.a === 'claim') throw new Error('Connect the wallet that launched it: ' + short(c.owner))
        if (btn.dataset.a === 'claim') { await A.claim({ owner, pool: c.pool }); toast('Claimed') }
        if (btn.dataset.a === 'grad') { await A.graduate({ owner, pool: c.pool }); toast('Graduated') }
        setTimeout(drawMine, 1200)
      } catch (err) { toast(String(err.message || err).slice(0, 120)); btn.disabled = false }
    }
  }

  summary(); readRoot()
})()
