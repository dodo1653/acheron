// Elysium launcher for dzz: coins on Montra (the biggest launchpad on Elysium, Kinetiq's chain for Hyperliquid, gas in HYPE).
// Montra's launch contract is public: one transaction makes the coin, a Uniswap v4 pool against HYPE with Montra's hook, puts
// the whole supply in it, runs the dev buy and (optionally) deploys a fee splitter. Read from the chain on 2026-11-30:
//   launch(name, symbol, tokenURI, (image, description, socials[5]), config, supplyInPool, salt, recipients, bps, devBuy, minOut, sig)
//   config 0 / 1 / 2 / 3 = a 1 / 2 / 3 / 5 % fee on every trade (after graduation 1 / 1.1 / 1.3 / 1.8 %); Montra keeps 0.4 %.
//   recipients empty = the creator gets the creator share; address(1) in a split means "the coin itself".
//   hook.claim(poolId, to): only the fee recipient; simulated from the creator it returns what is waiting.
// Bundled by build.mjs into dist/elysium.js (window.ElysiumLaunch). Simulated on mainnet before every send.
import { createPublicClient, http, defineChain, encodeFunctionData, decodeFunctionResult, parseAbi, parseEther, formatEther, toHex, decodeEventLog, isAddress, getAddress } from 'viem'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'
import { Connection, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from '@solana/web3.js'

export const elysium = defineChain({ id: 99901, name: 'Elysium', nativeCurrency: { name: 'HYPE', symbol: 'HYPE', decimals: 18 }, rpcUrls: { default: { http: ['https://rpc.elysium.kinetiq.xyz'] } } })
const RPC = 'https://rpc.elysium.kinetiq.xyz'
export const LAUNCHER = '0x38d3ef3a06d18fa3286fb5deafe611be725fcd15', HOOK = '0x6b1216a40b65c83e9c9e18a562c446697b8cf8ec'
export const TIERS = { 1: 0, 2: 1, 3: 2, 5: 3 }                       // fee % -> Montra config id (paired with HYPE)
// what a coin can be paired with; each pair has its own Montra configs per fee (read from real launches, 2026-11-30)
export const PAIRS = {
  HYPE: { token: null, symbol: 'HYPE', configs: TIERS },
  KNTQ: { token: '0xe45a355d9e9cad2ad85f2d03e3ee3102a036acf0', symbol: 'KNTQ', name: 'Kinetiq', configs: { 1: 406, 2: 407, 3: 408, 5: 414 } },
  MONTRA: { token: '0x063f7cc5339f92a5fd7baf3d22233044fda1f327', symbol: 'MONTRA', name: 'Montra', configs: { 1: 446, 2: 447, 3: 448, 5: 449 } },
}
const erc20 = parseAbi(['function balanceOf(address) view returns (uint256)', 'function allowance(address, address) view returns (uint256)', 'function approve(address, uint256) returns (bool)', 'function transfer(address, uint256) returns (bool)'])
export const tokenBalance = async (token, a = account) => +formatEther(await pub.readContract({ address: token, abi: erc20, functionName: 'balanceOf', args: [a] }))
const COIN_ITSELF = '0x0000000000000000000000000000000000000001'
const abi = parseAbi([
  'function launch((string,string,string,(string,string,(string,string,string,string,string)),uint256,uint256,bytes32,address[],uint16[],uint256,uint256,(uint256,uint8,bytes32,bytes32))) payable returns (address)',
  'function claim(bytes32 poolId, address to) returns (uint256)',
  'function distribute()',
  'event TokenLaunched(address indexed token, address indexed creator, bytes32 indexed poolId, uint256, address, bool, uint256, int24, address, bool, uint256, uint256)',
  'event FeeSplitterDeployed(bytes32 indexed poolId, address indexed splitter, address[] recipients, uint16[] bps)',
])
const pub = createPublicClient({ chain: elysium, transport: http(RPC) })
const eth = () => globalThis.ethereum?.providers?.find?.((p) => p.isRabby || p.isMetaMask) || globalThis.ethereum
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

// ------------------------------------------------------------ wallet: a key kept in this browser (useKey), or any EVM wallet
// that can add a chain (Rabby, MetaMask, OKX). Phantom cannot sign on Elysium, so dzz keeps a launch wallet in the page.
let account = null, local = null
export const newKey = () => generatePrivateKey()
export const addressOf = (pk) => privateKeyToAccount(pk).address
export function useKey(pk) { local = pk ? privateKeyToAccount(pk) : null; account = local ? local.address : null; return account }
// one transaction from whichever wallet is in use: the local key signs and sends through the RPC, an extension sends itself
async function sendTx({ to, data = '0x', value = 0n, gas }) {
  if (!local) return eth().request({ method: 'eth_sendTransaction', params: [{ from: account, to, data, value: toHex(value), ...(gas ? { gas: toHex(gas) } : {}) }] })
  const [nonce, fees] = await Promise.all([pub.getTransactionCount({ address: local.address, blockTag: 'pending' }), pub.estimateFeesPerGas()])
  const g = gas || (await pub.estimateGas({ account: local.address, to, data, value }).then((x) => (x * 13n) / 10n))
  const raw = await local.signTransaction({ chainId: elysium.id, type: 'eip1559', to, data, value, gas: g, nonce, maxFeePerGas: fees.maxFeePerGas * 2n, maxPriorityFeePerGas: fees.maxPriorityFeePerGas })
  return pub.sendRawTransaction({ serializedTransaction: raw })
}
export async function connect() {
  if (local) return account
  const p = eth(); if (!p) throw new Error('no EVM wallet found: install Rabby or MetaMask (Phantom cannot add Elysium)')
  const [a] = await p.request({ method: 'eth_requestAccounts' }); account = getAddress(a)
  const want = toHex(elysium.id)
  if ((await p.request({ method: 'eth_chainId' })) !== want) {
    try { await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: want }] }) }
    catch (e) {
      if (e?.code !== 4902 && !/unrecognized|not added|unknown chain/i.test(e?.message || '')) throw new Error('switch your wallet to Elysium: ' + (e?.message || e))
      await p.request({ method: 'wallet_addEthereumChain', params: [{ chainId: want, chainName: 'Elysium', nativeCurrency: elysium.nativeCurrency, rpcUrls: [RPC], blockExplorerUrls: [] }] })
    }
  }
  return account
}
export const address = () => account
export const balance = async (a = account) => (a ? +formatEther(await pub.getBalance({ address: a })) : null)

// ------------------------------------------------------------ the launch
// launch({ name, symbol, image (data URL) or imageUrl (+ uri), description, twitter, website, telegram, fee: 1|2|3|5, buy: HYPE, split: [{ address, shareBps }], coinBps }, note)
// -> { token, poolId, splitter, hash, image, uri }
export async function launch(o, note = () => {}) {
  if (!account) await connect()
  const P = PAIRS[o.pair || 'HYPE']; if (!P) throw new Error('pair with HYPE, KNTQ or MONTRA')
  const fee = P.configs[o.fee ?? 1]; if (fee == null) throw new Error('the fee is 1, 2, 3 or 5 %')
  const buy = parseEther(String(Math.max(0, +o.buy || 0)))      // in HYPE, or in the quote token on a token pair
  const value = P.token ? 0n : buy                                // a token pair's dev buy is pulled by the launcher, not sent as HYPE
  // fee split: other wallets' shares, plus (optional) a share to the coin itself; the creator keeps the rest
  const others = (o.split || []).filter((x) => x.address).map((x) => { if (!isAddress(x.address)) throw new Error(`${x.address} is not an Elysium (0x…) address`); return { address: getAddress(x.address), bps: Math.round(+x.shareBps) } })
  if (+o.coinBps > 0) others.push({ address: COIN_ITSELF, bps: Math.round(+o.coinBps) })
  const keep = 10000 - others.reduce((v, x) => v + x.bps, 0); if (keep < 0) throw new Error('the fee split adds up to more than 100%')
  const recips = others.length ? [...(keep > 0 ? [account] : []), ...others.map((x) => x.address)] : []
  const bps = others.length ? [...(keep > 0 ? [keep] : []), ...others.map((x) => x.bps)] : []
  const have = await balance(), needHype = +formatEther(value) + (P.token && buy > 0n ? 0.004 : 0.003)
  if (have != null && have < needHype) throw new Error(`not enough HYPE on Elysium: this launch needs about ${needHype.toFixed(4)} HYPE for gas${value > 0n ? ' and the dev buy' : ''}, the wallet has ${have.toFixed(4)}`)
  if (P.token && buy > 0n) {
    const tb = await pub.readContract({ address: P.token, abi: erc20, functionName: 'balanceOf', args: [account] })
    if (tb < buy) throw new Error(`not enough ${P.symbol} for the dev buy: it needs ${formatEther(buy)}, the wallet has ${(+formatEther(tb)).toFixed(4)}`)
    const al = await pub.readContract({ address: P.token, abi: erc20, functionName: 'allowance', args: [account, LAUNCHER] })
    if (al < buy) {                                               // the launcher pulls the dev buy from the wallet: allow it once
      note(local ? `allowing Montra to use ${P.symbol} for the dev buy…` : `approve ${P.symbol} for the dev buy in your wallet`)
      const ah = await sendTx({ to: P.token, data: encodeFunctionData({ abi: erc20, functionName: 'approve', args: [LAUNCHER, buy] }) })
      for (let i = 0; i < 60; i++) { const rc = await pub.getTransactionReceipt({ hash: ah }).catch(() => null); if (rc) { if (rc.status !== 'success') throw new Error('the approval failed on Elysium'); break } await sleep(1000) }
    }
  }

  // the picture: a link already hosted somewhere (o.imageUrl, e.g. a ported coin's own picture) or a data URL saved through /api/r
  let up
  if (o.imageUrl) up = { image: o.imageUrl, uri: o.uri || '' }
  else {
    note('saving the picture and details…')
    const r = await fetch('/api/r?path=upload', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: o.name, symbol: o.symbol, description: o.description, image: o.image, twitter: o.twitter, website: o.website, telegram: o.telegram }) })
    up = await r.json().catch(() => ({})); if (!r.ok || !up.uri) throw new Error(up.error || 'could not save the picture, try again')
  }

  const https = (v) => { v = String(v || '').trim(); return v && !/^https?:\/\//i.test(v) ? 'https://' + v : v }
  const salt = toHex(crypto.getRandomValues(new Uint8Array(32)))
  const args = [[o.name, o.symbol, up.uri, [up.image, String(o.description || '').slice(0, 600), [https(o.telegram), https(o.twitter), '', https(o.website), '']], BigInt(fee), 10n ** 27n, salt, recips, bps, buy, 0n, [0n, 0, '0x' + '0'.repeat(64), '0x' + '0'.repeat(64)]]]
  const data = encodeFunctionData({ abi, functionName: 'launch', args })

  note('checking the launch on Elysium…')
  let token
  try { token = decodeFunctionResult({ abi, functionName: 'launch', data: (await pub.call({ account, to: LAUNCHER, data, value })).data }) }
  catch (e) { throw new Error('the launch would fail on Elysium: ' + (e.shortMessage || e.message || e).split('\n')[0].slice(0, 160)) }
  const gas = await pub.estimateGas({ account, to: LAUNCHER, data, value }).then((g) => (g * 13n) / 10n).catch(() => 6_000_000n)

  note(local ? 'signing the launch…' : 'approve the launch in your wallet')
  const hash = await sendTx({ to: LAUNCHER, data, value, gas })
  note('sending to Elysium…')
  let rc = null
  for (let i = 0; i < 90 && !rc; i++) { rc = await pub.getTransactionReceipt({ hash }).catch(() => null); if (!rc) await sleep(1000) }
  if (!rc) throw new Error(`sent (${hash}) but not confirmed after 90 s; check it on Elysium before launching again`)
  if (rc.status !== 'success') throw new Error(`the launch failed on Elysium (${hash}); nothing was launched`)
  const got = readLaunch(rc); if (got.token) token = got.token
  return { venue: 'elysium', pair: o.pair || 'HYPE', token, mint: token, poolId: got.poolId, splitter: got.splitter, hash, signature: hash, image: up.image, uri: up.uri, creator: got.creator || account }
}

// what a launch transaction made, from Montra's own events (topics, not names):
//   TokenLaunched       0x4961817c…  topics: token, creator, poolId
//   FeeSplitterDeployed 0xd8345b90…  topics: poolId, splitter
const T_LAUNCHED = '0x4961817ce3ab7655aeb0a1693c07f08a5b793c56901461b33bb3753758244c6f', T_SPLITTER = '0xd8345b9038ee26388c6164d1c845c97132c356f1a6abb1e4d1282a1912238779'
const topicAddr = (t) => getAddress('0x' + t.slice(26))
function readLaunch(rc) {
  const out = { token: null, creator: null, poolId: null, splitter: null }
  for (const l of rc.logs || []) {
    if (l.address.toLowerCase() !== LAUNCHER) continue
    if (l.topics[0] === T_LAUNCHED && l.topics.length >= 4) { out.token = topicAddr(l.topics[1]); out.creator = topicAddr(l.topics[2]); out.poolId = l.topics[3] }
    if (l.topics[0] === T_SPLITTER && l.topics.length >= 3) out.splitter = topicAddr(l.topics[2])
  }
  return out
}
// a launch read back from its transaction hash (repairs a launch whose address was not saved)
export async function fromTx(hash) { const rc = await pub.getTransactionReceipt({ hash }); return { ...readLaunch(rc), hash, ok: rc.status === 'success' } }

// ------------------------------------------------------------ creator fees (in HYPE)
// what is waiting for a coin's creator: claim() simulated from the creator (only the fee recipient may claim)
export async function feesOf({ poolId, creator }) {
  try { return +formatEther(decodeFunctionResult({ abi, functionName: 'claim', data: (await pub.call({ account: creator, to: HOOK, data: encodeFunctionData({ abi, functionName: 'claim', args: [poolId, creator] }) })).data })) }
  catch { return 0 }
}
// claim to the connected wallet; a coin with a fee split pays everyone through its splitter (anyone can press it)
export async function claim({ poolId, splitter }, note = () => {}) {
  if (!account) await connect()
  const to = splitter || HOOK, data = splitter ? encodeFunctionData({ abi, functionName: 'distribute' }) : encodeFunctionData({ abi, functionName: 'claim', args: [poolId, account] })
  let amount = 0
  try { const r = await pub.call({ account, to, data }); if (!splitter) amount = +formatEther(decodeFunctionResult({ abi, functionName: 'claim', data: r.data })) }
  catch (e) { throw new Error(splitter ? 'the split could not be paid out: ' + (e.shortMessage || e.message || e).split('\n')[0] : 'only the wallet that launched the coin can claim its fees') }
  if (!splitter && !(amount > 0)) throw new Error('nothing to claim on this coin yet')
  note('approve', amount)
  const hash = await sendTx({ to, data })
  note('sent', hash)
  for (let i = 0; i < 90; i++) { const rc = await pub.getTransactionReceipt({ hash }).catch(() => null); if (rc) { if (rc.status !== 'success') throw new Error('the claim failed on Elysium'); return { hash, amount } } await sleep(1000) }
  throw new Error('the claim has not confirmed after 90 s: ' + hash)
}

// ------------------------------------------------------------ funding: SOL from a Solana wallet (Phantom) -> HYPE on Elysium, through Relay
// fund({ solWallet: the injected Solana wallet, owner: its address, sol, to: the 0x address on Elysium, rpc }, note) -> { hype, requestId }
const RELAY = 'https://api.relay.link', SOLANA_ID = 792703809
export async function fundQuote({ owner, sol, to, currency, out }) {
  const exactOut = out != null && +out > 0
  const r = await fetch(RELAY + '/quote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: owner, originChainId: SOLANA_ID, originCurrency: '11111111111111111111111111111111', destinationChainId: elysium.id, destinationCurrency: currency || '0x0000000000000000000000000000000000000000', recipient: to, tradeType: exactOut ? 'EXACT_OUTPUT' : 'EXACT_INPUT', amount: exactOut ? parseEther(String(out)).toString() : String(Math.round(+sol * 1e9)) }) })
  const j = await r.json(); if (!r.ok || !j.steps) throw new Error('Relay: ' + (j.message || 'no route right now, try again'))
  return { quote: j, hype: +(j.details?.currencyOut?.amountFormatted || 0), out: +(j.details?.currencyOut?.amountFormatted || 0), sol: +(j.details?.currencyIn?.amountFormatted || sol || 0), symbol: j.details?.currencyOut?.currency?.symbol || 'HYPE', usdFee: Object.values(j.fees || {}).reduce((a, f) => a + (+f.amountUsd || 0), 0) }
}
export async function fund({ solWallet, owner, sol, to, currency, out, rpc = 'https://solana-rpc.publicnode.com' }, note = () => {}) {
  note('pricing SOL on Elysium…')
  const q0 = await fundQuote({ owner, sol, to, currency, out }), { quote, hype } = q0; sol = q0.sol; const unit = q0.symbol
  const conn = new Connection(rpc, 'confirmed')
  for (const step of quote.steps) for (const it of step.items) {
    const d = it.data || {}; if (!d.instructions) continue
    const ixs = d.instructions.map((x) => new TransactionInstruction({ programId: new PublicKey(x.programId), keys: x.keys.map((k) => ({ pubkey: new PublicKey(k.pubkey), isSigner: k.isSigner, isWritable: k.isWritable })), data: Buffer.from(x.data, 'hex') }))
    const luts = (await Promise.all((d.addressLookupTableAddresses || []).map((a) => conn.getAddressLookupTable(new PublicKey(a)).then((r) => r.value)))).filter(Boolean)
    const { blockhash } = await conn.getLatestBlockhash()
    const tx = new VersionedTransaction(new TransactionMessage({ payerKey: new PublicKey(owner), recentBlockhash: blockhash, instructions: ixs }).compileToV0Message(luts))
    note(`approve sending ${(+sol).toFixed(4)} SOL in your wallet (it arrives as about ${hype.toFixed(4)} ${unit} on Elysium)`)
    const signed = await solWallet.signTransaction(tx)
    note('sending…')
    const sig = await conn.sendRawTransaction(signed.serialize(), { maxRetries: 3 })
    note(`waiting for the ${unit} to arrive on Elysium…`)
    for (let i = 0; i < 120; i++) {
      await sleep(2000)
      const st = await fetch(RELAY + (it.check?.endpoint || '/intents/status?requestId=' + step.requestId)).then((r) => r.json()).catch(() => ({}))
      if (st.status === 'success') return { hype, out: hype, symbol: unit, sig, requestId: step.requestId }
      if (st.status === 'failure' || st.status === 'refund') throw new Error('Relay could not deliver it (' + st.status + '); the SOL is refunded to your wallet')
    }
    throw new Error('sent (' + sig + ') but the HYPE has not arrived after 4 minutes; check relay.link before sending again')
  }
  throw new Error('Relay returned nothing to sign')
}
// send HYPE out of the wallet in use (everything minus gas when amount is 'all')
export async function send({ to, amount, token }) {
  if (!isAddress(to)) throw new Error('that is not a 0x address')
  if (token) {
    const bal = await pub.readContract({ address: token, abi: erc20, functionName: 'balanceOf', args: [account] }), v = amount === 'all' ? bal : parseEther(String(amount))
    if (!(v > 0n)) throw new Error('nothing to send')
    const hash = await sendTx({ to: token, data: encodeFunctionData({ abi: erc20, functionName: 'transfer', args: [getAddress(to), v] }) })
    for (let i = 0; i < 60; i++) { const rc = await pub.getTransactionReceipt({ hash }).catch(() => null); if (rc) break; await sleep(1000) }
    return { hash, amount: +formatEther(v) }
  }
  let value = amount === 'all' ? null : parseEther(String(amount))
  if (value == null) { const [bal, fees] = await Promise.all([pub.getBalance({ address: account }), pub.estimateFeesPerGas()]); value = bal - 21000n * fees.maxFeePerGas * 2n; if (value <= 0n) throw new Error('nothing to send') }
  const hash = await sendTx({ to: getAddress(to), value, gas: 21000n })
  for (let i = 0; i < 60; i++) { const rc = await pub.getTransactionReceipt({ hash }).catch(() => null); if (rc) return { hash, amount: +formatEther(value) }; await sleep(1000) }
  return { hash, amount: +formatEther(value) }
}

globalThis.ElysiumLaunch = { PAIRS, tokenBalance, fromTx, newKey, addressOf, useKey, fundQuote, fund, send, connect, address, balance, launch, feesOf, claim, TIERS, LAUNCHER, HOOK }
