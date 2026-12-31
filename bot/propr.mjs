// Propr bot: trades the NASDAQ pair (retest and breakout) on one Propr account. Built Dec 30 2026.
// Reads the same two signal files as the other bots. Each half goes in with its own stop as one all-or-nothing order. No target, out at 3:55 pm New York.
// Propr merges both halves into one position, so the bot keeps its own book of halves by order number. Starts OFF. Only `propr on` lets it send orders.
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { F, signal, nyMin } from "./ftmo.mjs";
export const P = { asset: "xyz:XYZ100", daily: 0.03, max: 0.06, target: 0.1, riskCap: 1, shrink: 4, least: 0.05, room: 0.0025, slip: 1.1, lev: [10, 5, 4, 3] };
const N = Number, usd = (v) => (v < 0 ? "-$" : "$") + Math.abs(Math.round(v)).toLocaleString("en-US"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function ulid(t = Date.now()) { let a = "", x = t; for (let i = 0; i < 10; i++) { a = B32[x % 32] + a; x = Math.floor(x / 32); } for (const b of randomBytes(16)) a += B32[b % 32]; return a; }
const dead = (s) => ["cancelled", "rejected", "expired"].includes(s);

export async function state(api, acct) {
  const [a, ps] = [await api("GET", `/accounts/${acct}`), await api("GET", `/accounts/${acct}/positions?status=open&limit=100`)];
  const iso = N(a.isolatedPositionMargin || 0), pos = (ps.data || []).filter((p) => N(p.quantity) > 0), mine = pos.filter((p) => p.asset === P.asset || p.base === P.asset);
  if (!(N(a.balance) + iso > 0)) throw new Error("the account shows no balance");
  return { cash: N(a.balance) + iso, equity: N(a.balance) + iso + N(a.totalUnrealizedPnl || 0), pos, nq: mine[0] ? { id: mine[0].positionId, d: mine[0].positionSide === "long" ? 1 : -1, q: N(mine[0].quantity), e: N(mine[0].entryPrice) } : null, two: mine.length > 1 };
}
async function since(api, acct, ms) { return ((await api("GET", `/accounts/${acct}/trades?limit=100`)).data || []).filter((t) => Date.parse(t.executedAt) >= ms); }
const net = (L) => L.reduce((s, t) => s + N(t.realizedPnl || 0) - N(t.fee || 0), 0);
/** Dollars left before today's or the total limit if every open stop is hit, and the risk a new half may take. */
export function room({ cash, today, legs, set }) {
  const floor = Math.max((cash - today) * (1 - P.daily), set.size * (1 - P.max)), open = legs.reduce((s, l) => s + Math.min(0, (l.stop - l.e) * l.d * l.q) * P.slip, 0), left = cash + open - floor - set.size * P.room;
  const want = Math.min(set.risk, P.riskCap, (cash + open - set.size * (1 - P.max)) / set.size * 100 / P.shrink), pc = Math.min(want, left / P.slip / set.size * 100);
  return { floor, left, risk: pc >= P.least ? pc / 100 * set.size : 0 };
}
const order = (o) => ({ exchange: "hyperliquid", productType: "perp", asset: P.asset, base: P.asset, quote: "USDC", closePosition: false, ...o });

export async function pass({ now, S, set, api, market, read, save, say, note }) {
  const t = nyMin(now), day = Math.floor(t / 1440), m = t - day * 1440, iso = new Date(day * 864e5).toISOString().slice(0, 10), flat = F.flat, A = `/accounts/${set.acct}`;
  S.did ||= {};
  if (set.mode === "off" && !S.open && !S.pend) return "off";
  const next = () => {
    if (set.mode === "off" || F.shut.includes(iso)) return null;
    for (const [k, L] of Object.entries(F.legs)) { if (S.did[k] === day || m < L.from || m > L.to) continue; let g = null; try { g = signal(read(L.file), t); } catch {} if (g) return { ...g, k }; }
    return null;
  };
  const sig = next(), due = () => S.open && (t >= S.open.day * 1440 + flat || S.open.day !== day), live = (o) => Object.values(o.legs).filter((l) => !l.out), ready = !S.open && !sig && !S.pend && S.ready !== day && m >= F.ready && m < 720;
  const o0 = S.open, bare = o0 && live(o0).some((l) => !l.had);
  if (!sig && !due() && !ready && !S.pend && !(o0 && now - (o0.look || 0) >= (o0.near || bare || Object.values(o0.legs).some((l) => l.out && !l.cl) ? 1 : F.look) * 6e4 - 2e4)) return o0 ? "holding" : "nothing due";
  const lasting = (e) => (due() && (m > flat || S.open.day !== day)) || (sig && (e.refused || t - sig.sig >= F.fresh - 1)) || (S.pend && t - nyMin(S.pend.at) >= 2) || (ready && m >= 568);
  try {
    let b = await state(api, set.acct);
    const utc0 = Math.floor(now / 864e5) * 864e5, tr = await since(api, set.acct, Math.min(utc0, S.open ? S.open.at - 6e4 : Infinity)), today = net(tr.filter((x) => Date.parse(x.executedAt) >= utc0)), goal = set.phase === 1 ? set.size * (1 + P.target) : null, left = () => goal ? (b.cash >= goal ? " Target reached." : ` ${usd(goal - b.cash)} to the target.`) : "";
    S.last = { at: now, balance: b.cash };
    const status = async (id) => ((await api("GET", `${A}/orders?orderId=${encodeURIComponent(id)}`)).data || []).find((x) => x.orderId === id)?.status || null;
    const cancel = async (id) => { if (id) await api("POST", `${A}/orders/${encodeURIComponent(id)}/cancel`).catch(() => 0); };
    const stops = async () => ((await api("GET", `${A}/orders?limit=100`)).data || []).filter((x) => (x.asset === P.asset || x.base === P.asset) && x.type === "stop_market" && ["pending", "open"].includes(x.status));
    /** Close q of our side at market, then look. True when that much is gone. */
    const sell = async (q) => {
      const from = b.nq ? b.nq.q : 0; if (!from) return true;
      const n = Math.min(q, from), d = b.nq.d;
      const err = await api("POST", `${A}/orders`, { orders: [order({ accountId: set.acct, intentId: ulid(now), type: "market", side: d > 0 ? "sell" : "buy", positionSide: d > 0 ? "long" : "short", timeInForce: "IOC", quantity: String(n), reduceOnly: true, closePosition: n >= from })] }).then(() => null, (e) => e.message);
      for (let i = 0; i < 3; i++) { if (i) await wait(1200); b = await state(api, set.acct); if ((b.nq ? b.nq.q : 0) <= from - n + 1e-9) return true; }
      S.why = err || "still open"; return false;
    };
    if (S.pend) {
      // An order went out and the answer was lost. Propr's order list is the truth.
      const w = S.pend, L = (await api("GET", `${A}/orders?limit=100`)).data || [], e = L.find((x) => x.intentId === w.in), s = L.find((x) => x.intentId === w.st);
      if (e && e.status === "filled") { S.open ||= { d: w.d, day: w.day, at: w.at, look: 0, legs: {} }; S.open.legs[w.k] = { d: w.d, q: N(e.cumulativeQuantity || e.quantity), e: N(e.averageFillPrice || w.px), stop: w.stop, sid: s?.orderId || null, had: s && !dead(s.status) ? 1 : 0 }; note(`took over ${w.k} after a lost answer`); await say(`Propr: the ${w.k} trade is on after all. I have it. Nothing to do.`); }
      else { note(`${w.k}: nothing open after a lost answer`); await say(`Propr: the ${w.k} trade did not go through. Nothing is open from it.`); }
      delete S.pend; save();
    }
    if (ready) {
      const want = P.lev[0], c = await api("GET", `${A}/margin-config/${encodeURIComponent(P.asset)}`).catch(() => null);
      if (c && (c.marginMode !== "isolated" || N(c.leverage) !== (S.lev || want)) && set.mode === "on" && !b.nq) for (const v of P.lev) { const ok = await api("PUT", `${A}/margin-config/${encodeURIComponent(c.configId)}`, { exchange: "hyperliquid", asset: P.asset, marginMode: "isolated", leverage: v }).then(() => 1, () => 0); if (ok) { S.lev = v; break; } }
      S.ready = day; save();
      const R = room({ cash: b.cash, today, legs: [], set });
      note(`ready: balance ${usd(b.cash)}, room ${usd(R.left)}, next risk ${usd(R.risk)}, leverage ${S.lev || c?.leverage || "?"}x, mode ${set.mode}`);
      return "ready";
    }
    const result = async () => net((await since(api, set.acct, S.open.at - 6e4).catch(() => tr)).filter((x) => x.asset === P.asset || x.base === P.asset));
    const done = async (word) => { const r = await result(); for (const l of Object.values(S.open.legs)) await cancel(l.sid); delete S.open; save(); note(`day done ${usd(r)}, balance ${usd(b.cash)}`); await say(`Propr: ${word} Result ${usd(r)}. Balance ${usd(b.cash)}.${left()}`); };
    if (S.open) {
      const o = S.open; o.look = now;
      const have = () => b.nq && b.nq.d === o.d ? b.nq.q : 0;
      if (!have()) { for (const l of live(o)) l.out = 1; await done(due() ? "closed for the day." : "the NASDAQ trade is out (its stops, or by hand)."); if (!sig) return "closed"; }
      else {
        for (const [k, l] of Object.entries(o.legs)) {
          if (l.out) continue;
          const st = l.sid ? await status(l.sid) : null;
          if (st === "filled") { l.out = 1; note(`${k} stopped`); if (!due()) await say(`Propr: ${k} hit its stop, about ${usd((l.stop - l.e) * l.d * l.q)}.${live(o).length ? " The other half stays on." : ""}`); continue; }
          if (st && !dead(st)) { l.had = 1; continue; }
          if (l.had) { if (!l.told && !(await stops()).length) { l.told = 1; await say("Propr WARNING: the stop on the NASDAQ trade was taken off. I leave it as you set it. A big move could break Propr's 3% daily limit."); } continue; }
          // Cover only what is really held: an earlier close may have gone through with its answer lost.
          const held = Math.min(l.q, +(have() - live(o).filter((x) => x !== l).reduce((z, x) => z + x.q, 0)).toFixed(6));
          if (held <= 0) { l.out = 1; note(`${k} is already closed`); continue; }
          if (held < l.q) { l.q = held; l.rin = null; }
          // One fixed order number for the repair: sent again after a lost answer, Propr treats it as the same order.
          l.rin ||= ulid(now); save();
          let ok = null;
          for (let i = 0; i < 3 && !ok; i++) {
            if (i) await wait(1000);
            const seen = ((await api("GET", `${A}/orders?limit=100`)).data || []).find((x) => x.intentId === l.rin);
            if (seen) { if (dead(seen.status)) l.rin = ulid(now + i + 1); else { ok = seen.orderId; break; } }
            await api("POST", `${A}/orders`, { orders: [order({ accountId: set.acct, intentId: l.rin, positionId: b.nq.id, type: "stop_market", side: o.d > 0 ? "sell" : "buy", positionSide: o.d > 0 ? "long" : "short", timeInForce: "GTC", quantity: String(l.q), triggerPrice: String(l.stop), reduceOnly: true })] }).then((r) => { const x = r.data?.[0]; if (x && !dead(x.status)) ok = x.orderId; }, (z) => note("stop repair: " + z.message));
          }
          if (ok) { l.sid = ok; l.had = 1; await say("Propr: a trade had no stop, so I put it on. Nothing to do."); }
          else if (await sell(l.q)) { l.out = 1; await say("Propr: a trade had no stop and would not take one, so I closed it."); }
          else if (!l.told) { l.told = 1; await say("Propr: a trade has NO STOP and did not close. I try again every minute. Close it by hand if you can."); }
        }
        // A half that is out must not leave a stop behind: it would close the other half.
        for (const l of Object.values(o.legs)) if (l.out && !l.cl) { const L = (await api("GET", `${A}/orders?limit=100`)).data || [], x = L.filter((y) => (y.orderId === l.sid || (l.rin && y.intentId === l.rin)) && ["pending", "open"].includes(y.status)); let ok = 1; for (const y of x) await api("POST", `${A}/orders/${encodeURIComponent(y.orderId)}/cancel`).catch((z) => { if (!z.refused) ok = 0; }); if (ok) l.cl = 1; }
        if (!live(o).length) { if (!have()) await done("the NASDAQ trade is out."); else { delete S.open; save(); note("what is left on the account is not mine"); } if (!sig) return "closed"; }
        else {
          const win = goal && !due() && b.equity >= goal + set.size * 0.0005; o.near = goal && b.equity >= goal - set.size * 0.015 ? 1 : 0;
          if (due() || win) {
            const ours = live(o).reduce((s, l) => s + l.q, 0);
            if (!(await sell(ours))) { note("close failed: " + S.why); if (!o.warned) { o.warned = 1; await say(`Propr: the NASDAQ trade did not close (${S.why}). I try again every minute. If it's still open in 3 minutes, close it by hand.`); } save(); return "close failed"; }
            for (const l of live(o)) l.out = 1;
            await done(win && b.cash >= goal ? "TARGET REACHED. I closed the trade. Tell your trading coach chat." : "closed for the day.");
            return "closed";
          }
        }
      }
      save();
      if (!sig) return "holding";
    }
    if (!sig) return "checked";
    // ---- an entry
    const skip = async (why, quiet) => { S.did[sig.k] = day; save(); note(`skipped ${sig.k}: ${why}`); if (!quiet) await say(`Propr: ${sig.k} ${sig.d > 0 ? "long" : "short"} not taken, ${why}.`); return "skipped"; };
    if (S.open && S.open.d !== sig.d) return skip("the other half is open the other way");
    if (b.nq && !S.open) return skip("a NASDAQ trade that isn't mine is open");
    if (b.pos.some((p) => p.asset !== P.asset && p.base !== P.asset)) return skip("another trade is open on the account, so I can't be sure of the loss room");
    if (goal && b.cash >= goal) return skip("the target is already reached", 1);
    const q = await market(), px = sig.d > 0 ? q.ask : q.bid;
    if (Math.abs(px / sig.e - 1) > 0.015) return skip(`its price ${px} is too far from the signal's ${sig.e}`);
    const stop = Math.round(px * (1 - sig.d * sig.frac)), dist = (px - stop) * sig.d;
    if (q.ask - q.bid > dist * 0.1) return skip(`the spread is too wide (${(q.ask - q.bid).toFixed(0)} points)`);
    const R = room({ cash: b.cash, today, legs: S.open ? live(S.open) : [], set });
    if (!R.risk) return skip(`only ${usd(Math.max(0, R.left))} of loss room is left`);
    const f = 10 ** q.dec, size = Math.floor(R.risk / dist * f + 1e-9) / f;
    if (!(size > 0)) return skip("too small for this account");
    const side = sig.d > 0 ? "buy" : "sell", ps = sig.d > 0 ? "long" : "short", what = `${sig.k} ${ps} ${size} at about ${px}, stop ${stop}, risk ${usd(size * dist)}`;
    if (set.mode !== "on") { S.did[sig.k] = day; save(); note("PRACTICE, nothing sent: " + what); return "practice"; }
    const IN = ulid(now), ST = ulid(now);
    S.did[sig.k] = day; S.pend = { k: sig.k, d: sig.d, in: IN, st: ST, stop, px, day, at: now }; save();
    // One group: the market entry and its stop. Propr takes both or neither. Inside a group the stop's side is the entry's side.
    const body = { orderGroupId: ulid(now), orders: [order({ accountId: set.acct, intentId: IN, type: "market", side, positionSide: ps, timeInForce: "IOC", quantity: String(size), reduceOnly: false }), order({ accountId: set.acct, intentId: ST, type: "stop_market", side, positionSide: ps, timeInForce: "GTC", quantity: String(size), triggerPrice: String(stop), reduceOnly: true })] };
    let err = null, no = 0, L = null;
    await api("POST", `${A}/orders`, body).catch((e) => { err = e.message; no = e.refused; });
    for (let i = 0; i < 4; i++) { if (i) await wait(1200); try { L = (await api("GET", `${A}/orders?limit=100`)).data || []; const e = L.find((x) => x.intentId === IN); if (e ? ["filled", ...["cancelled", "rejected", "expired"]].includes(e.status) : no) break; } catch (e) { err ||= e.message; } }
    if (!L) { note("entry: lost connection"); await say(`Propr: I sent the ${sig.k} trade but lost the connection before the answer. I check again in a minute.`); return "not filled"; }
    const e = L.find((x) => x.intentId === IN), s = L.find((x) => x.intentId === ST);
    if (!e && !no) { note("entry: not in the list yet"); return "not filled"; }
    delete S.pend;
    if (!e || !(N(e.cumulativeQuantity) > 0 || e.status === "filled")) { save(); note(`entry: ${err || e?.status}`); await say(`Propr: ${sig.k} was not filled (${err || e?.status || "no reason given"}). Nothing is open from it.`); return "not filled"; }
    S.open ||= { d: sig.d, day, at: now, look: now, legs: {} };
    const leg = S.open.legs[sig.k] = { d: sig.d, q: N(e.cumulativeQuantity || e.quantity), e: N(e.averageFillPrice || px), stop, sid: s?.orderId || null, had: s && !dead(s.status) ? 1 : 0 };
    if (!leg.had) S.open.look = 0;
    save();
    note(`ENTERED ${sig.k} ${ps} ${leg.q} at ${leg.e}, stop ${stop}${leg.had ? "" : " MISSING"}, risk ${usd(Math.abs(leg.e - stop) * leg.q)}, fee rate ${e.tradingFeeRate || "?"}, ${t - sig.sig} min after the signal`);
    if (N(e.tradingFeeRate) > 0.0003) await say(`Propr: this trade was charged ${(N(e.tradingFeeRate) * 100).toFixed(3)}% a side, far more than expected. Type propr off and tell your trading coach chat.`);
    return "entered";
  } catch (e) {
    note("error: " + e.message);
    const w = `${day}${due() ? "d" : ""}`;
    if (lasting(e) && S.warn !== w) { S.warn = w; try { save(); } catch {} await say(due() ? `Propr: I can't close the NASDAQ trade (${e.message}). Close it by hand now. I keep trying.` : `Propr bot problem: ${e.message}. No Propr trades until this is fixed.`); }
    return "error";
  }
}

// ---- files, texts and commands
const J = (f, d) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return d; } }, W = (f, v) => { writeFileSync(f + ".new", JSON.stringify(v), { mode: 0o600 }); renameSync(f + ".new", f); };
export function client(key, base) {
  return async (method, path, body) => {
    const go = async () => { const r = await fetch(base + path, { method, headers: { "X-API-Key": key, "User-Agent": "propr-sdk/0.1.0", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000) }); const x = await r.text(); let j = {}; try { j = JSON.parse(x); } catch {} if (!r.ok) throw Object.assign(new Error(`${r.status} ${String(j.message || j.error || j.code || "error").slice(0, 120)}`), { refused: r.status >= 400 && r.status < 500 && r.status !== 429 ? 1 : 0 }); return j; };
    try { return await go(); } catch (e) { if (method !== "GET" || e.refused) throw e; await wait(1500); return go(); } // reads get a second try; an order is never sent twice
  };
}
export async function hyper() { const q = async (b) => (await fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b), signal: AbortSignal.timeout(8000) })).json(); const [k, m] = [await q({ type: "l2Book", coin: P.asset }), await q({ type: "meta", dex: "xyz" })]; return { bid: N(k.levels[0][0].px), ask: N(k.levels[1][0].px), dec: m.universe.find((u) => u.name === P.asset).szDecimals }; }
async function main() {
  const [cmd = "run", a, d] = process.argv.slice(2), set = { mode: "off", phase: 1, risk: 0.75, size: 0, acct: "", ...J("./settings.json", {}) }, S = J("./state.json", {}), K = J("./keys.json", null), save = () => W("./state.json", S), note = (x) => console.log(`${new Date().toISOString().slice(5, 16).replace("T", " ")} ${x}`);
  const say = async (text) => { note("text: " + text); const g = J("./telegram.json", null); if (!g) return; await fetch(`https://api.telegram.org/bot${g.token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: g.chat, text }), signal: AbortSignal.timeout(1e4) }).catch(() => note("text not sent")); };
  const api = client(K?.key || "", `https://api${K?.beta ? ".beta" : ""}.propr.xyz/v1`), need = () => { if (!K) throw new Error("no Propr key yet. Type: propr keys"); if (!set.acct) throw new Error("no account chosen yet. Type: propr account 100000"); };
  if (cmd === "run") { if (set.mode === "off" && !S.open && !S.pend) return; need(); const r = await pass({ now: Date.now(), S, set, api, market: hyper, read: (f) => JSON.parse(readFileSync(f, "utf8")), save, say, note }); if (!["off", "nothing due", "holding"].includes(r)) note(r); save(); return; }
  if (cmd === "keys") { const v = readFileSync(0, "utf8").trim(); if (!/^pk_\w+/.test(v)) throw new Error("a Propr key starts with pk_. Nothing saved"); if (S.open) throw new Error("a bot trade is open. Wait until it closes"); W("./keys.json", { key: v, beta: a === "beta" ? 1 : 0 }); W("./settings.json", { ...set, acct: "", mode: "off" }); console.log("Key saved on the server. Next: propr account 100000"); return; }
  if (cmd === "account") {
    if (!K) throw new Error("no Propr key yet. Type: propr keys"); if (S.open) throw new Error("a bot trade is open. Wait until it closes"); if (!(N(a) >= 5e3 && N(a) <= 2e5)) throw new Error("type the account size, like this: propr account 100000");
    const f = ((await api("GET", "/book-account-issuances?status=active").catch(() => ({}))).data || []).map((x) => [x.accountId, 3]), c = ((await api("GET", "/challenge-attempts?status=active")).data || []).map((x) => [x.accountId, 1]), L = [...f, ...c].filter((x) => x[0]), pick = d ? L.filter((x) => x[0].endsWith(d)) : L;
    if (!L.length) throw new Error("no active Propr account on this key"); if (pick.length !== 1) throw new Error(`${L.length} active accounts. Add the last letters of the one you want: ${L.map((x) => x[0].slice(-5) + (x[1] === 3 ? " (funded)" : " (challenge)")).join(", ")}`);
    const b = await state(api, pick[0][0]); if (Math.abs(b.cash / N(a) - 1) > 0.15) throw new Error(`that account holds ${usd(b.cash)}, which doesn't fit a ${usd(N(a))} account`);
    W("./settings.json", { ...set, acct: pick[0][0], size: N(a), phase: pick[0][1], mode: "practice" }); W("./state.json", {}); console.log(`${pick[0][1] === 3 ? "Funded" : "Challenge"} account, ${usd(N(a))}, balance ${usd(b.cash)}. Set to PRACTICE. Next: propr check`); return;
  }
  if (cmd === "mode") { if (a !== "off") { need(); await state(api, set.acct); } W("./settings.json", { ...set, mode: a }); console.log(a === "on" ? `ON. The bot now trades the Propr account by itself, ${set.risk}% (${usd(set.size * set.risk / 100)}) a half.` : a === "practice" ? "PRACTICE. It logs what it would do and sends no orders." : "OFF. No new trades. An open bot trade is still closed at the end of the day."); return; }
  if (cmd === "risk") { const v = N(a); if (!(v >= 0.1 && v <= P.riskCap)) throw new Error("risk a half must be 0.1 to 1 (percent)"); W("./settings.json", { ...set, risk: v }); console.log(`Risk is ${v}% a half (${usd(set.size * v / 100)}).`); return; }
  if (cmd === "check") { need(); const b = await state(api, set.acct), t = await since(api, set.acct, Math.floor(Date.now() / 864e5) * 864e5), R = room({ cash: b.cash, today: net(t), legs: S.open ? Object.values(S.open.legs).filter((l) => !l.out) : [], set }), q = await hyper(), g = await api("GET", `/accounts/${set.acct}/margin-config/${encodeURIComponent(P.asset)}`).catch(() => ({})), dist = q.ask * 0.0047; console.log([`Balance ${usd(b.cash)}, with open trades ${usd(b.equity)}`, `NASDAQ ${q.bid} / ${q.ask}`, `Example: stop ${dist.toFixed(0)} points gives ${(R.risk / dist).toFixed(2)} units, risk ${usd(R.risk)}`, `Loss room ${usd(R.left)} (floor ${usd(R.floor)})`, `Leverage now ${g.marginMode || "?"} ${g.leverage || "?"}x`, `Open now: ${b.pos.length} trades`, `Mode: ${set.mode.toUpperCase()}, ${set.risk}% a half`].join("\n")); return; }
  if (cmd === "status") { console.log(`Mode ${set.mode.toUpperCase()}, ${set.acct ? `${usd(set.size)} ${set.phase === 3 ? "funded" : "challenge"}` : "no account"}, ${set.risk}% a half. ${S.open ? `Open: ${Object.entries(S.open.legs).filter((x) => !x[1].out).map((x) => x[0]).join(" + ")} ${S.open.d > 0 ? "long" : "short"}.` : "Nothing open."}${S.last ? ` Last seen ${usd(S.last.balance)}.` : ""}${K ? (K.beta ? " Beta key." : "") : " No key yet."}`); return; }
  if (cmd === "test") { await say("TEST from the Propr bot. Nothing to do."); return; }
  throw new Error("unknown command");
}
if (process.argv[1] && /propr\.mjs$/.test(process.argv[1])) main().then(() => process.exit(0)).catch((x) => { console.error(String(x.message || x)); process.exit(1); });
