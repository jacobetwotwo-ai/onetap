// Live against the test: did the real Hyperliquid NASDAQ trades make what the plan says they should have?
// Runs on the server on Saturdays. No trading key, no order code: it reads three lines of .env (account to look up, Telegram), the alert service's signal
// logs and Hyperliquid's public fills. Texts only on drift, on missed trades, or at each 30 trades. The account address is never printed.
//   node nqscore.mjs        weekly run        node nqscore.mjs show   print only, send nothing, save nothing
import { readFileSync, writeFileSync, existsSync } from "node:fs";
export const SC = { coin: "xyz:XYZ100", start: Date.UTC(2026, 11, 30) / 864e5, early: 1, late: 8, gapDays: 6, gap: -0.1, missOf: 5, miss: 2, verdict: 30, bar: 0.15, stop: 20 };
const FM = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
export const nyMin = (ms) => {
  const p = {};
  for (const x of FM.formatToParts(ms)) p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) / 6e4;
};
const sgn = (v) => (v >= 0 ? "+" : "-") + Math.abs(v).toFixed(2) + "R";
/** Signals the server should have traded: texted on time, and not against a half that was still open. */
export function signals(brk, ret) {
  const all = [...(ret.log || []).map((x) => ({ ...x, k: "retest" })), ...(brk.log || []).map((x) => ({ ...x, k: "breakout" }))].filter((x) => x.day >= SC.start && x.told).sort((a, b) => a.t0 - b.t0);
  return all.filter((x) => !all.some((y) => y !== x && y.day === x.day && y.t0 < x.t0 && y.t1 > x.t0 && y.d !== x.d));
}
/** One row for each signal day. fills: this coin only, oldest first. */
export function rows(sig, fills) {
  const out = [];
  for (const day of [...new Set(sig.map((x) => x.day))]) {
    const S = sig.filter((x) => x.day === day), F = fills.map((f) => ({ ...f, m: nyMin(f.time) })).filter((f) => Math.floor(f.m / 1440) === day);
    const hit = new Map(), row = { day, n: S.length };
    let mixed = 0;
    for (const f of F.filter((x) => /^Open/.test(x.dir || "") || />/.test(x.dir || ""))) {
      const d = /Long$/.test(f.dir) ? 1 : -1, c = S.filter((x) => x.d === d && f.m >= x.t0 - SC.early && f.m <= x.t0 + SC.late).sort((a, b) => Math.abs(f.m - a.t0) - Math.abs(f.m - b.t0))[0];
      if (!c) { mixed = 1; continue; }
      const h = hit.get(c) || { sz: 0, m: f.m };
      h.sz += +f.sz;
      hit.set(c, h);
    }
    row.got = hit.size;
    if (mixed) row.mixed = 1;
    else if (hit.size) {
      let risk = 0, exp = 0, lag = 0;
      for (const [x, h] of hit) { const r = h.sz * Math.abs(x.e - x.s); risk += r; exp += r * x.r; lag = Math.max(lag, h.m - x.t0); }
      const op = F.reduce((s, f) => s + (/^Open/.test(f.dir) ? 1 : -1) * +f.sz, 0), size = [...hit.values()].reduce((s, h) => s + h.sz, 0);
      if (Math.abs(op) > size * 0.02) row.open = 1;
      row.act = +(F.reduce((s, f) => s + +(f.closedPnl || 0) - +(f.fee || 0), 0) / risk).toFixed(3);
      row.exp = +(exp / risk).toFixed(3);
      row.lag = lag;
      row.end = F[F.length - 1].m - day * 1440;
    }
    out.push(row);
  }
  return out;
}
export function judge(R, st = {}) {
  const ok = R.filter((x) => x.act !== undefined && !x.open), n = ok.reduce((s, x) => s + x.got, 0), sum = (f) => ok.reduce((s, x) => s + f(x) * x.got, 0), live = n ? sum((x) => x.act) / n : 0, test = n ? sum((x) => x.exp) / n : 0;
  const g = ok.map((x) => x.act - x.exp), gm = g.length ? g.reduce((a, b) => a + b, 0) / g.length : 0, sd = g.length > 1 ? Math.sqrt(g.reduce((a, b) => a + (b - gm) ** 2, 0) / (g.length - 1)) : 0, se = g.length ? sd / Math.sqrt(g.length) : 0;
  const lastR = R.filter((x) => !x.mixed).slice(-SC.missOf), missed = lastR.reduce((s, x) => s + x.n - x.got, 0), key = lastR.filter((x) => x.n > x.got).map((x) => x.day).join(",");
  const flags = [], mark = {};
  if (missed >= SC.miss && st.miss !== key) { flags.push(`${missed} NASDAQ signals had no trade on Hyperliquid in the last ${lastR.length} signal days.`); mark.miss = key; }
  if (g.length >= SC.gapDays && gm <= SC.gap && gm + 2 * se < 0 && !(st.gapN >= g.length - 5)) { flags.push(`Real trades are making ${Math.abs(gm).toFixed(2)}R less than the plan over ${g.length} trade days. That points to fills, not luck.`); mark.gapN = g.length; }
  const v = Math.floor(n / SC.verdict);
  if (v > (st.verdict || 0)) {
    flags.push(`${n} live trades done: ${sgn(live)} a trade, the plan made ${sgn(test)}. ${live >= SC.bar ? "Good enough to talk about 2% a half." : live > 0 ? "Positive but under +0.15R. Keep the size." : "Below zero. Time to talk about cutting the size."}`);
    mark.verdict = v;
  }
  return { n, live, test, gap: gm, se, days: g.length, missed, flags, mark };
}
/** The stop rule (tested Dec 30 2026): every signal's own result, added up. 20R below the best point means the edge has probably faded.
 *  With the edge intact that happens in 6 to 9 of 100 years; with no edge it takes about 10 months. */
export function dip(sig, old = {}) {
  const z = { c: 0, p: 0, n: 0, last: 0, ...old };
  for (const x of sig) if (x.day > z.last && Number.isFinite(x.r)) { z.c += x.r; z.n++; z.p = Math.max(z.p, z.c); z.new = x.day; }
  if (z.new) { z.last = z.new; delete z.new; }
  z.c = +z.c.toFixed(3); z.p = +z.p.toFixed(3);
  const down = +(z.p - z.c).toFixed(2), hit = down >= SC.stop && !z.hit;
  if (hit) z.hit = 1; else if (down < SC.stop / 2) delete z.hit;
  return { z, down, hit };
}
export function lines(R, J) {
  const T = [`NASDAQ live against the plan: ${J.n} trades on ${J.days} days. Live ${sgn(J.live)}, plan ${sgn(J.test)}, gap ${sgn(J.gap)} a day. Missed lately: ${J.missed}.`];
  for (const x of R.slice(-12)) T.push(`${new Date(x.day * 864e5).toISOString().slice(0, 10)}: ${x.mixed ? "another NASDAQ trade was mixed in, left out" : !x.got ? `no trade taken (${x.n} signals)` : x.open ? "still open, left out" : `live ${sgn(x.act)}, plan ${sgn(x.exp)}, ${x.got} of ${x.n} taken, ${x.lag} min after the text`}`);
  return T.join("\n");
}
const env = (k) => { const m = new RegExp(`^${k}=(.*)$`, "m").exec(readFileSync("./.env", "utf8")); return m ? m[1].trim().replace(/^["']|["']$/g, "") : ""; };
const J0 = (f) => { try { return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {}; } catch { return {}; } };
async function hl(body) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15e3) });
      if (r.ok) return await r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 3e3 * (i + 1)));
  }
  throw new Error("Hyperliquid did not answer");
}
async function main() {
  const show = process.argv[2] === "show", st = J0("./nq-score.json"), old = st.rows || [], done = old.length ? old[old.length - 1].day : SC.start - 1;
  const today = Math.floor(nyMin(Date.now()) / 1440), sig = signals(J0("./nq-break.json"), J0("./nq-retest.json")).filter((x) => x.day > done && (x.day < today || nyMin(Date.now()) % 1440 >= 965));
  let fresh = [];
  if (sig.length) {
    const user = env("HL_ACCOUNT"), all = new Map();
    let from = sig[0].day * 864e5;
    for (let i = 0; i < 25; i++) {
      const f = await hl({ type: "userFillsByTime", user, startTime: from });
      if (!Array.isArray(f)) throw new Error("unexpected answer");
      const before = all.size;
      for (const x of f) all.set(`${x.tid}|${x.oid}|${x.time}|${x.sz}`, x);
      if (f.length < 2000 || all.size === before) break;
      from = Math.max(...f.map((x) => x.time));
    }
    fresh = rows(sig, [...all.values()].filter((x) => x.coin === SC.coin).sort((a, b) => a.time - b.time));
  }
  const R = [...old, ...fresh].slice(-400), J = judge(R, st), K = dip(sig, st.dip);
  if (K.hit) J.flags.unshift(`STOP TRADING THE NASDAQ PAIR. It is ${K.down.toFixed(0)}R below its best point after ${K.z.n} trades, which is our line for a faded edge. On the server type: nq hl off, nq hl her off, ftmo off, propr off. Skip the Vest texts too.`);
  console.log(lines(R, J) + `\nStop rule: ${K.down.toFixed(1)}R below the best point, stop at ${SC.stop}R (${K.z.n} trades counted).` + (J.flags.length ? "\nFlag: " + J.flags.join(" ") : "\nNothing to flag."));
  if (show) return;
  if (J.flags.length) {
    const r = await fetch(`https://api.telegram.org/bot${env("TELEGRAM_TOKEN")}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: env("TELEGRAM_CHAT"), text: `NASDAQ CHECK: ${J.flags.join("\n")}\nTell your trading coach chat.` }), signal: AbortSignal.timeout(15e3) });
    if (!r.ok) throw new Error("text not sent");
  }
  writeFileSync("./nq-score.json", JSON.stringify({ ...st, ...J.mark, dip: K.z, rows: R }));
}
if (process.argv[1] && /nqscore\.mjs$/.test(process.argv[1])) main().catch((e) => { console.error("score: " + String(e.message || e).replace(/0x[0-9a-fA-F]{6,}|bot\d+:[\w-]+/g, "[hidden]")); process.exit(1); });
