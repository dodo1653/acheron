// acheron: launch on Elysium with SOL. Phantom approves one Relay transfer (SOL -> HYPE on Elysium) into a fresh wallet made in
// this browser for the coin; that wallet launches it on Montra (window.ElysiumLaunch, assets/elysium.js) and later claims its fees.
;(() => {
  const $ = (id) => document.getElementById(id), C = window.ACHERON || {}, E = window.ElysiumLaunch
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const short = (a) => (a ? a.slice(0, 6) + '…' + a.slice(-4) : '')
  const toast = (t) => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 1900) }
  const copy = async (t, what) => { try { await navigator.clipboard.writeText(t); toast(what + ' copied') } catch { prompt('Copy:', t) } }
  const say = (t, bad) => { $('msg').textContent = t || ''; $('msg').classList.toggle('bad', !!bad) }
  const GAS_SOL = 0.012, KEEP_HYPE = 0.004      // what crosses on top of the dev buy, and what the wallet keeps for gas and claims

  if (C.x) { $('xl').href = C.x; $('xl').hidden = false }
  if (C.ca) { $('ca').hidden = false; $('caT').textContent = short(C.ca); $('ca').onclick = () => copy(C.ca, 'CA') }

  // ------------------------------------------------------------ sheets + intro / panel
  document.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => { $(b.dataset.open).hidden = false; if (b.dataset.open === 'mine') drawMine() }))
  document.querySelectorAll('.sheet').forEach((s) => s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-close]')) s.hidden = true }))
  addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.sheet').forEach((s) => (s.hidden = true)) })
  $('start').onclick = () => { $('intro').hidden = true; $('panel').hidden = false; summary() }
  $('back').onclick = () => { $('panel').hidden = true; $('intro').hidden = false }

  // ------------------------------------------------------------ the form
  let fee = 1, pic = null, pair = 'HYPE'
  const PAIR_NOTE = { HYPE: 'Priced in HYPE, the gas token of Elysium. Fees are paid in HYPE.', KNTQ: "Priced in KNTQ, Kinetiq's token. Fees are paid in KNTQ. A dev buy crosses as KNTQ (one more approval in Phantom).", MONTRA: "Priced in MONTRA, Montra's own token. Fees are paid in MONTRA. A dev buy crosses as MONTRA (one more approval in Phantom)." }
  const pairNote = () => ($('pairNote').textContent = PAIR_NOTE[pair])
  $('pair').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; pair = b.dataset.v; $('pair').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); pairNote(); summary() }
  pairNote()
  const FEE_AFTER = { 1: 1, 2: 1.1, 3: 1.3, 5: 1.8 }
  const feeNote = () => ($('feeNote').textContent = `${fee}% on every trade, paid in HYPE (${FEE_AFTER[fee]}% after graduation). Montra keeps 0.4%; about ${(fee - 0.4).toFixed(1)}% of volume is yours.`)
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
  const sol = () => window.phantom?.solana || window.solflare || window.backpack || (window.solana?.signTransaction ? window.solana : null)
  let owner = null
  async function connect() {
    const w = sol(); if (!w) throw new Error('No Solana wallet found. Install Phantom (or Solflare / Backpack) and reload.')
    const r = await w.connect(); owner = (r?.publicKey || w.publicKey).toString(); $('go').textContent = 'Cross and launch'; summary(); return owner
  }

  // what crosses: the dev buy plus a little for gas, and roughly what arrives on Elysium
  let qT = 0
  function summary() {
    const buy = Math.max(0, +$('buy').value || 0), total = +(buy + GAS_SOL).toFixed(4)
    $('sum').innerHTML = `You send <b>${total} SOL</b> from ${owner ? 'Phantom <b>' + short(owner) + '</b>' : 'Phantom'} · ${buy > 0 ? 'dev buy ' + buy + ' SOL' + (pair !== 'HYPE' ? ' (crosses as ' + pair + ')' : '') + ' + ' : ''}${GAS_SOL} SOL for gas and claims<br><span id="sumQ">it arrives on Elysium in about a second</span>`
    clearTimeout(qT); qT = setTimeout(async () => { try {
      const who = owner || '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM', to = '0x000000000000000000000000000000000000dEaD', P = E.PAIRS[pair]
      const qh = await E.fundQuote({ owner: who, sol: P.token ? GAS_SOL : total, to }), qt = P.token && buy > 0 ? await E.fundQuote({ owner: who, sol: buy, to, currency: P.token }) : null
      const el = $('sumQ'); if (el) el.innerHTML = `arrives as ≈ <b>${qh.hype.toFixed(4)} HYPE</b>${qt ? ' + ≈ <b>' + qt.out.toFixed(2) + ' ' + pair + '</b>' : ''} on Elysium · crossing fee ≈ $${(qh.usdFee + (qt ? qt.usdFee : 0)).toFixed(2)}`
    } catch {} }, 350)
  }
  $('buy').addEventListener('input', summary)

  // ------------------------------------------------------------ the crossing
  const KEY = 'acheron-crossings'
  const list = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] } }
  const save = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l)) } catch {} }
  const upsert = (c) => { const l = list(), i = l.findIndex((x) => x.address === c.address); if (i >= 0) l[i] = { ...l[i], ...c }; else l.unshift(c); save(l); count() }
  const count = () => { const n = list().filter((c) => c.token).length; $('mineN').hidden = !n; $('mineN').textContent = n }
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
    b.disabled = true; steps(); $('done').hidden = true; let cur = 'pic', crossing = null
    try {
      // 1. the picture
      steps('pic', 'run'); say('Saving the picture…')
      // the picture + metadata go to a permanent file store (dzz's upload route, proxied as /api/r)
      const https = (v) => { v = String(v || '').trim(); return v && !/^https?:\/\//i.test(v) ? 'https://' + v : v }
      const res = await fetch('/api/r?path=upload', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: $('name').value.trim(), symbol: $('sym').value.trim(), description: $('desc').value.trim(), image: pic, twitter: https($('x').value), website: https($('web').value), telegram: https($('tg').value) }) })
      const up = await res.json().catch(() => ({})); if (!up.image) throw new Error(up.error || 'could not save the picture, try again'); up.url = up.image; steps('pic', 'ok')
      // 2. a fresh wallet for this coin, saved before any money moves
      const pk = E.newKey(); crossing = { pk, address: E.addressOf(pk), at: Date.now(), name: $('name').value.trim(), symbol: $('sym').value.trim(), image: up.url, owner }
      upsert(crossing)
      // 3. SOL -> HYPE on Elysium, into that wallet
      cur = 'cross'; steps('cross', 'run')
      const buy = Math.max(0, +$('buy').value || 0), P = E.PAIRS[pair], nice = (t) => say(t.replace('approve sending', 'Approve sending').replace('pricing', 'Pricing').replace('sending…', 'Sending…').replace('waiting', 'Waiting'))
      // HYPE for gas (and the dev buy on a HYPE pair); on a token pair the dev buy crosses as that token, in a second transfer
      await E.fund({ solWallet: sol(), owner, sol: +((P.token ? 0 : buy) + GAS_SOL).toFixed(6), to: crossing.address }, nice)
      if (P.token && buy > 0) await E.fund({ solWallet: sol(), owner, sol: buy, to: crossing.address, currency: P.token }, nice)
      steps('cross', 'ok')
      // 4. the launch, signed by that wallet
      cur = 'launch'; steps('launch', 'run'); say('Launching on Montra…')
      E.useKey(pk); const have = await E.balance(crossing.address)
      const devBuy = buy > 0 ? (P.token ? Math.floor((await E.tokenBalance(P.token, crossing.address)) * 1e6) / 1e6 : Math.max(0, +(have - KEEP_HYPE).toFixed(6))) : 0
      const split = C.treasury && C.treasuryBps > 0 ? [{ address: C.treasury, shareBps: C.treasuryBps }] : []
      const r = await E.launch({ name: crossing.name, symbol: crossing.symbol, imageUrl: up.url, uri: up.uri || '', description: $('desc').value.trim(), twitter: $('x').value, website: $('web').value, telegram: $('tg').value, fee, pair, buy: devBuy, split }, (t) => say(t.replace('signing the launch…', 'Signing the launch…').replace('sending to Elysium…', 'Sending to Elysium…')))
      let token = r.token, pool = r.poolId; if (!token || !pool) { const fx = await E.fromTx(r.hash).catch(() => ({})); token ||= fx.token; pool ||= fx.poolId }
      upsert({ address: crossing.address, token, pool, splitter: r.splitter || '', hash: r.hash, fee, pair }); steps('launch', 'ok'); steps('live', 'ok'); say('')
      $('done').hidden = false
      $('done').innerHTML = `<h3>$${esc(crossing.symbol)} crossed.</h3><code>${esc(token || r.hash)}</code>
        <div class="row"><a href="https://dexscreener.com/elysium/${esc(token)}" target="_blank" rel="noopener">DexScreener ↗</a><button id="cpCa">Copy CA</button><button id="cpKey">Copy wallet key</button><button id="toMine">Your crossings</button></div>
        <div class="key"><b>Copy the wallet key now and keep it safe.</b> The coin was launched from ${esc(short(crossing.address))}, a wallet made in this browser. That key is the only way to claim its fees (in ${esc(pair)}) from anywhere else.</div>`
      $('cpCa').onclick = () => copy(token, 'CA'); $('cpKey').onclick = () => copy(pk, 'Wallet key'); $('toMine').onclick = () => { $('mine').hidden = false; drawMine() }
    } catch (e) {
      steps(cur, 'no'); let m = String(e?.message || e); if (/rejected|denied|cancel/i.test(m)) m = 'Cancelled in the wallet. Nothing was sent.'
      if (crossing && cur !== 'cross' && cur !== 'pic') m += ` · The HYPE is in ${short(crossing.address)} (Your crossings): launch again or send it out.`
      say(m.slice(0, 260), true)
    }
    b.disabled = false
  }

  // ------------------------------------------------------------ your crossings: fees + claim, key, send out
  async function drawMine() {
    const l = list(), el = $('mineList')
    if (!l.length) { el.innerHTML = '<p class="empty">Nothing launched from this browser yet.</p>'; return }
    el.innerHTML = l.map((c, i) => `<div class="mrow"><img src="${esc(c.image || '/fav.png')}" alt=""><div><b>${esc(c.name || 'Unlaunched')}</b> <span style="color:var(--mute);font:12px var(--mono)">${c.symbol ? '$' + esc(c.symbol) : ''}</span>
      <small>${c.token ? `<a href="https://dexscreener.com/elysium/${esc(c.token)}" target="_blank" rel="noopener">${short(c.token)} ↗</a>` : 'not launched'} · wallet ${short(c.address)}</small></div>
      <div class="r"><span class="amtv" id="w${i}">…</span><div class="acts">${c.token ? `<button class="p" data-a="claim" data-i="${i}" disabled>Claim</button>` : ''}<button data-a="key" data-i="${i}">Key</button><button data-a="out" data-i="${i}">Send out</button></div></div></div>`).join('')
    l.forEach(async (c, i) => {
      const w = $('w' + i); try {
        const [bal, fees] = await Promise.all([E.balance(c.address), c.token && c.pool && !c.splitter ? E.feesOf({ poolId: c.pool, creator: c.address }) : 0])
        w.textContent = (c.token ? fees.toFixed(4) + ' ' + (c.pair || 'HYPE') + ' fees · ' : '') + bal.toFixed(4) + ' HYPE held'
        const cb = el.querySelector(`[data-a=claim][data-i="${i}"]`); if (cb) cb.disabled = !(fees > 0) && !c.splitter
      } catch { w.textContent = '–' }
    })
    el.onclick = async (e) => {
      const btn = e.target.closest('button[data-a]'); if (!btn) return; const c = l[+btn.dataset.i]
      if (btn.dataset.a === 'key') return copy(c.pk, 'Wallet key')
      btn.disabled = true
      try {
        E.useKey(c.pk)
        if (btn.dataset.a === 'claim') { const r = await E.claim({ poolId: c.pool, splitter: c.splitter }, () => {}); toast(c.splitter ? 'Paid out' : `Claimed ${r.amount.toFixed(4)} HYPE`) }
        if (btn.dataset.a === 'out') { const to = (prompt('Send all the HYPE in this wallet to which 0x address?') || '').trim(); if (to) { const r = await E.send({ to, amount: 'all' }); toast(`Sent ${r.amount.toFixed(4)} HYPE`) } }
        setTimeout(drawMine, 1200)
      } catch (err) { toast(String(err.message || err).slice(0, 120)) }
      btn.disabled = false
    }
  }
})()
