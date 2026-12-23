// tools/ideadesk.mjs
import { readFileSync, writeFileSync } from "node:fs";

// src/sizing.js
var MARKETS = {
  BTC: "BTC",
  GOLD: "xyz:GOLD",
  ETH: "ETH",
  SOL: "SOL",
  // D20 markets added Dec 17, 2026 (claude/more-markets-test-2026-12-17.md); KPEPE is Hyperliquid's kPEPE
  XRP: "XRP",
  DOGE: "DOGE",
  BNB: "BNB",
  ADA: "ADA",
  LINK: "LINK",
  LTC: "LTC",
  AAVE: "AAVE",
  NEAR: "NEAR",
  ZEC: "ZEC",
  AVAX: "AVAX",
  TAO: "TAO",
  ENA: "ENA",
  WLD: "WLD",
  KPEPE: "kPEPE"
};
function zonedParts(date, tz) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour12: false, weekday: "short", hour: "2-digit", minute: "2-digit" });
  const o = Object.fromEntries(f.formatToParts(date).filter((p) => p.type !== "literal").map((p) => [p.type, p.value]));
  return { wd: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(o.weekday), hm: Number(o.hour) % 24 + Number(o.minute) / 60 };
}
function goldHours(date = /* @__PURE__ */ new Date()) {
  const { wd, hm } = zonedParts(date, "America/New_York");
  if (wd === 5 || wd === 4 && hm >= 15 || wd === 6 && hm < 18) return "closed (wknd)";
  if (hm >= 17 && hm < 18) return "closed (break)";
  return "open";
}

// src/scan.js
var BREAK_MKTS = ["BTC", "GOLD"];
var D20_MKTS = ["ETH", "SOL", "XRP", "DOGE", "BNB", "ADA", "LINK", "LTC", "AAVE", "NEAR", "ZEC", "AVAX", "TAO", "ENA", "WLD", "KPEPE"];
var D20_NEW_FROM = Date.UTC(2026, 11, 18, 0, 0);
var CORE20 = /* @__PURE__ */ new Set(["ETH", "SOL"]);
var D = 864e5;
var H4 = 144e5;
var closed = (a, now) => (a || []).filter((x) => x.T < now).map((x) => ({ t: x.t, T: x.T, o: +x.o, h: +x.h, l: +x.l, c: +x.c }));
function atr(cd, n, end = cd.length) {
  if (end < n + 1) return null;
  let s = 0;
  for (let i = end - n; i < end; i++) s += Math.max(cd[i].h - cd[i].l, Math.abs(cd[i].h - cd[i - 1].c), Math.abs(cd[i].l - cd[i - 1].c));
  return s / n;
}
function swings(cd) {
  const hi = [], lo = [];
  for (let i = 2; i < cd.length - 2; i++) {
    const nb = [i - 1, i - 2, i + 1, i + 2];
    if (nb.every((j) => cd[i].h > cd[j].h)) hi.push({ i, p: cd[i].h, T: cd[i].T });
    if (nb.every((j) => cd[i].l < cd[j].l)) lo.push({ i, p: cd[i].l, T: cd[i].T });
  }
  return { hi, lo };
}
function brk(cd, hi, lo, side) {
  const pts = side === "LONG" ? lo : hi;
  if (pts.length < 3) return null;
  const [p1, p2, p3] = pts.slice(-3);
  if (!(side === "LONG" ? p1.p < p2.p && p2.p < p3.p : p1.p > p2.p && p2.p > p3.p)) return null;
  const seg = cd.slice(p2.i, p3.i + 1);
  const C = side === "LONG" ? Math.max(...seg.map((x) => x.h)) : Math.min(...seg.map((x) => x.l));
  let bi = -1;
  for (let i = p3.i + 1; i < cd.length; i++) if (side === "LONG" ? cd[i].c > C : cd[i].c < C) {
    bi = i;
    break;
  }
  const base = { C, L3: p3.p };
  if (bi < 0) return { ...base, state: "WATCH" };
  let inv = false;
  for (let i = bi + 1; i < cd.length; i++) if (side === "LONG" ? cd[i].c < p3.p : cd[i].c > p3.p) inv = true;
  return { ...base, state: "BREAK", bc: cd[bi].c, bT: cd[bi].T + 1, closedAfter: cd.length - 1 - bi, invalidated: inv };
}
function dtrend(d) {
  const cl = d.map((x) => x.c);
  if (cl.length < 64) return { cdLong: false, cdShort: false };
  const c = cl[cl.length - 1], s50 = cl.slice(-50).reduce((a, b) => a + b, 0) / 50, m1 = c / cl[cl.length - 22] - 1;
  return { c, s50, m1, cdLong: c < s50 && m1 < 0, cdShort: c > s50 && m1 > 0 };
}
function breakStop(b, side, a4) {
  let S = side === "LONG" ? b.L3 - 0.2 * a4 : b.L3 + 0.2 * a4;
  if (Math.abs(b.C - S) < 1.5 * a4) S = side === "LONG" ? b.C - 1.5 * a4 : b.C + 1.5 * a4;
  return S;
}
function scanBreak(mkt, c4, d, px, now) {
  const { hi, lo } = swings(c4), a4 = atr(c4, 14), dt = dtrend(d), out = [];
  for (const side of ["LONG", "SHORT"]) {
    const b = brk(c4, hi, lo, side);
    if (!b || !a4) continue;
    const S = breakStop(b, side, a4), item = { sys: "BREAK", mkt, side, C: b.C, L3: b.L3, S, px };
    if (b.state === "WATCH") {
      const beyond = side === "LONG" ? px > b.C : px < b.C;
      if (beyond) out.push({ ...item, kind: "ready", at: Math.ceil(now / H4) * H4 });
      else out.push({ ...item, kind: "watch" });
      continue;
    }
    const limit = new Date(b.bT).getUTCHours() === 8 ? 3 : 2;
    if (b.invalidated || b.closedAfter > limit) {
      out.push({ ...item, kind: "old", bT: b.bT });
      continue;
    }
    const why = (side === "LONG" ? dt.cdLong : dt.cdShort) ? "against the daily trend" : mkt === "GOLD" && goldHours(new Date(now)) !== "open" ? "gold closed" : Math.abs(px - S) < 0.5 * a4 || (side === "LONG" ? px <= S : px >= S) ? "stop too close" : null;
    out.push({ ...item, kind: why ? "skip" : "ticket", why, bT: b.bT, late: b.closedAfter > 0 });
  }
  return out;
}
var atr20 = (cd, i) => {
  if (i < 20) return null;
  let s = 0;
  for (let j = i - 19; j <= i; j++) s += Math.max(cd[j].h - cd[j].l, Math.abs(cd[j].h - cd[j - 1].c), Math.abs(cd[j].l - cd[j - 1].c));
  return s / 20;
};
var D20_EXIT = 14;
var exitAt = (cl, i, side, n = D20_EXIT) => i >= n && (side === "LONG" ? cl[i] < Math.min(...cl.slice(i - n, i)) : cl[i] > Math.max(...cl.slice(i - n, i)));
function scanD20(mkt, cd, px, now) {
  if (cd.length < 42) return { sys: "D20", mkt, kind: "err", why: "too few daily candles" };
  const cl = cd.map((x) => x.c), i = cl.length - 1, a = atr20(cd, i), prev = cl.slice(i - 20, i);
  const hi20 = Math.max(...prev), lo20 = Math.min(...prev), close = cl[i], closeAt = cd[i].T + 1;
  const sig = close > hi20 ? "LONG" : close < lo20 ? "SHORT" : null;
  const nextUp = Math.max(...cl.slice(-20)), nextDown = Math.min(...cl.slice(-20));
  const base = {
    sys: "D20",
    mkt,
    px,
    close,
    closeAt,
    atr: a,
    nextUp,
    nextDown,
    toUp: px ? (nextUp / px - 1) * 100 : null,
    toDown: px ? (1 - nextDown / px) * 100 : null,
    exitLong: exitAt(cl, i, "LONG"),
    exitShort: exitAt(cl, i, "SHORT"),
    exitLongLevel: Math.min(...cl.slice(-D20_EXIT)),
    exitShortLevel: Math.max(...cl.slice(-D20_EXIT))
  };
  if (!sig) return { ...base, kind: "watch" };
  const P = sig === "LONG" ? Math.min(close, px || close) : Math.max(close, px || close), S = sig === "LONG" ? P - 2 * a : P + 2 * a;
  const back = !!px && (sig === "LONG" ? px < hi20 : px > lo20);
  const live2 = now < closeAt + D && !back && (sig === "LONG" ? !(px <= S) : !(px >= S));
  const started = CORE20.has(mkt) || closeAt >= D20_NEW_FROM;
  return { ...base, side: sig, P, S, lvl: sig === "LONG" ? hi20 : lo20, back, kind: !live2 ? "watch" : !started ? "before" : "ticket", exp: closeAt + D };
}

// src/audit.js
var H = 36e5;
function tradesFromFills(fills2) {
  const by = {}, out = [];
  for (const f of [...fills2 || []].sort((a, b) => a.time - b.time)) (by[f.coin] ||= []).push(f);
  for (const [coin, list2] of Object.entries(by)) {
    if (coin.startsWith("@") || coin.includes("/")) continue;
    let cur = null;
    for (const f of list2) {
      const sp = Number(f.startPosition), sz = Number(f.sz), af = sp + (f.side === "B" ? sz : -sz), px = Number(f.px);
      if (Math.abs(sp) < 1e-12) cur = { coin, dir: f.side === "B" ? 1 : -1, open: f.time, en: [], ex: [], pnl: 0, fee: 0 };
      if (!cur) continue;
      (cur.dir === 1 === (f.side === "B") ? cur.en : cur.ex).push([f.time, px, sz]);
      cur.pnl += Number(f.closedPnl || 0);
      cur.fee += Number(f.fee || 0);
      if (Math.abs(af) < 1e-12 || sp * af < 0) {
        cur.close = f.time;
        out.push(cur);
        cur = sp * af < 0 ? { coin, dir: af > 0 ? 1 : -1, open: f.time, en: [[f.time, px, Math.abs(af)]], ex: [], pnl: 0, fee: 0 } : null;
      }
    }
    if (cur) out.push(cur);
  }
  return out.sort((a, b) => a.open - b.open);
}
function atr4(c, i, P = H) {
  const g = Math.round(4 * H / P), seg = c.slice(Math.max(0, i - 16 * g), i), bars = [];
  for (let k = seg.length % g; k + g <= seg.length; k += g) {
    const x = seg.slice(k, k + g);
    bars.push([Math.max(...x.map((y) => y.h)), Math.min(...x.map((y) => y.l)), x[g - 1].c]);
  }
  if (bars.length < 15) return null;
  let s = 0;
  for (let k = bars.length - 14; k < bars.length; k++) s += Math.max(bars[k][0] - bars[k][1], Math.abs(bars[k][0] - bars[k - 1][2]), Math.abs(bars[k][1] - bars[k - 1][2]));
  return s / 14;
}
function lateCopyR(tr, candles2, lag = 4 * H, k = 2.5, P = H) {
  if (!candles2 || !candles2.length || !tr.close) return null;
  const t0 = tr.open + lag;
  if (tr.close <= t0) return "gone";
  let i = -1;
  for (let j2 = 0; j2 < candles2.length; j2++) if (candles2[j2].t <= t0 - P) i = j2;
  else break;
  if (i < 16 * Math.round(4 * H / P)) return null;
  const a = atr4(candles2, i + 1, P);
  if (!a) return null;
  const e = candles2[i].c, d = tr.dir, sd = k * a, stop = e - d * sd, fee = 12e-4 * e / sd;
  let j = i + 1;
  for (; j < candles2.length && candles2[j].t + P <= tr.close; j++) if (d > 0 ? candles2[j].l <= stop : candles2[j].h >= stop) return -1 - fee;
  if (j < candles2.length && (d > 0 ? candles2[j].l <= stop : candles2[j].h >= stop)) return -1 - fee;
  const x = candles2[Math.min(j, candles2.length - 1)].c;
  return (x - e) * d / sd - fee;
}
function copyLag(tr, equity, react = 15 * 6e4) {
  let acc = 0;
  for (const e of tr.en) {
    acc += e[1] * e[2];
    if (acc >= 0.02 * equity) return e[0] - tr.open <= 8 * H ? e[0] - tr.open + react : null;
  }
  return null;
}

// tools/crowd-lib.mjs
var H2 = 36e5;
function crowdRows(wallets2, fills2, candles2, { react = 15 * 6e4 } = {}) {
  const TR = {}, IV = [];
  for (const w of wallets2) {
    const tr = tradesFromFills(fills2[w.addr] || []).filter((t) => t.close && t.en.length);
    TR[w.addr] = tr;
    for (const t of tr) {
      const lag = copyLag(t, w.eq, 0);
      if (lag !== null) IV.push({ who: w.addr, coin: t.coin, dir: t.dir, a: t.open + lag, b: t.close });
    }
  }
  const rows2 = [];
  for (const w of wallets2) for (const t of TR[w.addr]) {
    const lag = copyLag(t, w.eq, react);
    if (lag === null) continue;
    const r = lateCopyR(t, candles2[t.coin], lag, 2.5, H2);
    if (typeof r !== "number") continue;
    const t0 = t.open + lag, at = IV.filter((x) => x.who !== w.addr && x.coin === t.coin && x.a <= t0 && t0 < x.b);
    const withN = new Set(at.filter((x) => x.dir === t.dir).map((x) => x.who)).size, against = new Set(at.filter((x) => x.dir !== t.dir).map((x) => x.who)).size;
    rows2.push({ who: w.name || w.addr, addr: w.addr, coin: t.coin, dir: t.dir, t0, close: t.close, r, withN, against });
  }
  return rows2;
}

// src/scalp.js
var D2 = 864e5;
var PAPER = { lagMs: 9e4, stop: 0.04, minN: 15, minAvg: 0.05, maxDrop: 8 };
function sideCost(coin, grow = /* @__PURE__ */ new Set()) {
  const fee = coin.includes(":") ? grow.has(coin) ? 9e-5 : 9e-4 : 45e-5;
  return fee + (/^(BTC|ETH|SOL|HYPE)$/.test(coin) ? 3e-5 : coin.startsWith("xyz:") ? 1e-4 : 15e-5);
}
var idxAt = (k, t) => {
  let lo = 0, hi = k.length - 1;
  if (hi < 0) return -1;
  while (lo < hi) {
    const m = lo + hi + 1 >> 1;
    if (k[m].t <= t) lo = m;
    else hi = m - 1;
  }
  return t >= k[lo].t && t < k[lo].t + k[lo].w ? lo : -1;
};
var priceIn = (b, t) => b.o + (b.c - b.o) * (t - b.t) / b.w;
function scalpCopy(tr, sigT, k, cost, o = PAPER) {
  const t0 = sigT + o.lagMs, t1 = tr.close + o.lagMs;
  if (!tr.close || tr.close <= t0) return null;
  const i = idxAt(k, t0), j = idxAt(k, t1);
  if (i < 0 || j < 0) return null;
  const e = priceIn(k[i], t0), stop = e * (1 - tr.dir * o.stop);
  let x = null, end = t1;
  for (let n = i + 1; n <= j; n++) if (tr.dir > 0 ? k[n].l <= stop : k[n].h >= stop) {
    x = tr.dir > 0 ? Math.min(stop, k[n].o) : Math.max(stop, k[n].o);
    end = k[n].t + k[n].w;
    break;
  }
  if (x === null) x = priceIn(k[j], t1);
  return { t0, close: end, r: ((x / e - 1) * tr.dir - 2 * cost) / o.stop };
}
function paperStats(rows2) {
  const r = [...rows2].sort((a, b) => a.close - b.close).map((x) => x.r), n = r.length;
  let s = 0, pk = 0, drop = 0;
  for (const x of r) {
    s += x;
    pk = Math.max(pk, s);
    drop = Math.max(drop, pk - s);
  }
  return { n, avg: n ? s / n : null, sum: s, win: n ? r.filter((x) => x > 0).length / n : null, drop };
}
function paperVerdict(s) {
  if (s.n < PAPER.minN) return { pass: false, why: `only ${s.n} copies, needs ${PAPER.minN}` };
  if (s.avg < PAPER.minAvg) return { pass: false, why: `averaged ${s.avg.toFixed(2)}R, needs +${PAPER.minAvg}R` };
  if (s.drop > PAPER.maxDrop) return { pass: false, why: `worst drop ${s.drop.toFixed(1)}R, limit ${PAPER.maxDrop}R` };
  return { pass: true, why: `${s.n} copies at +${s.avg.toFixed(2)}R, worst drop ${s.drop.toFixed(1)}R` };
}
var fmt = (v) => v === null ? "-" : (v >= 0 ? "+" : "\u2212") + Math.abs(v).toFixed(2) + "R";
function paperReport({ cfg, res, now, done = null }) {
  const total = Math.round((cfg.end - cfg.start) / D2), day = Math.min(total, Math.floor((now - cfg.start) / D2) + 1), over = now >= cfg.end;
  const lines = ["### Scalper paper test", `Paper only, no money. Copied 90 seconds late, 4% stop, Jacob's real fees. Day ${day} of ${total}. To pass: ${PAPER.minN}+ copies, +${PAPER.minAvg}R or better on average, worst drop ${PAPER.maxDrop}R or less.`, ""];
  if (done) {
    lines.push(`Finished ${done.d}. ${done.text}`);
    return { lines, msg: null, flag: null, final: done };
  }
  lines.push("| Scalper | Copies | Avg | Won | Total | Worst drop |", "|---|---|---|---|---|---|");
  const st = res.map((x) => ({ ...x, s: paperStats(x.rows) }));
  for (const x of st) lines.push(x.error ? `| ${x.name} | could not be read today | | | | |` : `| ${x.name} | ${x.s.n} | ${fmt(x.s.avg)} | ${x.s.n ? Math.round(x.s.win * 100) + "%" : "-"} | ${fmt(x.s.sum)} | ${x.s.drop.toFixed(1)}R |`);
  const short = st.map((x) => `${x.name} ${x.error ? "not read" : x.s.n ? x.s.n + " at " + fmt(x.s.avg) : "none yet"}`).join(", ");
  if (!over || st.some((x) => x.error)) return { lines, msg: `Scalper paper test, day ${day} of ${total}: ${short}.`, flag: null, final: null };
  const v = st.map((x) => ({ name: x.name, ...paperVerdict(x.s) })), text = v.map((x) => `${x.name} ${x.pass ? "PASSED" : "failed"} (${x.why})`).join(". ") + ".";
  return { lines, msg: null, flag: `The scalper paper test is done. ${text}${v.some((x) => x.pass) ? " The plan was to start whoever passed at 0.5% a trade. Your call." : " None earned real money."}`, final: { d: new Date(now).toISOString().slice(0, 10), text } };
}

// src/ideadesk.js
var D3 = 864e5;
var mean = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
var fmtR = (v) => v === null || v === void 0 || Number.isNaN(v) ? "-" : (v >= 0 ? "+" : "\u2212") + Math.abs(v).toFixed(2) + "R";
var dayStr = (ms) => new Date(ms).toISOString().slice(0, 10);
var RULES = {
  minJudge: 6,
  // fewer forward copies than this: too early to say anything
  benchAvg: -0.15,
  benchN: 8,
  // a copied mentor averaging this or worse over 8+ forward copies
  coldSum: -3,
  coldN: 6,
  // or his last 6 forward copies adding up to this or worse
  readyAvg: 0.3,
  readyN: 8,
  readyWin: 0.5,
  // a watch-list trader whose forward record backs promoting him
  hotAvg: 0.3,
  dialDownN: 15,
  // all copied mentors, last 30 days: negative over 15+ copies -> step copy risk down (Jacob's rule, Dec 19)
  dialUpN: 40,
  dialUpAvg: 0.3,
  dialUpDays: 60,
  // positive over 40+ copies and 60+ days of tracking -> copies have earned a bigger share
  deckAtr: 0.75,
  // "on deck": within this many daily ATRs of a fresh 20-day closing breakout
  sysWarnN: 10,
  sysWarnAvg: -0.3
};
function fnv(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}
var MARK = "<!--IDEADESK-STATE ";
function packState(state2) {
  const body = JSON.stringify(state2);
  return `${MARK}${fnv(body)} ${body} -->`;
}
function readState(doc2) {
  const line = String(doc2 || "").split("\n").find((l) => l.startsWith(MARK));
  if (!line) return null;
  const m = line.match(/^<!--IDEADESK-STATE ([0-9a-f]{8}) (.*) -->\s*$/);
  if (!m || fnv(m[2]) !== m[1]) throw new Error("STATE DAMAGED");
  try {
    return JSON.parse(m[2]);
  } catch {
    throw new Error("STATE DAMAGED");
  }
}
function freshState(now, start = now) {
  return { v: 1, start, tracked: {}, old: {}, foldedTo: 0, days: [] };
}
function trackNames(state2, list2, now) {
  const seen = /* @__PURE__ */ new Set();
  const put = (m, role) => {
    if (!m || !m.name) return;
    seen.add(m.name);
    const t = state2.tracked[m.name] ||= { from: now };
    t.role = role;
    delete t.goneAt;
  };
  for (const m of list2 && list2.mentors || []) put(m, "mentor");
  for (const m of list2 && list2.watch || []) put(m, "watch");
  for (const [n, t] of Object.entries(state2.tracked)) if (!seen.has(n) && !t.goneAt) {
    t.goneAt = now;
    t.role = "gone";
  }
  return state2;
}
function sourceStats(rows2, old = null) {
  const r = [...rows2].sort((a, b) => a.close - b.close).map((x) => x.r);
  const n = r.length + (old ? old.n : 0), sum = r.reduce((s, x) => s + x, 0) + (old ? old.sum : 0), wins = r.filter((x) => x > 0).length + (old ? old.wins : 0);
  return { n, avg: n ? sum / n : null, sum, win: n ? wins / n : null, last5: r.slice(-5), lastSum: r.length >= RULES.coldN ? r.slice(-RULES.coldN).reduce((s, x) => s + x, 0) : null };
}
function lineupStatus(name, role, s) {
  if (role === "mentor") {
    if (s.n < RULES.minJudge) return { status: "too early" };
    if (s.lastSum !== null && s.lastSum <= RULES.coldSum) return { status: "COLD", flag: `${name} is cold: his last ${RULES.coldN} copies add up to ${fmtR(s.lastSum)}. Worth pausing his auto-copy until Sunday's audit.` };
    if (s.n >= RULES.benchN && s.avg <= RULES.benchAvg) return { status: "BENCH", flag: `${name} is losing since we started copying him: ${s.n} copies at ${fmtR(s.avg)}. Worth pausing his auto-copy until Sunday's audit.` };
    if (s.n >= RULES.benchN && s.avg >= RULES.hotAvg) return { status: "hot" };
    return { status: "ok" };
  }
  if (role === "watch") {
    if (s.n >= RULES.readyN && s.avg >= RULES.readyAvg && s.win >= RULES.readyWin) return { status: "READY", flag: `${name} (watch list) has earned a look: ${s.n} copies at ${fmtR(s.avg)}, ${Math.round(s.win * 100)}% won, all since we started tracking him. Worth adding as a copy mentor.` };
    return { status: s.n ? "tracking" : "no trades yet" };
  }
  return { status: "off the list" };
}
function riskDial(mentorRows, now, startedAt) {
  const m = mentorRows.filter((x) => x.close >= now - 30 * D3), a = mean(m.map((x) => x.r));
  if (m.length >= RULES.dialDownN && a < 0) return `Copies as a group are negative this month (${m.length} copies at ${fmtR(a)}). Your rule from Dec 19: step copy risk down a notch until they recover.`;
  const all = mean(mentorRows.map((x) => x.r));
  if (mentorRows.length >= RULES.dialUpN && all >= RULES.dialUpAvg && now - startedAt >= RULES.dialUpDays * D3) return `Copies have held up on new trades for ${Math.floor((now - startedAt) / D3)} days (${mentorRows.length} copies at ${fmtR(all)}). They have earned a bigger share of risk if you want it.`;
  return null;
}
function onDeck(items) {
  const out = [];
  for (const it of items) {
    if (!it || !it.atr || !it.px) continue;
    if (it.kind === "ticket") {
      out.push({ mkt: it.mkt, side: it.side, away: 0, level: it.P, live: true, stop: it.S });
      continue;
    }
    const up = (it.nextUp - it.px) / it.atr, dn = (it.px - it.nextDown) / it.atr;
    if (up <= RULES.deckAtr) out.push({ mkt: it.mkt, side: "LONG", away: up, level: it.nextUp });
    if (dn <= RULES.deckAtr) out.push({ mkt: it.mkt, side: "SHORT", away: dn, level: it.nextDown });
  }
  return out.sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0) || a.away - b.away);
}
function sharedIdeas(holds2) {
  const g = {};
  for (const h of holds2) (g[h.coin] ||= { LONG: /* @__PURE__ */ new Set(), SHORT: /* @__PURE__ */ new Set() })[h.side].add(h.who);
  const out = [];
  for (const [coin, s] of Object.entries(g)) for (const side of ["LONG", "SHORT"]) {
    const w = s[side], a = s[side === "LONG" ? "SHORT" : "LONG"];
    if (w.size >= 2 && w.size > a.size) out.push({ coin, side, who: [...w], against: [...a] });
  }
  return out.sort((x, y) => y.who.length - x.who.length);
}
function foldOld(state2, rows2, now) {
  const cut = now - 180 * D3;
  for (const x of rows2) if (x.close >= (state2.foldedTo || 0) && x.close < cut) {
    const o = state2.old[x.who] ||= { n: 0, sum: 0, wins: 0 };
    o.n++;
    o.sum += x.r;
    if (x.r > 0) o.wins++;
  }
  if (cut > (state2.foldedTo || 0)) state2.foldedTo = cut;
  return rows2.filter((x) => x.close >= cut);
}
var coinName = (c) => String(c).replace(/^[a-z0-9]+:/i, "");
var sideWord = (d) => d === 1 || d === "LONG" ? "long" : "short";
function buildReport({ state: state2, now, rows: rows2, open: open2, tickets: tickets2, deck, breakNow: breakNow2, shared, notes: notes2 = [], paper: paper2 = null }) {
  const L = [], P = (s = "") => L.push(s), today = dayStr(now), flags = [];
  const names = Object.entries(state2.tracked).filter(([, t]) => t.role !== "gone").sort((a, b) => (a[1].role === "mentor" ? 0 : 1) - (b[1].role === "mentor" ? 0 : 1));
  const table = [];
  for (const [name, t] of names) {
    const s = sourceStats(rows2.filter((x) => x.who === name), state2.old[name]), st = lineupStatus(name, t.role, s);
    if (st.flag) flags.push(st.flag);
    table.push(`| ${name} | ${t.role === "mentor" ? "copied" : "watch"} | ${dayStr(t.from).slice(5)} | ${s.n} | ${fmtR(s.avg)} | ${s.n ? Math.round(s.win * 100) + "%" : "-"} | ${s.last5.map((x) => x > 0 ? "W" : "L").join("") || "-"} | ${st.status} |`);
  }
  const mentorNames = new Set(names.filter(([, t]) => t.role === "mentor").map(([n]) => n));
  const mRows = rows2.filter((x) => mentorNames.has(x.who)), dial = riskDial(mRows, now, state2.start);
  if (dial) flags.push(dial);
  const sys = {};
  for (const k of ["BREAK", "D20"]) {
    const c = tickets2.filter((x) => x.sys === k && !x.open).map((x) => x.r);
    sys[k] = { n: c.length, avg: mean(c) };
    if (c.length >= RULES.sysWarnN && sys[k].avg <= RULES.sysWarnAvg) flags.push(`${k} tickets are losing on new signals: ${c.length} at ${fmtR(sys[k].avg)}. The monthly edge check has the final say; worth a look before then.`);
  }
  if (paper2 && paper2.flag) flags.push(paper2.flag);
  P(`# Idea desk`);
  P(`Updated ${today} by the scheduled task "Daily idea desk". It scores every call on trades made after the source was picked (forward only), lists today's ideas, and flags changes worth making. It changes nothing itself. Runner: bot/ideadesk.mjs in the app's repo. Rules are fixed in src/ideadesk.js (RULES).`);
  P("");
  P(`## ${today}`);
  P(flags.length ? `**Needs you (${flags.length}):**` : "**Nothing needs you.** The lineup stands.");
  for (const f of flags) P(`- ${f}`);
  P("");
  P("### Lineup, on new trades only");
  P("Closed copies at server speed (copy 15 minutes after his position reaches 2% of his account, stop 2.5x the 4H ATR, out when he is out), in R after costs.");
  P("");
  P("| Source | Role | Since | Copies | Avg | Won | Last 5 | Status |");
  P("|---|---|---|---|---|---|---|---|");
  for (const t of table) P(t);
  const mAll = sourceStats(mRows);
  P("");
  P(mAll.n ? `All copied mentors together: ${mAll.n} copies at ${fmtR(mAll.avg)}, ${Math.round(mAll.win * 100)}% won.` : "All copied mentors together: no copy has closed yet since tracking began.");
  const sysTxt = (k) => sys[k].n ? `${k} ${sys[k].n} closed at ${fmtR(sys[k].avg)}` : `${k} none closed yet`;
  P(`System tickets since ${dayStr(state2.start)}: ${sysTxt("BREAK")}, ${sysTxt("D20")}.`);
  if (paper2) {
    P("");
    for (const l of paper2.lines) P(l);
  }
  P("");
  P("### Ideas right now");
  const liveT = deck.filter((x) => x.live), near = deck.filter((x) => !x.live);
  P(liveT.length ? `- **D20 tickets live:** ${liveT.map((x) => `${x.mkt} ${sideWord(x.side)} (stop ${Number(x.stop.toPrecision(5))})`).join(", ")}.` : "- D20 tickets live: none.");
  P(near.length ? `- **On deck for the next daily close:** ${near.slice(0, 6).map((x) => `${x.mkt} ${sideWord(x.side)} ${x.away <= 0 ? "(already past the line, needs to close there)" : `(${x.away.toFixed(1)} ATR away)`}`).join(", ")}.` : "- On deck for the next daily close: nothing within reach.");
  if (breakNow2.length) P(`- **BREAK:** ${breakNow2.map((x) => `${x.mkt} ${sideWord(x.side)} ${x.kind === "ticket" ? "ticket live" : "waiting on the 4H close"}`).join(", ")}.`);
  P(shared.length ? `- **Traders agreeing now:** ${shared.slice(0, 5).map((x) => `${coinName(x.coin)} ${sideWord(x.side)} (${x.who.join(", ")}${x.against.length ? "; against: " + x.against.join(", ") : ""})`).join("; ")}.` : "- Traders agreeing now: no trade has two of them on the same side.");
  const openM = open2.filter((x) => mentorNames.has(x.who));
  P(openM.length ? `- **Open copies from mentors:** ${openM.map((x) => `${x.who} ${coinName(x.coin)} ${sideWord(x.dir)} ${fmtR(x.r)}`).join(", ")}.` : "- Open copies from mentors: none that started after tracking began.");
  const openT = tickets2.filter((x) => x.open);
  if (openT.length) P(`- **Open system tickets:** ${openT.map((x) => `${x.sys} ${x.mkt} ${sideWord(x.side)} ${fmtR(x.r)}`).join(", ")}.`);
  const dayC = rows2.filter((x) => x.close >= now - D3), dayT = tickets2.filter((x) => !x.open && x.exitT >= now - D3);
  P("");
  P("### Graded in the last 24 hours");
  if (!dayC.length && !dayT.length) P("No call closed.");
  for (const x of dayC) P(`- ${x.who} ${coinName(x.coin)} ${sideWord(x.dir)}: ${fmtR(x.r)}`);
  for (const x of dayT) P(`- ${x.sys} ${x.mkt} ${sideWord(x.side)}: ${fmtR(x.r)}`);
  for (const n of notes2) {
    P("");
    P(`Note: ${n}`);
  }
  const line = `${today}: ${flags.length ? flags.length + " flagged" : "nothing flagged"}; mentors ${mAll.n} copies${mAll.n ? " at " + fmtR(mAll.avg) : ""}; D20 ${sys.D20.n}${sys.D20.n ? " at " + fmtR(sys.D20.avg) : ""}; BREAK ${sys.BREAK.n}${sys.BREAK.n ? " at " + fmtR(sys.BREAK.avg) : ""}.`;
  state2.days = [{ d: today, line }, ...(state2.days || []).filter((x) => x.d !== today)].slice(0, 14);
  if (state2.days.length > 1) {
    P("");
    P("### Earlier days");
    for (const x of state2.days.slice(1)) P(`- ${x.line}`);
  }
  P("");
  P("Not licensed financial advice.");
  P("");
  P(packState(state2));
  const best = names.length ? names.map(([n, t]) => ({ n, role: t.role, s: sourceStats(rows2.filter((x) => x.who === n), state2.old[n]) })).filter((x) => x.s.n >= 3).sort((a, b) => b.s.avg - a.s.avg)[0] : null;
  const msg = [];
  msg.push(flags.length ? `Needs you: ${flags.join(" ")}` : "Idea desk: nothing needs you. The lineup stands.");
  msg.push(mAll.n ? `Mentors on new trades: ${mAll.n} copies at ${fmtR(mAll.avg)}${best ? `. Best so far: ${best.n} ${fmtR(best.s.avg)} over ${best.s.n}` : ""}.` : `Mentors on new trades: none closed yet (tracking since ${dayStr(state2.start).slice(5)}).`);
  if (paper2 && paper2.msg) msg.push(paper2.msg);
  if (liveT.length) msg.push(`Live tickets: ${liveT.map((x) => `${x.mkt} ${sideWord(x.side)}`).join(", ")}.`);
  if (near.length) msg.push(`On deck tonight: ${near.slice(0, 4).map((x) => `${x.mkt} ${sideWord(x.side)}`).join(", ")}.`);
  if (shared.length) msg.push(`Traders agree on: ${shared.slice(0, 3).map((x) => `${coinName(x.coin)} ${sideWord(x.side)}`).join(", ")}.`);
  if (dayC.length || dayT.length) msg.push(`Closed today: ${[...dayC.map((x) => `${coinName(x.coin)} ${fmtR(x.r)}`), ...dayT.map((x) => `${x.mkt} ${fmtR(x.r)}`)].slice(0, 5).join(", ")}.`);
  msg.push("Not licensed financial advice.");
  return { doc: L.join("\n") + "\n", message: msg.join("\n"), flags };
}

// tools/ideadesk.mjs
var H3 = 36e5;
var D4 = 864e5;
var NOW = Date.now();
var arg = (k) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : null;
};
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function post(b) {
  for (let k = 0; k < 5; k++) {
    try {
      const r = await fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
      if (r.ok) return await r.json();
    } catch {
    }
    await sleep(2500 * (k + 1));
  }
  throw new Error("Hyperliquid not answering: " + b.type);
}
var candles = async (coin, iv, days2) => closed(await post({ type: "candleSnapshot", req: { coin, interval: iv, startTime: NOW - days2 * D4, endTime: NOW } }), NOW);
var state;
if (process.argv.includes("--fresh")) {
  const s = arg("--start");
  state = freshState(NOW, s ? Date.parse(s + "T00:00:00Z") : NOW);
} else {
  const f = arg("--in");
  if (!f) {
    console.error("usage: node ideadesk.mjs --in desk.md --out desk-new.md");
    process.exit(2);
  }
  try {
    state = readState(readFileSync(f, "utf8"));
  } catch (e) {
    console.error(String(e.message || e) + ": the saved state line in " + f + " does not match its checksum. Copy the doc again exactly.");
    process.exit(2);
  }
  if (!state) {
    console.error("NO STATE: " + f + " has no saved state line. Do not start fresh; tell Jacob.");
    process.exit(2);
  }
}
var outF = arg("--out") || "desk-new.md";
var notes = [];
var list = await (await fetch("https://raw.githubusercontent.com/jacobetwotwo-ai/onetap/main/mentors.json?x=" + NOW)).json();
if (!list || !Array.isArray(list.mentors)) throw new Error("mentors.json could not be read");
var firstRun = !Object.keys(state.tracked).length;
trackNames(state, list, firstRun ? state.start : NOW);
var wallets = [...list.mentors, ...list.watch || []].filter((m) => m.name && m.addr).map((m) => ({ addr: m.addr.toLowerCase(), name: m.name }));
var days = Math.min(185, Math.ceil((NOW - state.start) / D4) + 5);
async function fillsOf(addr) {
  const out = [];
  let s = NOW - days * D4;
  for (let k = 0; k < 40; k++) {
    const f = await post({ type: "userFillsByTime", user: addr, startTime: s, aggregateByTime: true }) || [];
    out.push(...f);
    if (f.length < 2e3) break;
    s = Math.max(...f.map((x) => x.time)) + 1;
    await sleep(300);
  }
  return out;
}
var fills = {};
var holds = [];
for (const w of wallets) {
  try {
    fills[w.addr] = await fillsOf(w.addr);
    const [a, b, sp] = await Promise.all([post({ type: "clearinghouseState", user: w.addr }), post({ type: "clearinghouseState", user: w.addr, dex: "xyz" }).catch(() => null), post({ type: "spotClearinghouseState", user: w.addr }).catch(() => null)]);
    const chs = [a, b].filter((x) => x && x.marginSummary);
    w.eq = chs.reduce((t, x) => t + Number(x.marginSummary.accountValue), 0) + (sp && sp.balances || []).filter((x) => x.coin === "USDC").reduce((t, x) => t + Number(x.total), 0);
    for (const ch of chs) for (const ap of ch.assetPositions || []) {
      const p = ap.position, szi = Number(p.szi), pv = Math.abs(Number(p.positionValue));
      if (szi && w.eq > 0 && pv >= 0.02 * w.eq) holds.push({ who: w.name, coin: p.coin, side: szi > 0 ? "LONG" : "SHORT" });
    }
  } catch (e) {
    fills[w.addr] = [];
    w.eq = 0;
    notes.push(`${w.name} could not be read today, so his numbers are unchanged from what the data shows.`);
  }
  await sleep(250);
}
var cs = {};
for (const c of new Set(Object.values(fills).flat().map((f) => f.coin).filter((c2) => !c2.startsWith("@") && !c2.includes("/")))) {
  try {
    cs[c] = (await post({ type: "candleSnapshot", req: { coin: c, interval: "1h", startTime: NOW - (days + 16) * D4, endTime: NOW } }) || []).map((x) => ({ t: x.t, h: +x.h, l: +x.l, c: +x.c })).filter((x) => x.t + H3 <= NOW);
  } catch {
    cs[c] = [];
  }
  await sleep(150);
}
var from = (name) => state.tracked[name] ? state.tracked[name].from : Infinity;
var live = wallets.filter((w) => w.eq > 0);
var rows = crowdRows(live, fills, cs).filter((x) => x.t0 >= from(x.who)).map((x) => ({ who: x.who, coin: x.coin, dir: x.dir, t0: x.t0, close: x.close, r: x.r, withN: x.withN, against: x.against }));
rows = foldOld(state, rows, NOW);
var open = [];
for (const w of live) for (const t of tradesFromFills(fills[w.addr]).filter((t2) => !t2.close && t2.en.length)) {
  const lag = copyLag(t, w.eq, 15 * 6e4);
  if (lag === null || t.open + lag < from(w.name)) continue;
  const r = lateCopyR({ ...t, close: NOW }, cs[t.coin], lag, 2.5, H3);
  if (typeof r === "number") open.push({ who: w.name, coin: t.coin, dir: t.dir, t0: t.open + lag, r });
}
var FEE = { BTC: 45e-5, GOLD: 9e-4 };
function breakExit(B, i, side, P, S, L3, mkt) {
  const d = side === "LONG" ? 1 : -1, R = Math.abs(P - S);
  let stop = S, rem = 1, real = 0, be = false, part = false, k = i + 1;
  for (; k < B.length; k++) {
    const b = B[k];
    if (d > 0 ? b.l <= stop : b.h >= stop) {
      const px = d > 0 ? Math.min(stop, b.o) : Math.max(stop, b.o);
      real += rem * d * (px - P) / R;
      break;
    }
    if (!be && (d > 0 ? b.c < L3 : b.c > L3)) {
      real += rem * d * (b.c - P) / R;
      break;
    }
    if (!be && (d > 0 ? b.h >= P + R : b.l <= P - R)) {
      be = true;
      stop = P;
    }
    if (!part && (d > 0 ? b.h >= P + 2 * R : b.l <= P - 2 * R)) {
      real += 2 / 3;
      rem = 2 / 3;
      part = true;
    }
    if (part && k >= 4) {
      const j = k - 2, w = [j - 2, j - 1, j + 1, j + 2].map((x) => B[x]);
      if (d > 0 && w.every((x) => B[j].l < x.l) && stop < B[j].l && B[j].l < b.c) stop = B[j].l;
      if (d < 0 && w.every((x) => B[j].h > x.h) && stop > B[j].h && B[j].h > b.c) stop = B[j].h;
    }
  }
  if (k >= B.length) return { open: true, r: real + rem * d * (B[B.length - 1].c - P) / R };
  const hold = k - i, cost = (2 * FEE[mkt] + 3e-4) * P / R + (d > 0 ? 5e-5 * hold * P / R : 0);
  return { r: real - cost, exitT: B[k].T };
}
var sdays = Math.max(12, Math.ceil((NOW - state.start) / D4) + 3);
var tickets = [];
var breakNow = [];
var d20Now = [];
var [mids, midsx] = await Promise.all([post({ type: "allMids" }), post({ type: "allMids", dex: "xyz" }).catch(() => ({}))]);
var mid = (coin) => Number((coin.startsWith("xyz:") ? midsx : mids)[coin] || 0) || null;
for (const m of BREAK_MKTS) {
  try {
    const B = await candles(MARKETS[m], "4h", sdays + 25), Dd = await candles(MARKETS[m], "1d", sdays + 140);
    await sleep(250);
    let busyTill = 0;
    for (let j = 125; j < B.length; j++) {
      const now = B[j].T + 1;
      if (now < state.start || now < busyTill) continue;
      const c4 = B.slice(j - 119, j + 1), dd = Dd.filter((x) => x.T < now).slice(-130);
      for (const it of scanBreak(m, c4, dd, B[j].c, now)) {
        if (it.kind !== "ticket") continue;
        const x = breakExit(B, j, it.side, B[j].c, it.S, it.L3, m);
        tickets.push({ sys: "BREAK", mkt: m, side: it.side, entryT: now, ...x });
        busyTill = x.open ? Infinity : x.exitT;
        break;
      }
    }
    const px = mid(MARKETS[m]) || B[B.length - 1].c;
    for (const it of scanBreak(m, B.slice(-120), Dd.slice(-130), px, NOW)) if (it.kind === "ticket" || it.kind === "ready") breakNow.push({ mkt: m, side: it.side, kind: it.kind });
  } catch {
    notes.push(`BREAK ${m} could not be replayed today.`);
  }
}
for (const m of D20_MKTS) {
  try {
    const C = await candles(MARKETS[m], "1d", sdays + 140);
    await sleep(200);
    for (let i = 42; i < C.length; i++) {
      if (C[i].T + 1 < state.start) continue;
      const it = scanD20(m, C.slice(0, i + 1), C[i].c, C[i].T + 2);
      if (!it.side || it.kind !== "ticket") continue;
      const d = it.side === "LONG" ? 1 : -1, P = C[i].c, S = it.S, R = Math.abs(P - S);
      let k = i + 1, px = null;
      for (; k < C.length; k++) {
        const b = C[k];
        if (d > 0 ? b.l <= S : b.h >= S) {
          px = d > 0 ? Math.min(S, b.o) : Math.max(S, b.o);
          break;
        }
        const prev = C.slice(k - D20_EXIT, k).map((x) => x.c);
        if (d > 0 ? b.c < Math.min(...prev) : b.c > Math.max(...prev)) {
          px = b.c;
          break;
        }
      }
      if (px === null) {
        tickets.push({ sys: "D20", mkt: m, side: it.side, entryT: C[i].T, open: true, r: d * ((mid(MARKETS[m]) || C[C.length - 1].c) - P) / R });
        break;
      }
      const cost = 12e-4 * P / R + (d > 0 ? 3e-4 * (k - i) * P / R : 0);
      tickets.push({ sys: "D20", mkt: m, side: it.side, entryT: C[i].T, exitT: C[k].T, r: d * (px - P) / R - cost });
      i = k;
    }
    const last = C[C.length - 1];
    if (last && NOW - last.T < 2 * D4) {
      const it = scanD20(m, C, mid(MARKETS[m]) || last.c, NOW);
      if (it && it.kind !== "err") d20Now.push(it);
    }
  } catch {
    notes.push(`D20 ${m} could not be replayed today.`);
  }
}
var paper = null;
try {
  let cfg = null;
  if (arg("--paper")) cfg = JSON.parse(readFileSync(arg("--paper"), "utf8"));
  else {
    const pr = await fetch("https://raw.githubusercontent.com/jacobetwotwo-ai/onetap/main/paper.json?x=" + NOW);
    cfg = pr.ok ? await pr.json() : null;
  }
  if (cfg && Array.isArray(cfg.traders) && state.paper && state.paper.d) paper = paperReport({ cfg, res: [], now: NOW, done: state.paper });
  else if (cfg && Array.isArray(cfg.traders)) {
    const xm = await post({ type: "meta", dex: "xyz" }), grow = new Set((xm.universe || []).filter((u) => u.growthMode === "enabled").map((u) => u.name)), kc = {}, res = [];
    const bars = async (coin) => {
      if (kc[coin]) return kc[coin];
      const get = async (iv, w, d) => (await post({ type: "candleSnapshot", req: { coin, interval: iv, startTime: Math.max(cfg.start - 36e5, NOW - d * D4), endTime: NOW } }) || []).map((x) => ({ t: x.t, w, o: +x.o, h: +x.h, l: +x.l, c: +x.c }));
      const five = await get("5m", 3e5, 17.2);
      await sleep(250);
      const one = await get("1m", 6e4, 3.4);
      await sleep(250);
      const cut = one.length ? Math.ceil(one[0].t / 3e5) * 3e5 : Infinity;
      return kc[coin] = [...five.filter((b) => b.t + b.w <= cut), ...one.filter((b) => b.t >= cut)];
    };
    for (const w of cfg.traders) {
      try {
        const f = [];
        let s = cfg.start - 6 * 36e5;
        for (let k = 0; k < 12; k++) {
          const x = await post({ type: "userFillsByTime", user: w.addr, startTime: s, aggregateByTime: true }) || [];
          f.push(...x);
          if (x.length < 2e3) break;
          s = Math.max(...x.map((y) => y.time)) + 1;
          await sleep(400);
        }
        const [a, b, sp] = await Promise.all([post({ type: "clearinghouseState", user: w.addr }), post({ type: "clearinghouseState", user: w.addr, dex: "xyz" }), post({ type: "spotClearinghouseState", user: w.addr })]);
        const eq = Math.max(+a.marginSummary.accountValue + +(b && b.marginSummary && b.marginSummary.accountValue || 0), +((sp && sp.balances || []).find((x) => x.coin === "USDC") || {}).total || 0), out = [];
        for (const t of tradesFromFills(f)) {
          if (!t.close || !t.en.length) continue;
          const lag = copyLag(t, eq || w.eq, 0);
          if (lag === null || t.open + lag < cfg.start || t.open + lag >= cfg.end) continue;
          const r = scalpCopy(t, t.open + lag, await bars(t.coin), sideCost(t.coin, grow));
          if (r) out.push({ ...r, coin: t.coin });
        }
        res.push({ name: w.name, rows: out });
      } catch (e) {
        res.push({ name: w.name, rows: [], error: String(e.message || e).slice(0, 80) });
      }
      await sleep(300);
    }
    paper = paperReport({ cfg, res, now: NOW });
    if (paper.final) state.paper = paper.final;
  }
} catch (e) {
  notes.push("The scalper paper test could not be scored today. It is scored from scratch each day, so nothing is lost.");
}
var { doc, message } = buildReport({ state, now: NOW, rows, open, tickets, deck: onDeck(d20Now), breakNow, shared: sharedIdeas(holds), notes, paper });
if (/0x[0-9a-fA-F]{40}/.test(doc + message)) throw new Error("an address reached the report; nothing written");
writeFileSync(outF, doc);
console.log(message);
