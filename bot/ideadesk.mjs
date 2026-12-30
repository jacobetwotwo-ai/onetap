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

// src/nqwatch.js
var DAY = 1440;
var F = Math.floor;
var tod = (t) => (t % DAY + DAY) % DAY;
var NQW = { stopPts: 10, T: 6, oneSided: 0.2, w0: 585, w1: 690, life: 120, costPts: 1, age: 7, soup0: 480, soup1: 720 };
var fmtNY = null;
function nyMin(ms) {
  fmtNY ||= new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
  const p = {};
  for (const x of fmtNY.formatToParts(ms)) p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) / 6e4;
}
var inSession = (e) => {
  const d = new Date(e * 6e4).getUTCDay(), h = tod(e);
  return !(d === 6 || d === 5 && h >= 1020 || d === 0 && h < 1080 || h >= 1020 && h < 1080);
};
var agg = (b, ms, off) => {
  const r = [];
  let p = null;
  for (let i = 0; i < b.length / 5; i++) {
    const z = i * 5, t = F((b[z] - off) / ms) * ms + off;
    if (!p || p.t !== t) r.push(p = { t, o: b[z + 1], h: b[z + 2], l: b[z + 3], c: b[z + 4], a: i, z: i });
    else {
      p.h = Math.max(p.h, b[z + 2]);
      p.l = Math.min(p.l, b[z + 3]);
      p.c = b[z + 4];
      p.z = i;
    }
  }
  return r;
};
function prep(b) {
  const X = { b, n: b.length / 5, q: agg(b, 15, 0), f: agg(b, 240, 120) }, f = X.f;
  X.A = [];
  let w = [], s = 0;
  for (const x of X.q) {
    X.A.push(w.length >= 260 ? s / 260 : 0);
    const t = tod(x.t);
    if (t >= 570 && t < 960) {
      w.push(x.h - x.l);
      s += x.h - x.l;
      if (w.length > 260) s -= w.shift();
    }
  }
  X.zone = [];
  for (let k = 2; k < f.length; k++) for (const d of [1, -1]) {
    if (d > 0 ? f[k].l > f[k - 2].h : f[k].h < f[k - 2].l) {
      const n = d > 0 ? f[k].l : f[k].h, F0 = d > 0 ? f[k - 2].h : f[k - 2].l;
      X.zone.push({ d, k, L: [n, (n + F0) / 2], F: F0 });
    }
    for (let j = k - 1; j >= Math.max(1, k - 5); j--) {
      if ((f[j].c - f[j].o) * d >= 0) continue;
      const N = d > 0 ? f[j].h : f[j].l, G = d > 0 ? f[j].l : f[j].h;
      if ((f[k].c - N) * d > 0 && !f.slice(j + 1, k).some((x) => (x.c - N) * d > 0)) X.zone.push({ d, k, L: [N, (N + G) / 2], F: G });
      break;
    }
  }
  X.gap = [];
  const q = X.q;
  for (let k = 2; k < q.length; k++) for (const d of [1, -1]) if (d > 0 ? q[k].l > q[k - 2].h : q[k].h < q[k - 2].l) {
    const n = d > 0 ? q[k].l : q[k].h;
    let x = Infinity;
    for (let i = k + 1; i < Math.min(q.length, k + 97); i++) if (d > 0 ? q[i].l < n : q[i].h > n) {
      x = i;
      break;
    }
    X.gap.push({ k, d, n, x });
  }
  X.e4 = [];
  let e = f.length ? f[0].c : 0;
  for (const x of f) {
    e += (x.c - e) * 2 / 21;
    X.e4.push(e);
  }
  return X;
}
function walk(X, fi, d, e, R, T, end, lim) {
  const b = X.b, sp = e - d * R, tp = e + d * T * R;
  for (let k = fi; k < X.n; k++) {
    const z2 = k * 5;
    if (b[z2] >= end) return { g: (b[z2 + 1] - e) * d / R, k, x: "time" };
    if (d > 0 ? b[z2 + 3] <= sp : b[z2 + 2] >= sp) {
      const x = k === fi ? sp : d > 0 ? Math.min(sp, b[z2 + 1]) : Math.max(sp, b[z2 + 1]);
      return { g: (x - e) * d / R, k, x: "stop" };
    }
    if (!(lim && k === fi) && (d > 0 ? b[z2 + 2] > tp : b[z2 + 3] < tp)) return { g: T, k, x: "target" };
  }
  const z = (X.n - 1) * 5;
  return b[z] >= end - 5 ? { g: (b[z + 4] - e) * d / R, k: X.n - 1, x: "time" } : { open: true, k: X.n - 1, g: (b[z + 4] - e) * d / R };
}
var dayEnd = (t) => F((t - 1080) / DAY) * DAY + 1080 + 1375;
function skipWhy(X, i, d, e, R, p4) {
  const { q, f, e4 } = X, a = X.A[i], day = F((q[i].t - 1080) / DAY) * DAY + 1080, why = [], n = p4 - 1;
  let g0 = Infinity;
  for (let m = X.gap.length - 1; m >= 0; m--) {
    const g = X.gap[m];
    if (g.k > i) continue;
    if (g.k <= i - 96) break;
    const s = (g.n - e) * d;
    if (g.d === -d && g.x > i && s > 0) g0 = Math.min(g0, s);
  }
  if (!(g0 >= R && g0 <= 2.5 * a)) why.push("no gap to aim at");
  const r = (u, v) => {
    let h = -Infinity, l = Infinity;
    for (let j = i; j >= 0 && q[j].t >= day + u; j--) if (q[j].t < day + v) {
      h = Math.max(h, q[j].h);
      l = Math.min(l, q[j].l);
    }
    return [h, l];
  }, A = r(0, 480), P = r(480, 930);
  if (P[0] > A[0] && P[1] < A[1]) why.push("both sides of Asia already run");
  if (!(n >= 6 && (f[n].c - e4[n]) * d > 0 && (e4[n] - e4[n - 6]) * d > 0)) why.push("against the 4H trend");
  return why;
}
function koTrades(X, { skip = true } = {}) {
  const { b, q, f } = X, out = [];
  let p4 = 0, zi = 0, act = [], busy = -1;
  for (let i = 0; i < q.length - 1; i++) {
    while (p4 < f.length && f[p4].z < q[i].a) {
      while (zi < X.zone.length && X.zone[zi].k <= p4) act.push(X.zone[zi++]);
      const c = f[p4].c, P = p4;
      act = act.filter((z) => z.k > P - 30 && !(z.k < P && (c - z.F) * z.d < 0));
      p4++;
    }
    const Q = q[i], tc = Q.t + 15, td = tod(tc), a = X.A[i], rg = Q.h - Q.l;
    if (td < NQW.w0 || td > NQW.w1 || a <= 0 || rg < 0.15 * a) continue;
    for (const d of [1, -1]) {
      const bd = d > 0 ? Math.min(Q.o, Q.c) : Math.max(Q.o, Q.c), op = d > 0 ? Q.h - Math.max(Q.o, Q.c) : Math.min(Q.o, Q.c) - Q.l, wt = d > 0 ? Q.l : Q.h;
      if (Math.abs(bd - wt) < rg * 0.4 || op > rg * NQW.oneSided) continue;
      const hit = act.filter((z) => z.d === d).flatMap((z) => z.L).find((L) => (wt - L) * d < 0 && (Q.c - L) * d > 0);
      if (hit === void 0) continue;
      const e = (wt + bd) / 2, R = NQW.stopPts, end = dayEnd(tc), lim = Math.min(tc + NQW.life, end - 15), why = skipWhy(X, i, d, e, R, p4);
      if (skip && why.length) continue;
      let fi = -1;
      for (let k = Q.z + 1; k < X.n && b[k * 5] < lim; k++) if (d > 0 ? b[k * 5 + 3] < e : b[k * 5 + 2] > e) {
        fi = k;
        break;
      }
      if (fi < 0 || fi <= busy) continue;
      const r = walk(X, fi, d, e, R, NQW.T, end, true);
      out.push({ t: b[fi * 5], d, e, R, level: hit, g: r.g, x: r.x || null, open: !!r.open, why });
      busy = r.k;
      break;
    }
  }
  return out;
}
function swings2(X, on) {
  const { q, f } = X;
  let z = [], p4 = 0;
  const grow = () => {
    const k = p4;
    if (k >= 2) {
      const m = f[k - 1];
      if (m.h > f[k - 2].h && m.h > f[k].h) z.push({ L: m.h, d: -1, b: k - 1, s: 0, w: 0, i: 0 });
      if (m.l < f[k - 2].l && m.l < f[k].l) z.push({ L: m.l, d: 1, b: k - 1, s: 0, w: 0, i: 0 });
    }
    p4++;
    z = z.filter((x) => x.b > p4 - 42);
  };
  for (let i = 0; i < q.length; i++) {
    while (p4 < f.length && f[p4].z < q[i].a) grow();
    z = on(i, z, p4);
  }
  return z.filter((x) => !x.s).map((x) => ({ L: x.L, d: x.d, age: p4 - x.b }));
}
function oldLevelTrades(X) {
  const { b, q } = X, out = [];
  let busy = -1, last = -1;
  const levels = swings2(X, (i, z, p4) => {
    const a = X.A[i];
    let sg = 0, SW = 0, LV = 0;
    const kp = [], done = i < q.length - 1;
    for (const x of z) {
      const d = x.d, ex = d > 0 ? q[i].l : q[i].h;
      if (!x.s && (ex - x.L) * d < 0) {
        x.s = 1;
        x.w = ex;
        x.i = i;
      } else if (x.s) x.w = d > 0 ? Math.min(x.w, q[i].l) : Math.max(x.w, q[i].h);
      if (x.s && done) {
        if ((q[i].c - x.L) * d > 0) {
          if (p4 - x.b >= NQW.age && i - x.i <= 8 && (!sg || Math.abs(x.w - q[i].c) > Math.abs(SW - q[i].c))) {
            sg = d;
            SW = x.w;
            LV = x.L;
          }
          continue;
        }
        if ((x.L - q[i].c) * d > 0.75 * a || i - x.i >= 8) continue;
      }
      kp.push(x);
    }
    const tc = q[i].t + 15, td = tod(tc), day = F((q[i].t - 1080) / DAY);
    if (!sg || !(a > 0) || td <= NQW.soup0 || td > NQW.soup1 || q[i].z < busy || last === day) return kp;
    const fi = q[i].z + 1;
    if (fi >= X.n || b[fi * 5] > tc + 60) return kp;
    const e = b[fi * 5 + 1], R = (e - (SW - sg * 0.024 * a)) * sg;
    if (R <= 0) return kp;
    const r = walk(X, fi, sg, e, R, NQW.T, dayEnd(tc), false);
    out.push({ t: b[fi * 5], d: sg, e, R, k: R / a, level: LV, g: r.g, x: r.x || null, open: !!r.open });
    busy = r.k;
    last = day;
    return kp;
  });
  return { trades: out, levels };
}
var WATCH = { start: Date.UTC(2026, 11, 23, 15, 45), end: Date.UTC(2026, 11, 31, 22, 0), coin: "xyz:XYZ100", hlFee: 18e-5 };
var sgn = (v) => (v >= 0 ? "+" : "\u2212") + Math.abs(v).toFixed(2) + "R";
var num = (v) => Math.round(v).toLocaleString("en-US");
function watchRows(X, startMin) {
  const pick = (v) => (x) => ({ v, t: x.t, d: x.d, e: +x.e.toFixed(1), R: +x.R.toFixed(1), g: +x.g.toFixed(2), x: x.x, ...v === "KO" && x.why.length ? { skip: x.why.join(", ") } : {}, ...v === "OLD" && x.k >= 0.6 && x.k < 1 ? { mid: 1 } : {} });
  const ok = (x) => x.t >= startMin && !x.open;
  return [...koTrades(X, { skip: false }).filter(ok).map(pick("KO")), ...oldLevelTrades(X).trades.filter(ok).map(pick("OLD"))];
}
function mergeRows(saved = [], fresh = []) {
  const out = [...saved];
  for (const x of fresh) if (!out.some((y) => y.v === x.v && Math.abs(y.t - x.t) < 20)) out.push(x);
  return out.sort((a, b) => a.t - b.t);
}
function watchReport({ rows: rows2, levels = [], price = null, now, done = false }) {
  const over = now >= WATCH.end, hl = (x) => x.g - (WATCH.hlFee * x.e + 1) / x.R, nq2 = (x) => x.g - NQW.costPts / x.R, avg = (a, f) => a.length ? sgn(a.reduce((s, x) => s + f(x), 0) / a.length) : "-";
  const A = rows2.filter((x) => x.v === "KO"), B = rows2.filter((x) => x.v === "OLD"), name = { KO: "Rich Ko rules", OLD: "Old 4H levels" };
  const lines = ["### NASDAQ watch", `Paper only, no money. New York mornings through Dec 31, on Hyperliquid's NASDAQ prices. ${over ? "Finished." : "Running."}`, "", "| Setup | Trades | Hit 6R | Avg at futures cost | Avg at Hyperliquid cost |", "|---|---|---|---|---|"];
  for (const [k, a] of [[name.KO, A], ["Rich Ko rules with his skips", A.filter((x) => !x.skip)], [name.OLD, B], ["Old 4H levels, medium stop only", B.filter((x) => x.mid)]]) lines.push(`| ${k} | ${a.length} | ${a.filter((x) => x.x === "target").length} | ${avg(a, nq2)} | ${avg(a, hl)} |`);
  if (rows2.length) {
    lines.push("");
    for (const x of rows2) {
      const w = new Date(x.t * 6e4).toISOString();
      lines.push(`- ${w.slice(5, 10)} ${w.slice(11, 16)} New York: ${name[x.v]} ${x.d > 0 ? "long" : "short"} at ${num(x.e)}, stop ${x.R} points, ${x.x === "target" ? "hit 6R" : x.x === "stop" ? "stopped" : "closed at day end"}, ${sgn(nq2(x))}.${x.skip ? ` His skips say no: ${x.skip}.` : ""}${x.mid ? " Medium stop." : ""}`);
    }
  }
  const lv = levels.filter((x) => x.age >= NQW.age - 3 && price && Math.abs(x.L / price - 1) < 0.04).sort((a, b) => b.L - a.L);
  const up = lv.filter((x) => x.d < 0).map((x) => num(x.L)), dn = lv.filter((x) => x.d > 0).map((x) => num(x.L));
  if (!over) lines.push("", `Old 4H levels for the next morning: shorts ${up.join(", ") || "none near"}; longs ${dn.join(", ") || "none near"}.`);
  const short = `Rich Ko rules ${A.length ? A.length + " at " + avg(A, nq2) : "no trades yet"}, old 4H levels ${B.length ? B.length + " at " + avg(B, nq2) : "no trades yet"}`;
  if (over) return { lines, msg: null, flag: done ? null : `The NASDAQ paper watch is done: ${short}. Too few trades to prove anything. Say if you want it to keep running.` };
  return { lines, msg: `NASDAQ watch: ${short}. Next levels: ${up.length ? "short " + up.slice(-2).join(", ") : "no shorts near"}; ${dn.length ? "long " + dn.slice(0, 2).join(", ") : "no longs near"}.`, flag: null };
}

// Sweep with a .5 entry: paper scoring only, no texts. Rules fixed Dec 29 2026 (re-coded from the Dec 28 write-up). Do not tune.
var SWP = { A0: 360, from: 570, to: 690, disp: 60, live: 90, flat: 955, body: 1.5, leg: 2.5, atr: 20, piv: 2, at: 0.5, off: 1e-4, half: 1, tgt: 4, tol: 2e-4, futCost: 6e-5, first: Date.UTC(2026, 11, 29) / 864e5, verdict: 30 };
var SWSHUT = ["2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24"];
var swOpen = (D) => {
  const w = new Date(D * 864e5).getUTCDay();
  return w >= 1 && w <= 5 && !SWSHUT.includes(new Date(D * 864e5).toISOString().slice(0, 10));
};
function sweepCore(x, pd, P = SWP) {
  const A = P.A0, H = (m) => x.h[A + m], L = (m) => x.l[A + m], O = (m) => x.o[A + m], C = (m) => x.c[A + m];
  const rng = (a, b) => {
    let h = -1e18, l = 1e18;
    for (let m = a; m < b; m++) {
      const u = H(m), v = L(m);
      if (u > 0 && v > 0) {
        if (u > h) h = u;
        if (v < l) l = v;
      }
    }
    return [h, l];
  };
  const on = rng(-360, 570), as = rng(-240, 0), lon = rng(120, 300), aft = rng(0, 570), aftL = rng(300, 570), px = C(569);
  if (!(px > 0) || !(on[0] > 0) || !pd) return null;
  const lv = [];
  const add = (p, s) => {
    if (p > 0 && p < 1e17 && !lv.some((y) => y.s === s && Math.abs(y.p - p) <= P.tol * px)) lv.push({ p, s });
  };
  add(on[0], 1);
  add(on[1], -1);
  if (on[0] < pd[0]) add(pd[0], 1);
  if (on[1] > pd[1]) add(pd[1], -1);
  if (as[0] > 0 && aft[0] < as[0]) add(as[0], 1);
  if (as[1] < 1e17 && aft[1] > as[1]) add(as[1], -1);
  if (lon[0] > 0 && aftL[0] < lon[0]) add(lon[0], 1);
  if (lon[1] < 1e17 && aftL[1] > lon[1]) add(lon[1], -1);
  const F0 = 420, F = [];
  for (let a = F0; a + 5 <= P.flat; a += 5) {
    let h = -1e18, l = 1e18;
    for (let m = a; m < a + 5; m++) {
      if (H(m) > h) h = H(m);
      if (L(m) < l) l = L(m);
    }
    F.push({ a, o: O(a), h, l, c: C(a + 4) });
  }
  const atr = (j) => {
    let s = 0, n = 0;
    for (let k = Math.max(1, j - P.atr); k < j; k++) {
      s += Math.max(F[k].h - F[k].l, Math.abs(F[k].h - F[k - 1].c), Math.abs(F[k].l - F[k - 1].c));
      n++;
    }
    return n ? s / n : 0;
  };
  const swing = (j, s) => {
    for (let k = j - 1 - P.piv; k >= P.piv; k--) {
      let ok = 1;
      for (let q = 1; q <= P.piv; q++) if (s > 0 ? !(F[k].l < F[k - q].l && F[k].l < F[k + q].l) : !(F[k].h > F[k - q].h && F[k].h > F[k + q].h)) {
        ok = 0;
        break;
      }
      if (ok) return s > 0 ? F[k].l : F[k].h;
    }
    return null;
  };
  let S = null;
  for (let m = P.from; m < P.to + P.disp && m < P.flat; m++) {
    if (!S && m < P.to) for (const y of lv) {
      if (y.used) continue;
      if (y.s > 0 ? H(m) > y.p : L(m) < y.p) {
        y.used = 1;
        S = { s: y.s, p: y.p, t0: m, ext: y.s > 0 ? H(m) : L(m) };
        break;
      }
    }
    if (!S) continue;
    if (S.s > 0 ? H(m) > S.ext : L(m) < S.ext) S.ext = S.s > 0 ? H(m) : L(m);
    if (m - S.t0 > P.disp) {
      S = null;
      continue;
    }
    if ((m + 1) % 5) continue;
    const j = (m + 1 - 5 - F0) / 5, f = F[j];
    if (!f || f.a < S.t0 - 4) continue;
    const a = atr(j), sw = swing(j, S.s), d = -S.s;
    const body = (f.c - f.o) * d, leg = S.s > 0 ? S.ext - f.l : f.h - S.ext, back = S.s > 0 ? f.c < S.p : f.c > S.p, thru = sw !== null && (S.s > 0 ? f.c < sw : f.c > sw);
    if (!(a > 0 && back && thru && body >= P.body * a && leg >= P.leg * a)) continue;
    const td = m + 1, stop = S.ext + S.s * P.off * px;
    let far = S.s > 0 ? f.l : f.h;
    for (let t = td; t < td + P.live && t < P.flat; t++) {
      const e = far + (S.ext - far) * P.at;
      if (S.s > 0 ? H(t) > S.ext : L(t) < S.ext) return { fill: 0, t: td, d };
      if (S.s > 0 ? H(t) > e : L(t) < e) {
        const R = Math.abs(stop - e);
        let g = 0, q = 1, st = stop, end = "close";
        for (let u = t; u < P.flat; u++) {
          const adv = S.s > 0 ? H(u) : L(u), fav = S.s > 0 ? L(u) : H(u);
          if (S.s > 0 ? adv >= st : adv <= st) {
            g += q * (st === stop ? -1 : 0);
            end = st === stop ? "stop" : "even";
            q = 0;
            break;
          }
          if (q === 1 && (S.s > 0 ? fav <= e - P.half * R : fav >= e + P.half * R)) {
            g += 0.5 * P.half;
            q = 0.5;
            st = e;
            continue;
          }
          if (q < 1 && (S.s > 0 ? fav <= e - P.tgt * R : fav >= e + P.tgt * R)) {
            g += q * P.tgt;
            q = 0;
            end = "target";
            break;
          }
        }
        const hf = end === "even" || end === "target" || q === 0.5 ? 1 : 0;
        if (q > 0) g += q * (e - C(P.flat - 1)) * S.s / R;
        return { fill: 1, t, d, e, stop, R, g, x: end, hf };
      }
      if (S.s > 0 ? L(t) < far : H(t) > far) far = S.s > 0 ? L(t) : H(t);
    }
    return { fill: 0, t: td, d };
  }
  return null;
}
// q1, q5: [ms, o, h, l, c] candles. One entry per New York trading day the 1-minute candles cover in full (6 pm the evening before to 3:55 pm).
function sweepDays(q1, q5) {
  const M = /* @__PURE__ */ new Map(), C5 = /* @__PURE__ */ new Map();
  let e0 = Infinity, e1 = -Infinity;
  for (const y of q1) {
    const e = nyMin(y[0]);
    M.set(e, y);
    if (e < e0) e0 = e;
    if (e > e1) e1 = e;
  }
  for (const y of q5) {
    const e = nyMin(y[0]), D = Math.floor(e / 1440), m = e - D * 1440;
    if (m >= 570 && m < 960) {
      const c = C5.get(D) || [-1e18, 1e18, 0];
      c[0] = Math.max(c[0], y[2]);
      c[1] = Math.min(c[1], y[3]);
      c[2]++;
      C5.set(D, c);
    }
  }
  const out = [];
  for (let D = Math.ceil((e0 + SWP.A0) / 1440); D * 1440 + SWP.flat - 1 <= e1; D++) {
    if (D < SWP.first || !swOpen(D)) continue;
    let Pd = D - 1;
    while (!swOpen(Pd) && Pd > D - 8) Pd--;
    const c = C5.get(Pd), x = { o: [], h: [], l: [], c: [] };
    let last = 0, gaps = 0;
    for (let i = 0; i < SWP.A0 + 1020; i++) {
      const y = M.get(D * 1440 - SWP.A0 + i);
      if (y) {
        x.o.push(y[1]);
        x.h.push(y[2]);
        x.l.push(y[3]);
        x.c.push(y[4]);
        last = y[4];
      } else {
        if (i < SWP.A0 + SWP.flat) gaps++;
        x.o.push(last);
        x.h.push(last);
        x.l.push(last);
        x.c.push(last);
      }
    }
    if (!c || c[2] < 60 || gaps > 240) out.push({ D, bad: 1 });
    else out.push({ D, r: sweepCore(x, [c[0], c[1]]) });
  }
  return out;
}
var swFresh = () => ({ rows: [], last: SWP.first - 1, n: 0, unf: 0, miss: 0 });
function sweepUpdate(sw, days2) {
  const fresh = days2.filter((z) => z.D > sw.last);
  if (!fresh.length) return sw;
  const top = fresh[fresh.length - 1].D;
  for (let D = sw.last + 1; D <= top; D++) {
    if (D < SWP.first || !swOpen(D)) continue;
    const z = fresh.find((q) => q.D === D);
    if (!z || z.bad) {
      sw.miss++;
      continue;
    }
    sw.n++;
    if (z.r && !z.r.fill) sw.unf++;
    if (z.r && z.r.fill) sw.rows.push({ t: D * 1440 + z.r.t, d: z.r.d, e: +z.r.e.toFixed(1), R: +z.r.R.toFixed(1), g: +z.r.g.toFixed(2), x: z.r.x, ...z.r.hf ? { hf: 1 } : {} });
  }
  sw.last = top;
  return sw;
}
function sweepReport(sw) {
  const fut = (x) => x.g - SWP.futCost * x.e / x.R, hl = (x) => x.g - (WATCH.hlFee * x.e + 1) / x.R, a = sw.rows, mean2 = (f) => a.reduce((s, x) => s + f(x), 0) / a.length, avg = (f) => a.length ? sgn(mean2(f)) : "-";
  const how = (x) => x.x === "target" ? "half off at 1R, rest hit 4R" : x.x === "even" ? "half off at 1R, rest out at entry" : x.x === "stop" ? "stopped" : x.hf ? "half off at 1R, rest closed at day end" : "closed at day end";
  const lines = ["### Sweep with a .5 entry", `Paper only, no money, no texts. New York mornings on Hyperliquid's NASDAQ prices. Rules fixed Dec 29, 2026 and not changed. Verdict at ${SWP.verdict} trades.`, "", "| Trades | Won | Avg at futures cost | Avg at Hyperliquid cost | Days scored | Setups not filled | Days missed |", "|---|---|---|---|---|---|---|", `| ${a.length} | ${a.filter((x) => fut(x) > 0).length} | ${avg(fut)} | ${avg(hl)} | ${sw.n} | ${sw.unf} | ${sw.miss} |`];
  if (a.length) {
    lines.push("");
    for (const x of a) {
      const w = new Date(x.t * 6e4).toISOString();
      lines.push(`- ${w.slice(5, 10)} ${w.slice(11, 16)} New York: ${x.d > 0 ? "long" : "short"} at ${num(x.e)}, stop ${x.R} points, ${how(x)}, ${sgn(fut(x))}.`);
    }
  }
  let flag = null;
  if (a.length >= SWP.verdict && !sw.told) {
    sw.told = 1;
    flag = `The sweep paper test reached ${a.length} trades: ${avg(fut)} a trade at futures cost, ${avg(hl)} at Hyperliquid cost. ${mean2(hl) > 0 ? "Positive so far. Say if you want it tried with small money." : "Not positive. Say the word and I drop it."}`;
  }
  return { lines, flag };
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
function buildReport({ state: state2, now, rows: rows2, open: open2, tickets: tickets2, deck, breakNow: breakNow2, shared, notes: notes2 = [], paper: paper2 = null, nq: nq2 = null, sw: sw2 = null }) {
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
  if (nq2 && nq2.flag) flags.push(nq2.flag);
  if (sw2 && sw2.flag) flags.push(sw2.flag);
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
  if (nq2) {
    P("");
    for (const l of nq2.lines) P(l);
  }
  if (sw2) {
    P("");
    for (const l of sw2.lines) P(l);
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
  if (nq2 && nq2.msg) msg.push(nq2.msg);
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
var nq = null;
try {
  if (state.nq && state.nq.done && NOW > WATCH.end + 14 * D4) nq = null;
  else if (state.nq && state.nq.done) nq = watchReport({ rows: state.nq.rows, now: NOW, done: true });
  else {
    const get = async (iv, w, d) => {
      const x = (await post({ type: "candleSnapshot", req: { coin: WATCH.coin, interval: iv, startTime: NOW - d * D4, endTime: NOW } }) || []).filter((y) => y.t + w <= NOW).map((y) => [y.t, +y.o, +y.h, +y.l, +y.c]);
      await sleep(250);
      return x;
    };
    const q15 = await get("15m", 9e5, 51), q5 = await get("5m", 3e5, 17), q1 = await get("1m", 6e4, 3.4);
    if (q15.length < 2e3 || !q5.length || !q1.length) throw new Error("candles missing");
    const up = (t) => Math.ceil(t / 144e5) * 144e5, c5 = up(q5[0][0]), c1 = up(q1[0][0]), b = [];
    for (const x of [...q15.filter((y) => y[0] < c5), ...q5.filter((y) => y[0] >= c5 && y[0] < c1), ...q1.filter((y) => y[0] >= c1)]) {
      const e = nyMin(x[0]);
      if (inSession(e)) b.push(e, x[1], x[2], x[3], x[4]);
    }
    const X = prep(b), rows2 = mergeRows((state.nq || {}).rows, watchRows(X, nyMin(WATCH.start)).filter((x) => x.t < nyMin(WATCH.end)));
    nq = watchReport({ rows: rows2, levels: oldLevelTrades(X).levels, price: q1[q1.length - 1][4], now: NOW });
    state.nq = { rows: rows2, ...NOW >= WATCH.end ? { done: 1 } : {} };
  }
} catch (e) {
  notes.push("The NASDAQ paper watch could not be scored today. It catches up on the next run.");
}
var sw = null;
try {
  const get = async (iv, w, d) => {
    const x = (await post({ type: "candleSnapshot", req: { coin: WATCH.coin, interval: iv, startTime: NOW - d * D4, endTime: NOW } }) || []).filter((y) => y.t + w <= NOW).map((y) => [y.t, +y.o, +y.h, +y.l, +y.c]);
    await sleep(250);
    return x;
  };
  const s5 = await get("5m", 3e5, 9), s1 = await get("1m", 6e4, 3.4);
  if (s5.length < 500 || s1.length < 2e3) throw new Error("candles missing");
  state.sw = sweepUpdate(state.sw || swFresh(), sweepDays(s1, s5));
  sw = sweepReport(state.sw);
} catch (e) {
  notes.push("The sweep paper test could not be scored today. It catches up on the next run.");
  if (state.sw) sw = sweepReport(state.sw);
}
var { doc, message } = buildReport({ state, now: NOW, rows, open, tickets, deck: onDeck(d20Now), breakNow, shared: sharedIdeas(holds), notes, paper, nq, sw });
if (/0x[0-9a-fA-F]{40}/.test(doc + message)) throw new Error("an address reached the report; nothing written");
writeFileSync(outF, doc);
console.log(message);
