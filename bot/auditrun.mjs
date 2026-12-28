// Weekly mentor audit, runner v2 (Dec 28, 2026).
// Read-only: public Hyperliquid data in, a mentors.json out. No keys, no orders, no wallet addresses printed.
// usage: node auditrun.mjs cands.json current.json out.json
//
// What changed from v1:
//  1. A watch-list trader is copied only on a FORWARD record: copies made after we started watching him.
//     The Dec 26 check found that a good past record did not predict the next 30 days.
//  2. A copied mentor is dropped when his forward record is losing, not only when his 120-day record fails.
//  3. Trades still open are counted at today's price. Leaving them out flattered traders who sit on losers.
//  4. Jacob's own picks (not swing mentors) are graded and reported, never auto-removed.
//  5. A mentor with a copyable trade open gets one more week before he leaves the list.
import { readFileSync, writeFileSync } from "node:fs";

var H = 36e5;
var D = 864e5;
var API = "https://api.hyperliquid.xyz/info";

// ---- scoring (same copy rule as the server: 15 minutes after his position reaches 2% of his account,
// stop 2.5 x the 4H ATR, out when he is out, 0.12% costs)
function tradesFromFills(fills) {
  const by = {}, out = [];
  for (const f of [...fills || []].sort((a, b) => a.time - b.time)) (by[f.coin] ||= []).push(f);
  for (const [coin, list] of Object.entries(by)) {
    if (coin.startsWith("@") || coin.includes("/")) continue;
    let cur = null;
    for (const f of list) {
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
function lateCopyR(tr, candles, lag = 4 * H, k = 2.5, P = H) {
  if (!candles || !candles.length || !tr.close) return null;
  const t0 = tr.open + lag;
  if (tr.close <= t0) return "gone";
  let i = -1;
  for (let j2 = 0; j2 < candles.length; j2++) if (candles[j2].t <= t0 - P) i = j2;
  else break;
  if (i < 16 * Math.round(4 * H / P)) return null;
  const a = atr4(candles, i + 1, P);
  if (!a) return null;
  const e = candles[i].c, d = tr.dir, sd = k * a, stop = e - d * sd, fee = 12e-4 * e / sd;
  let j = i + 1;
  for (; j < candles.length && candles[j].t + P <= tr.close; j++) if (d > 0 ? candles[j].l <= stop : candles[j].h >= stop) return -1 - fee;
  if (j < candles.length && (d > 0 ? candles[j].l <= stop : candles[j].h >= stop)) return -1 - fee;
  const x = candles[Math.min(j, candles.length - 1)].c;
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
var mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
var tstat = (a) => {
  if (a.length < 3) return 0;
  const m = mean(a), sd = Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
  return sd > 0 ? m / (sd / Math.sqrt(a.length)) : 0;
};
var median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};
// countOpen false reproduces v1 (closed trades only); the audit uses true.
function scoreWallet({ fills, candles, equity, now = Date.now(), days = 120, since = null, countOpen = true }) {
  const all = tradesFromFills(fills).filter((t) => t.en.length), tr = all.filter((t) => t.close && t.ex.length), wk = days / 7;
  const holds = tr.map((t) => (t.close - t.open) / H), rs = [], openNow = [];
  for (const t of all) {
    const open = !t.close;
    if (open ? !countOpen : !t.ex.length) continue;
    const lag = copyLag(t, equity);
    if (lag === null) continue;
    const r = lateCopyR(open ? { ...t, close: now } : t, candles[t.coin], lag);
    if (typeof r !== "number") continue;
    rs.push({ t: t.open, r, open });
    if (open) openNow.push(`${t.coin.replace(/^xyz:/, "")} ${t.dir > 0 ? "long" : "short"}`);
  }
  rs.sort((a, b) => a.t - b.t);
  const mid = now - days * D / 2, r = rs.map((x) => x.r), a = rs.filter((x) => x.t < mid).map((x) => x.r), b = rs.filter((x) => x.t >= mid).map((x) => x.r);
  const top = Object.entries(tr.reduce((m, t) => (m[t.coin] = (m[t.coin] || 0) + 1, m), {})).sort((x, y) => y[1] - x[1])[0];
  const f = since === null ? [] : rs.filter((x) => x.t >= since).map((x) => x.r), last = f.slice(-FWD.coldN);
  return {
    shortShare: tr.length ? tr.filter((t) => t.dir < 0).length / tr.length : null,
    stockShare: tr.length ? tr.filter((t) => t.coin.startsWith("xyz:")).length / tr.length : null,
    top: top ? top[0] : null,
    trades: tr.length,
    perwk: tr.length / wk,
    hold: median(holds),
    short4: holds.length ? holds.filter((x) => x < 1).length / holds.length : null,
    n: r.length,
    openN: rs.filter((x) => x.open).length,
    openNow,
    avg: r.length ? mean(r) : null,
    t: tstat(r),
    n1: a.length,
    h1: a.length ? mean(a) : null,
    n2: b.length,
    h2: b.length ? mean(b) : null,
    fwd: { n: f.length, avg: f.length ? mean(f) : null, won: f.length ? f.filter((x) => x > 0).length / f.length : null, lastSum: last.length >= FWD.coldN ? last.reduce((s, x) => s + x, 0) : null }
  };
}

// ---- the rules
// BAR: the 120-day record. It decides who is worth WATCHING and whether a copied mentor's style and record still hold.
var BAR = { n: 12, avg: 0.4, t: 1.5, minEq: 25e4, maxPerWk: 10, minHold: 2, maxShort4: 0.3, watchN: 5, watchAvg: 0.3 };
// FWD: the forward record (trades made after we started). It decides who gets COPIED and who gets dropped.
// Same numbers as the daily idea desk's READY, BENCH and COLD flags.
var FWD = { readyN: 8, readyAvg: 0.3, readyWin: 0.5, benchN: 8, benchAvg: -0.15, coldN: 6, coldSum: -3 };
var MAX = 8;
function grade(s, { equity, month }) {
  const why = [];
  if (!(equity >= 5e4)) return { g: "fail", why: ["account under $50K"] };
  if (s.perwk > 15 || s.short4 !== null && s.short4 > 0.4) return { g: "fail", why: ["trades too fast to copy"] };
  const style = s.perwk <= BAR.maxPerWk && (s.hold === null || s.hold >= BAR.minHold) && (s.short4 === null || s.short4 <= BAR.maxShort4);
  const halves = s.n1 >= 4 && s.n2 >= 4 ? s.h1 > 0 && s.h2 > 0 : (s.h2 ?? s.avg) > 0;
  if (s.n >= BAR.n && s.avg >= BAR.avg && s.t >= BAR.t && halves && month > 0 && equity >= BAR.minEq && style) return { g: "best", why: [] };
  if (s.n >= 6 && s.avg !== null && s.avg < 0) why.push(`copies lost ${s.avg.toFixed(2)}R over ${s.n}`);
  if (s.n2 >= 4 && s.h2 < -0.2) why.push(`copies lost ${s.h2.toFixed(2)}R in the last 60 days`);
  if (why.length) return { g: "fail", why };
  if (s.n >= BAR.watchN && s.avg >= BAR.watchAvg && style && month > 0) {
    const miss = [s.n < BAR.n && `${s.n} of ${BAR.n} copies`, s.avg < BAR.avg && `+${s.avg.toFixed(2)}R of +${BAR.avg}R`, s.t < BAR.t && `t ${s.t.toFixed(1)} of ${BAR.t}`, !halves && "not positive in both halves", equity < BAR.minEq && "account under $250K"].filter(Boolean);
    return { g: "watch", why: [`${s.n} copies at +${s.avg.toFixed(2)}R; short of the bar: ${miss.join(", ")}`] };
  }
  return { g: "none", why: [] };
}
var fR = (v) => `${v >= 0 ? "+" : "-"}${Math.abs(v).toFixed(2)}R`;
var isReady = (f) => !!f && f.n >= FWD.readyN && f.avg >= FWD.readyAvg && f.won >= FWD.readyWin;
var isBench = (f) => !!f && f.n >= FWD.benchN && f.avg <= FWD.benchAvg;
var isCold = (f) => !!f && f.lastSum !== null && f.lastSum <= FWD.coldSum;
// info[addr] = { g, why, equity, fwd, openNow } for every wallet read this run
function decide(list, info, { held = new Set(), max = MAX, now = Date.now() } = {}) {
  const changes = [], mentors = [], watch = [], warns = [];
  for (const m of list.mentors) {
    const x = info[m.addr.toLowerCase()];
    if (!x) {
      mentors.push(m);
      continue;
    }
    const f = x.fwd, bench = isBench(f), cold = isCold(f);
    const why = [...x.g === "fail" ? x.why : [], ...bench ? [`lost ${fR(f.avg)} a copy over ${f.n} copies since we started copying him`] : cold ? [`his last ${FWD.coldN} copies add up to ${fR(f.lastSum)}`] : []];
    if (!m.swing) {
      if (why.length) warns.push({ name: m.name, why: why.join("; ") });
      mentors.push({ ...m, fails: 0 });
      continue;
    }
    const fails = x.g === "fail" || cold ? (m.fails || 0) + 1 : 0, gone = x.why.includes("account under $50K");
    if (!(fails >= 2 || gone || bench) || held.has(m.tag)) {
      const { leaving, ...keep } = m;
      mentors.push({ ...keep, fails });
    } else if (!gone && x.openNow.length && !m.leaving) {
      mentors.push({ ...m, fails, leaving: now });
      changes.push({ wait: m.name, why: why.join("; "), open: x.openNow.slice(0, 3).join(", ") });
    } else changes.push({ out: m.name, why: why.join("; ") });
  }
  let added = false;
  for (const w of list.watch || []) {
    const a = w.addr.toLowerCase(), x = info[a];
    if (!x) {
      watch.push(w);
      continue;
    }
    const passes = x.g === "best" ? (w.passes || 0) + 1 : 0, fit = (x.g === "best" || x.g === "watch") && x.equity >= BAR.minEq;
    if (isReady(x.fwd) && fit && !added && mentors.length < max && !mentors.some((m) => m.addr.toLowerCase() === a)) {
      const tag = tagFor(w.addr, mentors), name = w.name || "Trader " + w.addr.slice(2, 6).toUpperCase();
      mentors.push({ name, tag, addr: w.addr, swing: true, fails: 0, since: now, found: w.since || now });
      changes.push({ in: name, why: `${x.fwd.n} copies at ${fR(x.fwd.avg)} since we started watching him, ${Math.round(x.fwd.won * 100)}% won` });
      added = true;
    } else if (x.g === "best" || x.g === "watch") watch.push({ ...w, passes });
  }
  for (const [addr, x] of Object.entries(info)) if ((x.g === "best" || x.g === "watch") && !mentors.some((m) => m.addr.toLowerCase() === addr) && !watch.some((w) => w.addr.toLowerCase() === addr)) watch.push({ addr, passes: x.g === "best" ? 1 : 0, since: now });
  return { mentors, watch: watch.slice(0, 12), changes, warns };
}
function tagFor(addr, mentors) {
  for (let n = 3; n <= 5; n++) {
    const t = "T" + addr.slice(2, 2 + n).toUpperCase();
    if (!mentors.some((m) => m.tag === t)) return t;
  }
  return "T" + addr.slice(-5).toUpperCase();
}
function nickname(s, taken = []) {
  if (!s) return null;
  const bias = s.shortShare >= 0.75 ? "Bear" : s.shortShare !== null && s.shortShare <= 0.25 ? "Bull" : "Swinger";
  const top = String(s.top || "").replace(/^xyz:/, "");
  const market = s.stockShare >= 0.6 ? /^(XYZ100|SP500|SPY|QQQ)$/.test(top) ? "Index" : "Stock" : /^(BTC|ETH|SOL|HYPE)$/.test(top) ? top : "Alt";
  const speed = s.hold !== null && s.hold < 12 ? "Quick" : s.hold !== null && s.hold > 168 ? "Slow" : "";
  const base = [speed, market, bias].filter(Boolean).join(" ");
  let name = base;
  for (let k = 2; taken.includes(name); k++) name = `${base} ${k}`;
  return name;
}
// When we started tracking each trader on new trades (the idea desk's dates). Names only, no addresses.
var DEC19 = Date.UTC(2026, 11, 19), DEC23 = 1798065710856;
var SEED = { "worldof100x": DEC19, "Short Seller": DEC19, "HYPE Sniper": DEC19, "Quick Draw": DEC19, "Alt Bear": DEC19, "Majors Bear": DEC19, "Stock Sniper": DEC19, "BTC Bull": DEC19, "BTC Swinger": DEC19, "Chip Hunter": DEC19, "Index Rider": DEC19, "Hardware Bull": DEC19, "Steady Bull": DEC23, "Swing Bull": DEC23, "Tech Bull": DEC23 };
var sinceOf = (x, fallback) => Number(x.since) > 0 ? Number(x.since) : SEED[x.name] || fallback;

// ---- reading wallets
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function post(b) {
  for (let a = 0; a < 6; a++) {
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
      if (r.status === 429 || r.status >= 500) {
        await sleep(4e3 * (a + 1));
        continue;
      }
      return await r.json();
    } catch {
      await sleep(3e3 * (a + 1));
    }
  }
  throw new Error("Hyperliquid not answering");
}
async function wallet(addr, now, cache, since) {
  const [ch, chx, sp, pf] = await Promise.all([post({ type: "clearinghouseState", user: addr }), post({ type: "clearinghouseState", user: addr, dex: "xyz" }), post({ type: "spotClearinghouseState", user: addr }), post({ type: "portfolio", user: addr })]);
  const equity = [ch, chx].reduce((s2, c) => s2 + Number(c?.marginSummary?.accountValue || 0), 0) + (sp?.balances || []).filter((b) => b.coin === "USDC").reduce((s2, b) => s2 + Number(b.total), 0);
  const ph = (Object.fromEntries(pf || []).month || {}).pnlHistory || [], month = ph.length ? Number(ph.at(-1)[1]) - Number(ph[0][1]) : 0;
  if (equity < 5e4) return { equity, month, score: null, graded: grade({}, { equity, month }) };
  const fills = [];
  let s = now - 120 * D, capped = true;
  for (let k = 0; k < 12; k++) {
    const f = await post({ type: "userFillsByTime", user: addr, startTime: s, aggregateByTime: true }) || [];
    fills.push(...f);
    if (f.length < 2e3) {
      capped = false;
      break;
    }
    s = Math.max(...f.map((x) => x.time)) + 1;
    await sleep(300);
  }
  if (capped) return { equity, month, score: null, graded: { g: "fail", why: ["trades too fast to copy"] } };
  for (const c of new Set(fills.map((f) => f.coin))) {
    if (c.startsWith("@") || c.includes("/") || cache[c]) continue;
    const a = await post({ type: "candleSnapshot", req: { coin: c, interval: "1h", startTime: now - 122 * D, endTime: now } }).catch(() => []);
    cache[c] = (a || []).map((x) => ({ t: x.t, h: +x.h, l: +x.l, c: +x.c })).filter((x) => x.t + H <= now);
    await sleep(250);
  }
  const score = scoreWallet({ fills, candles: cache, equity, now, since });
  return { equity, month, score, graded: grade(score, { equity, month }), old: scoreWallet({ fills, candles: cache, equity, now, since, countOpen: false }) };
}
async function runAudit({ list, cands = [], out, now = Date.now(), tell = async () => {
} }) {
  const cache = {}, info = {}, notes = {}, fb = Date.parse(list.updated) || now;
  const since = {};
  for (const x of [...list.mentors, ...list.watch || []]) since[x.addr.toLowerCase()] = sinceOf(x, fb);
  const known = new Set(Object.keys(since));
  const fresh = cands.map((c) => ({ ...c, a: c.a.toLowerCase() })).filter((c) => !known.has(c.a));
  for (const addr of [...new Set([...known, ...fresh.map((c) => c.a)])]) {
    try {
      const w = await wallet(addr, now, cache, since[addr] ?? null);
      notes[addr] = w;
      info[addr] = { g: w.graded.g, why: w.graded.why, equity: w.equity, fwd: w.score ? w.score.fwd : null, openNow: w.score ? w.score.openNow : [] };
    } catch (e) {
      notes[addr] = { error: String(e.message || e) };
    }
  }
  const names = Object.fromEntries(fresh.filter((c) => c.name).map((c) => [c.a, String(c.name).slice(0, 24)]));
  const stamp = (x) => ({ ...x, since: since[x.addr.toLowerCase()] });
  const res = decide({ mentors: list.mentors.map(stamp), watch: (list.watch || []).map((w) => stamp({ ...w, name: w.name || names[w.addr.toLowerCase()] })) }, info, { now });
  const taken = [...res.mentors.map((m) => m.name), ...res.watch.map((w) => w.name).filter(Boolean)];
  for (const w of res.watch) if (!w.name) {
    w.name = names[w.addr.toLowerCase()] || nickname(notes[w.addr.toLowerCase()]?.score, taken);
    if (w.name) taken.push(w.name);
  }
  const rnd = (v) => Math.round(v * 100) / 100, card = (x) => {
    const f = info[x.addr.toLowerCase()]?.fwd;
    return f ? { ...x, fwd: { n: f.n, ...f.n ? { avg: rnd(f.avg), won: rnd(f.won) } : {} } } : x;
  };
  const logged = res.changes.filter((c) => c.in || c.out);
  const file = { updated: new Date(now).toISOString(), rules: 2, mentors: res.mentors.map(card), watch: res.watch.map(card), log: [...list.log || [], ...logged.length ? [{ t: now, changes: logged }] : []].slice(-30) };
  writeFileSync(out, JSON.stringify(file, null, 1));
  const rec = (a) => {
    const s = notes[a.toLowerCase()]?.score;
    return s && s.n ? `${s.n} copies at ${fR(s.avg)}${s.openN ? ` (${s.openN} still open)` : ""}` : "no copyable trades";
  };
  const fwd = (a, word) => {
    const f = info[a.toLowerCase()]?.fwd;
    return !f ? "" : f.n ? `${word}: ${f.n} at ${fR(f.avg)}` : `${word}: none yet`;
  };
  const who = (w) => w.name || "Trader " + w.addr.slice(2, 6).toUpperCase();
  const queue = res.watch.map((w) => ({ w, f: info[w.addr.toLowerCase()]?.fwd })).filter((x) => x.f && x.f.n).sort((p, q) => q.f.n - p.f.n || q.f.avg - p.f.avg);
  const lines = [
    `Mentor audit: ${fresh.length} new leaderboard traders checked, ${res.mentors.length} copied, ${res.watch.length} on watch.`,
    ...res.changes.map((c) => c.in ? `ADDED ${c.in}: ${c.why}.` : c.out ? `REMOVED ${c.out}: ${c.why}.` : `LEAVING ${c.wait}: ${c.why}. He has a trade open that you may have copied (${c.open}), so he stays one more week. Close that copy yourself if you want out now.`),
    ...res.warns.map((w) => `WARNING on your own pick ${w.name}: ${w.why}. He is never removed by the audit. Your call.`),
    ...res.mentors.map((m) => `${m.swing ? "Kept" : "Own pick"} ${m.name}: ${rec(m.addr)}. ${fwd(m.addr, "Since we copy him")}${m.fails ? ` (warning ${m.fails} of 2: ${(info[m.addr.toLowerCase()]?.why || []).join("; ") || "cold streak"})` : ""}${notes[m.addr.toLowerCase()]?.error ? " (not read this run)" : ""}`),
    `Watching ${res.watch.length}${res.watch.length ? ": " + res.watch.map((w) => `${who(w)} (${rec(w.addr)}; ${fwd(w.addr, "since watched") || "not read"})`).join(", ") : ""}.`,
    queue.length ? `Closest to being copied: ${who(queue[0].w)}, ${queue[0].f.n} of ${FWD.readyN} forward copies at ${fR(queue[0].f.avg)}. He is added at ${FWD.readyN} copies averaging ${fR(FWD.readyAvg)} or better with half or more won.` : `No watch-list trader has a forward copy yet. One is added at ${FWD.readyN} forward copies averaging ${fR(FWD.readyAvg)} or better with half or more won.`,
    `Open trades count at today's price. Under the old way (closed trades only): ${res.mentors.filter((m) => notes[m.addr.toLowerCase()]?.old?.n).map((m) => `${m.name} ${fR(notes[m.addr.toLowerCase()].old.avg)}`).join(", ") || "nothing to compare"}.`
  ];
  const text = lines.join("\n");
  await tell(text);
  return { text, file, info, notes };
}

export { tradesFromFills, lateCopyR, copyLag, scoreWallet, grade, decide, runAudit, BAR, FWD, MAX, SEED, isReady, isBench, isCold };

if (/auditrun\.mjs$/.test(process.argv[1] || "")) {
  const [candsF, curF, outF] = process.argv.slice(2);
  if (!candsF || !curF || !outF) {
    console.error("usage: node auditrun.mjs cands.json current.json out.json");
    process.exit(2);
  }
  const list = JSON.parse(readFileSync(curF, "utf8"));
  if (!list || !Array.isArray(list.mentors) || !list.mentors.length) {
    console.error("current list has no mentors: stopping, nothing written");
    process.exit(2);
  }
  await runAudit({ list, cands: JSON.parse(readFileSync(candsF, "utf8")), out: outF, tell: async (t) => console.log(t) });
}
