// FTMO bot: trades the NASDAQ pair (retest and breakout) on one cTrader account. Built Dec 30 2026.
// Reads the two signal files the alert service writes. Each half: market in with its own stop attached, no target, out at 3:55 pm New York.
// Lives in its own folder with its own system user. It never sees the Hyperliquid keys. Starts OFF. Only `ftmo on` lets it send orders.
import { readFileSync, writeFileSync, renameSync, existsSync, statSync } from "node:fs";
export const F = {
  legs: {
    retest: { file: "/opt/manager/nq-retest.json", tag: "R", from: 575, to: 700 },
    breakout: { file: "/opt/manager/nq-break.json", tag: "B", from: 600, to: 730 }
  },
  names: ["US100.cash", "US100.Cash", "US100", "USTEC", "NAS100", "US TECH 100"],
  fresh: 5, flat: 955, last: 970, ready: 560, look: 5, slip: 1.1, room: 0.0025, max: 0.1, shrink: 4, least: 0.05, target: { 1: 0.1, 2: 0.05 }, riskCap: 1.5,
  // Funded Standard accounts: flat before these 2 pm New York Fed releases (decisions from federalreserve.gov, minutes three weeks later). Extra days do no harm.
  fed: ["2027-01-27", "2027-02-17", "2027-03-17", "2027-04-07", "2027-04-28", "2027-05-19", "2027-06-09", "2027-06-30", "2027-07-28", "2027-08-18", "2027-09-15", "2027-10-06", "2027-10-27", "2027-11-17", "2027-12-08", "2027-12-29"], fedFlat: 830,
  // US stock market holidays and half days: index markets shut early, so no new trades
  shut: ["2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-11-26", "2027-12-24"]
};
const T = { app: 2100, acc: 2102, order: 2106, amend: 2110, close: 2111, syms: 2114, sym: 2116, trader: 2121, recon: 2124, exec: 2126, subs: 2127, spot: 2131, oerr: 2132, deals: 2133, err: 2142, accts: 2149, refresh: 2173 };
const FMT = {}, parts = (ms, tz) => {
  FMT[tz] ??= new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
  const p = {};
  for (const x of FMT[tz].formatToParts(ms)) p[x.type] = +x.value;
  return p;
};
export const nyMin = (ms) => { const p = parts(ms, "America/New_York"); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) / 6e4; };
/** The last midnight in Prague: FTMO's daily limit starts there. */
export const midnightCE = (ms) => { const p = parts(ms, "Europe/Prague"); return Math.floor(ms / 1e3) * 1e3 - (p.hour * 3600 + p.minute * 60 + p.second) * 1e3; };
const iso = (day) => new Date(day * 864e5).toISOString().slice(0, 10), usd = (v) => (v < 0 ? "-$" : "$") + Math.abs(Math.round(v)).toLocaleString("en-US"), N = Number;
const cal = (ms) => new Intl.DateTimeFormat("en-US", { timeZone: "America/Edmonton", hour: "numeric", minute: "2-digit" }).format(ms).toLowerCase() + " Calgary";
const is = (v, num, name) => v === num || v === name || N(v) === num;

/** A signal the alert service saw on time today, or null. Same checks as the Hyperliquid trades. */
export function signal(b, t) {
  const day = Math.floor(t / 1440), p = b && b.day === day ? b.tr : null;
  if (!p || !(p.sig > 0) || !(p.d === 1 || p.d === -1)) return null;
  const dist = (p.e - p.stop) * p.d;
  if (!(dist > 0) || dist > p.e * 0.03 || dist < p.e * 1e-3) return null;
  return t - p.sig >= 1 && t - p.sig <= F.fresh ? { d: p.d, frac: dist / p.e, e: p.e, sig: p.sig } : null;
}
/** Units and volume for a dollar risk. Volume is in hundredths of a unit. Always rounded down. */
export function sizeFor(risk, dist, s) {
  const step = N(s.stepVolume || 1), vol = Math.floor(risk / dist * 100 / step + 1e-9) * step;
  if (vol < N(s.minVolume || 1)) return { bad: "too small for this account" };
  if (s.maxVolume && vol > N(s.maxVolume)) return { bad: "larger than the account allows in one order" };
  return { vol, units: vol / 100, risk: vol / 100 * dist };
}

// ---- cTrader connection: JSON over a secure web socket
export class CT {
  constructor(url) { this.url = url; this.wait = new Map(); this.hooks = new Set(); this.n = 0; }
  async open() {
    this.ws = new WebSocket(this.url);
    await new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error("cTrader did not answer")), 12e3);
      this.ws.onopen = () => { clearTimeout(t); ok(); };
      this.ws.onerror = () => { clearTimeout(t); no(new Error("could not connect to cTrader")); };
    });
    this.ws.onclose = () => { for (const w of this.wait.values()) w.no(new Error("cTrader closed the connection")); this.wait.clear(); };
    this.ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      const p = m.payload || {}, w = this.wait.get(m.clientMsgId);
      for (const h of this.hooks) h(N(m.payloadType), p);
      if (!w) return;
      this.wait.delete(m.clientMsgId);
      if ([T.err, T.oerr, 50].includes(N(m.payloadType))) w.no(Object.assign(new Error(`${p.errorCode || "error"}${p.description ? ": " + String(p.description).slice(0, 140) : ""}`), { refused: 1 }));
      else w.ok(p);
    };
    this.beat = setInterval(() => { try { this.ws.send(JSON.stringify({ payloadType: 51, payload: {} })); } catch {} }, 1e4);
    this.beat.unref?.();
  }
  req(type, payload, ms = 8e3) {
    const id = `f${Date.now()}-${++this.n}`;
    return new Promise((ok, no) => {
      const t = setTimeout(() => { this.wait.delete(id); no(new Error("no answer in time")); }, ms), done = (f) => (v) => { clearTimeout(t); f(v); };
      this.wait.set(id, { ok: done(ok), no: done(no) });
      try { this.ws.send(JSON.stringify({ clientMsgId: id, payloadType: type, payload })); } catch (e) { this.wait.delete(id); clearTimeout(t); no(e); }
    });
  }
  until(test, ms) { return new Promise((ok) => { const h = (t, p) => { const v = test(t, p); if (v) { clearTimeout(k); this.hooks.delete(h); ok(v); } }, k = setTimeout(() => { this.hooks.delete(h); ok(null); }, ms); this.hooks.add(h); }); }
  end() { clearInterval(this.beat); try { this.ws.close(); } catch {} }
}
/** Log in and pick the account. cfg: clientId, secret, access, login. host(live) gives the address. */
export async function login(cfg, host) {
  let c = new CT(host(false));
  await c.open();
  try {
    await c.req(T.app, { clientId: cfg.clientId, clientSecret: cfg.secret });
    if (cfg.known && String(cfg.known.login) === String(cfg.login)) { c.id = cfg.known.id; if (cfg.known.live) { c.end(); c = new CT(host(true)); await c.open(); await c.req(T.app, { clientId: cfg.clientId, clientSecret: cfg.secret }); c.id = cfg.known.id; } c.known = cfg.known; await c.req(T.acc, { ctidTraderAccountId: c.id, accessToken: cfg.access }); return c; }
    const r = await c.req(T.accts, { accessToken: cfg.access }), a = (r.ctidTraderAccount || []).find((x) => String(x.traderLogin) === String(cfg.login));
    if (!a) throw Object.assign(new Error(`account ${cfg.login} is not in this cTrader login (it has ${(r.ctidTraderAccount || []).map((x) => x.traderLogin).join(", ") || "none"})`), { refused: 1 });
    if (is(r.permissionScope, 0, "SCOPE_VIEW")) throw Object.assign(new Error("the access key is view only. Make one with trading allowed"), { refused: 1 });
    if (a.isLive) { c.end(); c = new CT(host(true)); await c.open(); await c.req(T.app, { clientId: cfg.clientId, clientSecret: cfg.secret }); }
    c.id = N(a.ctidTraderAccountId); c.known = { login: String(cfg.login), id: c.id, live: !!a.isLive };
    await c.req(T.acc, { ctidTraderAccountId: c.id, accessToken: cfg.access });
    return c;
  } catch (e) { c.end(); throw e; }
}
export async function book(c) {
  const A = { ctidTraderAccountId: c.id }, [t, r] = [await c.req(T.trader, A), await c.req(T.recon, A)], k = 10 ** N(t.trader.moneyDigits ?? 2);
  const pos = (r.position || []).filter((p) => !is(p.positionStatus, 2, "POSITION_STATUS_CLOSED") && N(p.tradeData?.volume) > 0).map((p) => ({ id: N(p.positionId), sym: N(p.tradeData.symbolId), vol: N(p.tradeData.volume), d: is(p.tradeData.tradeSide, 1, "BUY") ? 1 : -1, label: p.tradeData.label || "", e: N(p.price), stop: p.stopLoss ? N(p.stopLoss) : null }));
  return { balance: N(t.trader.balance) / k, asset: N(t.trader.depositAssetId), hedged: is(t.trader.accountType ?? 0, 0, "HEDGED"), pos, orders: (r.order || []).filter((o) => !o.closingOrder && !is(o.orderType, 4, "STOP_LOSS_TAKE_PROFIT")).length };
}
export async function market(c, S, day = 0) {
  const A = { ctidTraderAccountId: c.id };
  if (!S.sym || S.symFor !== c.id) {
    const l = (await c.req(T.syms, A)).symbol || [], f = F.names.map((n) => l.find((x) => (x.symbolName || "").toLowerCase() === n.toLowerCase())).find(Boolean);
    if (!f) throw Object.assign(new Error("no NASDAQ market found on this account"), { refused: 1 });
    S.sym = N(f.symbolId); S.symName = f.symbolName; S.quote = N(f.quoteAssetId); S.symFor = c.id;
  }
  if (day && S.det?.day === day && S.det.s) return { ...S.det.s, name: S.symName, quote: S.quote };
  const s = ((await c.req(T.sym, { ...A, symbolId: [S.sym] })).symbol || [])[0];
  if (!s) throw new Error("the NASDAQ market has no details");
  S.det = { day, s: { digits: s.digits, minVolume: s.minVolume, maxVolume: s.maxVolume, stepVolume: s.stepVolume } };
  return { ...s, name: S.symName, quote: S.quote };
}
export async function price(c, sym) {
  const q = {}, got = c.until((t, p) => { if (t !== T.spot || N(p.symbolId) !== sym) return null; if (p.bid) q.bid = N(p.bid) / 1e5; if (p.ask) q.ask = N(p.ask) / 1e5; return q.bid && q.ask ? q : null; }, 8e3);
  await c.req(T.subs, { ctidTraderAccountId: c.id, symbolId: [sym] }).catch((e) => { if (!/ALREADY/i.test(e.message)) throw e; });
  const v = await got;
  if (!v) throw new Error("no NASDAQ price from cTrader");
  return v;
}
async function closed(c, from, to) {
  const r = await c.req(T.deals, { ctidTraderAccountId: c.id, fromTimestamp: from, toTimestamp: to, maxRows: 1000 });
  return (r.deal || []).filter((d) => d.closePositionDetail).map((d) => { const z = d.closePositionDetail, k = 10 ** N(z.moneyDigits ?? d.moneyDigits ?? 2); return { id: N(d.positionId), at: N(d.executionTimestamp), x: N(d.executionPrice), net: (N(z.grossProfit) + N(z.swap || 0) + N(z.commission || 0) - N(z.pnlConversionFee || 0)) / k }; });
}
/** Dollars that may still be lost today before FTMO's daily or total limit, if every open stop is hit. */
export function roomLeft({ balance, today, pos, set }) {
  const start = set.size, floor = Math.max(balance - today - start * set.daily / 100, start * (1 - F.max)), open = pos.reduce((s, p) => s + (p.stop === null ? -Infinity : Math.min(0, (p.stop - p.e) * p.d * p.vol / 100) * F.slip), 0);
  return { floor, open, room: balance + open - floor - start * F.room };
}

/** Risk for one half in dollars: the set percent, less once the account is within 4% of the total loss floor, and never more than the room left today. */
export function riskFor(set, R, balance, open) {
  const pc = (balance + open - set.size * (1 - F.max)) / set.size * 100, want = Math.min(set.risk, F.riskCap, pc / F.shrink), fits = R.room / F.slip / set.size * 100, risk = Math.min(want, fits);
  return risk >= F.least ? risk / 100 * set.size : 0;
}

// ---- one pass, once a minute
export async function pass({ now, S, set, connect, read, save, say, note }) {
  const t = nyMin(now), day = Math.floor(t / 1440), m = t - day * 1440;
  let o = S.open;
  S.did ||= {};
  if (set.mode === "off" && !o && !S.pend) return "off";
  const live = set.mode === "on", early = set.phase === 3 && F.fed.includes(iso(day)), flat = early ? F.fedFlat : F.flat;
  const next = () => {
    if (set.mode === "off" || F.shut.includes(iso(day))) return null;
    for (const [k, L] of Object.entries(F.legs)) {
      if (S.did[k] === day || m < L.from || m > L.to) continue;
      let g = null;
      try { g = signal(read(L.file), t); } catch {}
      if (g) return { ...g, k, tag: L.tag };
    }
    return null;
  };
  const sig = next(), due = () => S.open && (t >= S.open.day * 1440 + flat || S.open.day !== day), ready = !o && !sig && !S.pend && S.ready !== day && m >= F.ready && m < 720;
  if (!sig && !due() && !ready && !S.pend && !(o && now - (o.look || 0) >= (o.near || Object.values(o.legs).some((l) => !l.had && !l.out) ? 1 : F.look) * 6e4 - 2e4)) return o ? "holding" : "nothing due";
  if (!o && !S.pend && m >= F.last) return "closed for the day";
  // Text only when it stays broken: the last minute of a signal, the second minute of a close, a refused login, or shortly before the open.
  const lasting = (e) => (due() && (m > flat || S.open.day !== day)) || (sig && (e.refused || t - sig.sig >= F.fresh - 1)) || (S.pend && t - nyMin(S.pend.at) >= 2) || (ready && m >= 568);
  let c;
  try { c = await connect().catch(async (e) => { if (e.refused || !(sig || due() || S.pend || o)) throw e; await new Promise((r) => setTimeout(r, 2000)); return connect(); }); } catch (e) {
    note("connect: " + e.message);
    if (lasting(e) && S.warn !== `${day}${due() ? "d" : ""}`) { S.warn = `${day}${due() ? "d" : ""}`; save(); await say(due() ? `FTMO: I can't reach cTrader to close the NASDAQ trade. Close it by hand now. I keep trying. (${e.message})` : `FTMO bot can't log in: ${e.message}. No FTMO trades until this is fixed.`); }
    return "no connection";
  }
  try {
    const M = await market(c, S, day);
    let b = await book(c);
    if (b.asset !== M.quote) throw Object.assign(new Error("the account is not in US dollars. This bot needs a USD account"), { refused: 1 });
    const deals = await closed(c, Math.max(now - 6 * 864e5, Math.min(midnightCE(now), o ? o.at - 6e4 : Infinity)), now), today = deals.filter((d) => d.at >= midnightCE(now)).reduce((s, d) => s + d.net, 0);
    const mine = () => b.pos.filter((p) => p.sym === S.sym && p.label.startsWith("NQ-")), goal = F.target[set.phase] ? set.size * (1 + F.target[set.phase]) : null, left = () => goal ? (b.balance >= goal ? " Target reached." : ` ${usd(goal - b.balance)} to the target.`) : "";
    S.last = { at: now, balance: b.balance };
    if (S.pend) {
      // An order went out and the answer was lost. The account is the truth: take the trade over, or forget it.
      const w = S.pend, p = b.pos.find((x) => x.label === w.label);
      if (p) { const stop = N((p.e - w.d * w.dist).toFixed(N(M.digits ?? 2))); S.open ||= { d: w.d, day: w.day, at: w.at, look: 0, legs: {} }; S.open.legs[w.k] = { id: p.id, vol: p.vol, e: p.e, stop, had: p.stop !== null ? 1 : 0 }; S.days = [...new Set([...(S.days || []), w.day])]; o = S.open; note(`took over ${w.k} after a lost answer`); await say(`FTMO: the ${w.k} trade is on after all. I have it, with its stop. Nothing to do.`); }
      else { note(`${w.k}: nothing open after a lost answer`); await say(`FTMO: the ${w.k} trade did not go through. Nothing is open from it.`); }
      delete S.pend; save();
    }
    if (ready) { S.ready = day; save(); note(`ready: ${M.name}, balance ${usd(b.balance)}, room today ${usd(roomLeft({ balance: b.balance, today, pos: b.pos, set }).room)}, mode ${set.mode}`); if (mine().length) await say("FTMO: a bot trade from an earlier day is still open. Close it by hand and tell your trading coach chat."); return "ready"; }
    const shut = async (list) => {
      let bad = null;
      for (const p of list) try { const done = c.until((k, x) => k === T.exec && N(x.deal?.positionId ?? x.position?.positionId) === p.id && (is(x.executionType, 3, "ORDER_FILLED") || is(x.executionType, 7, "ORDER_REJECTED")), 8e3); await c.req(T.close, { ctidTraderAccountId: c.id, positionId: p.id, volume: p.vol }); await done; } catch (e) { bad = e.message; }
      b = await book(c);
      return mine().length ? bad || "still open" : null;
    };
    /** Put the stop on, up to three tries. True when the account shows it. */
    const guard = async (p, l) => { for (let i = 0; i < 3; i++) { if (i) await new Promise((r) => setTimeout(r, 1000)); const ok = await c.req(T.amend, { ctidTraderAccountId: c.id, positionId: p.id, stopLoss: l.stop }).then(() => 1).catch((e) => { note("stop repair: " + e.message); return 0; }); if (ok) { l.had = 1; return true; } } return false; };
    const result = async () => { const ids = Object.values(o.legs).map((l) => l.id), z = await closed(c, o.at - 6e4, Date.now() > now ? Date.now() : now + 6e4).catch(() => deals); return z.filter((d) => ids.includes(d.id)).reduce((s, d) => s + d.net, 0); };
    if (o) {
      o.look = now;
      const P = mine();
      for (const [k, l] of Object.entries(o.legs)) if (!l.out && !P.some((p) => p.id === l.id)) { l.out = 1; const z = deals.filter((d) => d.id === l.id).reduce((s, d) => s + d.net, 0); note(`${k} is out, ${usd(z)}`); if (!due()) await say(`FTMO: ${k} is out (its stop, or by hand). Result ${usd(z)}.${P.length ? " The other half stays on." : ""}`); }
      if (!P.length) { const r = await result(), wasDue = due(); delete S.open; save(); note(`day done ${usd(r)}, balance ${usd(b.balance)}`); if (wasDue) await say(`FTMO: closed for the day. Result ${usd(r)}. Balance ${usd(b.balance)}.${left()}`); if (!sig) return "closed"; }
      else {
        for (const p of P) { const l = Object.values(o.legs).find((x) => x.id === p.id); if (!l) continue; if (p.stop !== null) l.had = 1; else if (l.had) { if (!l.told) { l.told = 1; await say("FTMO WARNING: the stop on the NASDAQ trade was taken off. I leave it as you set it. A big move could break FTMO's loss limit."); } } else if (await guard(p, l)) await say("FTMO: a trade had no stop, so I put it on. Nothing to do."); else { const bad = await shut([p]); if (!bad || !b.pos.some((x) => x.id === p.id)) await say("FTMO: a trade had no stop and would not take one, so I closed it."); else if (!l.told) { l.told = 1; await say("FTMO: a trade has NO STOP and did not close. I try again every minute. Close it by hand if you can."); } } }
        let win = 0;
        if (goal && !due()) { const q = await price(c, S.sym), eq = b.balance + P.reduce((s, p) => s + ((p.d > 0 ? q.bid : q.ask) - p.e) * p.d * p.vol / 100, 0); o.near = eq >= goal - set.size * 0.015 ? 1 : 0; S.eq = Math.round(eq); win = eq >= goal + set.size * 0.001; }
        if (due() || win) {
          const bad = await shut(P);
          if (bad) { note("close failed: " + bad); if (!o.warned) { o.warned = 1; await say(`FTMO: the NASDAQ trade did not close (${bad}). I try again every minute. If it's still open in 3 minutes, close it by hand.`); } save(); return "close failed"; }
          const r = await result();
          delete S.open; save();
          const nd = (S.days || []).length;
          await say(win && b.balance >= goal ? `FTMO: TARGET REACHED. I closed the trade. Balance ${usd(b.balance)}. ${nd >= 4 ? `${nd} trading days done, FTMO asks for 4.` : `Only ${nd} of FTMO's 4 trading days are done, so you still need ${4 - nd} more.`} Tell your trading coach chat.` : `FTMO: closed for the day. Result ${usd(r)}. Balance ${usd(b.balance)}.${left()}`);
          return "closed";
        }
      }
      save();
      if (!sig) return "holding";
    }
    if (!sig) return "checked";
    // ---- an entry
    const skip = async (why, quiet) => { S.did[sig.k] = day; save(); note(`skipped ${sig.k}: ${why}`); if (!quiet) await say(`FTMO: ${sig.k} ${sig.d > 0 ? "long" : "short"} not taken, ${why}.`); return "skipped"; };
    const P = mine();
    if (S.open && S.open.d !== sig.d && P.length) return skip("the other half is open the other way");
    if (P.length && !S.open) return skip("a bot trade is already open that I don't recognise");
    if (goal && b.balance >= goal) return skip("the target is already reached", 1);
    if (early && m >= F.fedFlat - 30) return skip("a Fed release is close");
    if (b.pos.some((p) => p.stop === null)) return skip("another trade on the account has no stop");
    if (!b.hedged && P.length) return skip("this account type can't hold two halves");
    const q = await price(c, S.sym), px = sig.d > 0 ? q.ask : q.bid, dist = N((sig.frac * px).toFixed(N(M.digits ?? 2)));
    if (Math.abs(px / sig.e - 1) > 0.015) return skip(`its price ${px} is too far from the signal's ${sig.e}`);
    if (q.ask - q.bid > dist * 0.1) return skip(`the spread is too wide (${(q.ask - q.bid).toFixed(1)} points)`);
    const R = roomLeft({ balance: b.balance, today, pos: b.pos, set }), risk = riskFor(set, R, b.balance, R.open);
    if (!risk) return skip(`only ${usd(Math.max(0, R.room))} of loss room is left`);
    const Z = sizeFor(risk, dist, M);
    if (Z.bad) return skip(Z.bad);
    const label = `NQ-${sig.tag}-${iso(day).replaceAll("-", "")}`, what = `${sig.k} ${sig.d > 0 ? "long" : "short"} ${Z.units} at about ${px}, stop ${dist} points away, risk ${usd(Z.risk)}`;
    if (!live) { S.did[sig.k] = day; save(); note("PRACTICE, nothing sent: " + what); return "practice"; }
    if (m > F.legs[sig.k].to || t - sig.sig > F.fresh) return skip("too late");
    S.did[sig.k] = day; save();
    let err = null;
    S.pend = { label, k: sig.k, d: sig.d, dist, day, at: now }; save();
    const fill = c.until((k, x) => (k === T.exec && (x.order?.tradeData?.label === label || x.position?.tradeData?.label === label) && (is(x.executionType, 3, "ORDER_FILLED") || is(x.executionType, 7, "ORDER_REJECTED"))) || k === T.oerr, 1e4);
    try { await c.req(T.order, { ctidTraderAccountId: c.id, symbolId: S.sym, orderType: 1, tradeSide: sig.d > 0 ? 1 : 2, volume: Z.vol, relativeStopLoss: Math.round(dist * 1e5), label, comment: "NASDAQ pair", clientOrderId: label }); await fill; } catch (e) { err = e.message; }
    let p = null, seen = 0;
    for (let i = 0; i < 4 && !p; i++) { if (i) await new Promise((r) => setTimeout(r, 1500)); try { b = await book(c); seen = 1; p = b.pos.find((x) => x.label === label) || null; } catch (e) { err ||= e.message; } }
    if (seen) { delete S.pend; save(); }
    if (!p) { note(`entry: ${err || "not filled"}`); await say(seen ? `FTMO: ${sig.k} was not filled (${err || "no reason given"}). Nothing is open from it.` : `FTMO: I sent the ${sig.k} trade but lost the connection before the answer. I check again in a minute. Look at cTrader if you can.`); return "not filled"; }
    const want = N((p.e - sig.d * dist).toFixed(N(M.digits ?? 2)));
    S.open ||= { d: sig.d, day, at: now, look: now, legs: {} };
    S.open.legs[sig.k] = { id: p.id, vol: p.vol, e: p.e, stop: want, had: p.stop !== null ? 1 : 0 };
    S.days = [...new Set([...(S.days || []), day])];
    save();
    if (p.stop === null && !(await guard(p, S.open.legs[sig.k]))) {
      const bad = await shut([p]), still = b.pos.some((x) => x.id === p.id);
      if (!still) { S.open.legs[sig.k].out = 1; if (!mine().length) delete S.open; } else S.open.legs[sig.k].told = 1;
      save();
      await say(still ? `FTMO: the ${sig.k} trade has NO STOP and did not close (${bad}). I try again every minute. Close it by hand if you can.` : `FTMO: the ${sig.k} trade got no stop, so I closed it right away.`);
      return "no stop";
    }
    if (p.stop === null) p = { ...p, stop: want };
    note(`ENTERED ${sig.k} ${sig.d > 0 ? "long" : "short"} ${p.vol / 100} at ${p.e}, stop ${p.stop}, risk ${usd(Math.abs(p.e - p.stop) * p.vol / 100)}, ${t - sig.sig} min after the signal`);
    return "entered";
  } catch (e) {
    note("error: " + e.message);
    if (due() && lasting(e) && !S.open.warned) { S.open.warned = 1; save(); await say(`FTMO: I could not close the NASDAQ trade (${e.message}). Close it by hand now. I keep trying.`); }
    else if (!due() && lasting(e) && S.warn !== `${day}`) { S.warn = `${day}`; save(); await say(`FTMO bot problem: ${e.message}. No FTMO trades until this is fixed.`); }
    return "error";
  } finally { c.end(); }
}

// ---- files, texts and commands
const J = (f, d) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return d; } }, W = (f, v) => { writeFileSync(f + ".new", JSON.stringify(v), { mode: 0o600 }); renameSync(f + ".new", f); };
const HOST = (live) => `wss://${live ? "live" : "demo"}.ctraderapi.com:5036`, SET = { mode: "off", phase: 1, risk: 1, daily: 5, size: 0, login: "" };
async function main() {
  const [cmd = "run", a, d, e] = process.argv.slice(2), set = { ...SET, ...J("./settings.json", {}) }, S = J("./state.json", {}), K = J("./keys.json", null), save = () => W("./state.json", S), note = (x) => console.log(`${new Date().toISOString().slice(5, 16).replace("T", " ")} ${x}`);
  const say = async (text) => { note("text: " + text); const g = J("./telegram.json", null); if (!g) return; await fetch(`https://api.telegram.org/bot${g.token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: g.chat, text }), signal: AbortSignal.timeout(1e4) }).catch(() => note("text not sent")); };
  const connect = async () => {
    if (!K) throw new Error("no cTrader keys yet. Type: ftmo keys");
    if (!set.login) throw new Error("no account chosen yet. Type: ftmo account LOGIN SIZE PHASE");
    const c = await login({ ...K, login: set.login, known: S.acct }, HOST).catch((x) => { if (cmd === "run") delete S.acct; throw x; });
    if (cmd === "run") S.acct = c.known;
    if (cmd === "run" && Date.now() - (K.at || 0) > 15 * 864e5 && !S.open && !S.pend) try { const r = await c.req(T.refresh, { refreshToken: K.refresh }); Object.assign(K, { access: r.accessToken, refresh: r.refreshToken, at: Date.now() }); W("./keys.json", K); c.end(); note("cTrader key renewed"); return await login({ ...K, login: set.login }, HOST); } catch (x) { note("key renewal: " + x.message); if (Date.now() - (K.at || 0) > 25 * 864e5) await say("FTMO: the cTrader key could not be renewed and runs out within days. Type ftmo keys on the server."); if (c.ws.readyState !== 1) throw x; }
    return c;
  };
  if (cmd === "run") { const r = await pass({ now: Date.now(), S, set, connect, read: (f) => JSON.parse(readFileSync(f, "utf8")), save, say, note }); if (!["off", "nothing due", "holding", "closed for the day"].includes(r)) note(r); save(); return; }
  if (cmd === "keys") { const v = readFileSync(0, "utf8").split("\n").map((x) => x.trim()).filter(Boolean); if (v.length !== 4) throw new Error("I need all four: client ID, client secret, access token, refresh token. Nothing saved"); W("./keys.json", { clientId: v[0], secret: v[1], access: v[2], refresh: v[3], at: Date.now() }); console.log("Keys saved on the server. Next: ftmo account LOGIN SIZE PHASE"); return; }
  if (cmd === "account") { if (S.open) throw new Error("a bot trade is open. Wait until it closes"); if (!/^\d+$/.test(a || "") || !(N(d) >= 5e3 && N(d) <= 4e5) || !["1", "2", "trial", "funded"].includes(e)) throw new Error("type it like this: ftmo account 1234567 100000 1   (1 = challenge, 2 = verification, trial, funded)"); W("./settings.json", { ...set, login: a, size: N(d), phase: e === "funded" ? 3 : e === "trial" ? 2 : N(e), mode: "practice" }); W("./state.json", {}); console.log(`Account ${a}, ${usd(N(d))}, ${e === "1" ? "challenge" : e === "2" ? "verification (5% target)" : e === "trial" ? "free trial (5% target)" : "funded"}. Set to PRACTICE. Next: ftmo check`); return; }
  if (cmd === "mode") { if (a !== "off" && !set.login) throw new Error("choose the account first: ftmo account LOGIN SIZE PHASE"); if (a === "on") { const c = await connect(); c.end(); } W("./settings.json", { ...set, mode: a }); console.log(a === "on" ? `ON. The bot now trades account ${set.login} by itself, ${set.risk}% (${usd(set.size * set.risk / 100)}) a half.` : a === "practice" ? "PRACTICE. It logs what it would do and sends no orders." : "OFF. No new trades. An open bot trade is still closed at the end of the day."); return; }
  if (cmd === "risk" || cmd === "daily") { const v = N(a); if (cmd === "risk" ? !(v >= 0.1 && v <= F.riskCap) : ![3, 5].includes(v)) throw new Error(cmd === "risk" ? "risk a half must be 0.1 to 1.5 (percent)" : "daily must be 3 or 5, as FTMO's checkout shows"); W("./settings.json", { ...set, [cmd]: v }); console.log(cmd === "risk" ? `Risk is ${v}% a half (${usd(set.size * v / 100)}).` : `Daily limit set to ${v}%.`); return; }
  if (cmd === "check") { const c = await connect(); try { const M = await market(c, S), b = await book(c), z = await closed(c, midnightCE(Date.now()), Date.now()), q = await price(c, S.sym).catch(() => null), R = roomLeft({ balance: b.balance, today: z.reduce((s, x) => s + x.net, 0), pos: b.pos, set }), px = q ? q.ask : 27000, dist = px * 0.0047, risk = riskFor(set, R, b.balance, R.open), Z = risk ? sizeFor(risk, dist, M) : { bad: "no trade, too little loss room" }; console.log([`Account ${set.login}: balance ${usd(b.balance)}, ${b.asset === M.quote ? "US dollars, good" : "NOT US DOLLARS, the bot will refuse"}`, `Two halves at once: ${b.hedged ? "yes" : "NO"}`, `Market: ${M.name}${q ? `, ${q.bid} / ${q.ask}, spread ${(q.ask - q.bid).toFixed(2)}` : ", no price now (market closed?)"}`, `Example: stop ${dist.toFixed(0)} points gives ${Z.bad || `${Z.units} units, risk ${usd(Z.risk)}`}`, `Loss room today: ${usd(R.room)} (floor ${usd(R.floor)})`, `Open now: ${b.pos.length} trades, ${b.orders} waiting orders`, `Mode: ${set.mode.toUpperCase()}, ${set.risk}% a half`].join("\n")); } finally { c.end(); } return; }
  if (cmd === "status") { console.log(`Mode ${set.mode.toUpperCase()}, account ${set.login || "none"}, ${usd(set.size)}, ${["", "challenge", "verification", "funded"][set.phase]}, ${set.risk}% a half, daily limit ${set.daily}%. ${S.open ? `Open: ${Object.keys(S.open.legs).join(" + ")} ${S.open.d > 0 ? "long" : "short"}.` : "Nothing open."}${S.last ? ` Last seen ${usd(S.last.balance)} at ${cal(S.last.at)}.` : ""}${K ? "" : " No keys yet."}`); return; }
  if (cmd === "test") { await say("TEST from the FTMO bot. Nothing to do."); return; }
  throw new Error("unknown command");
}
if (process.argv[1] && /ftmo\.mjs$/.test(process.argv[1])) main().then(() => process.exit(0)).catch((x) => { console.error(String(x.message || x)); process.exit(1); });
