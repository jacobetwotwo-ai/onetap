// bot/nqalert.js
import { readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

// src/nqwatch.js
var DAY = 1440;
var tod = (t) => (t % DAY + DAY) % DAY;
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
var WATCH = { start: Date.UTC(2026, 11, 23, 15, 45), end: Date.UTC(2026, 11, 31, 22, 0), coin: "xyz:XYZ100", hlFee: 18e-5 };

// src/twosize.js
var MG = { n: 10, up: 0.35, cap: 2, half: { big: 50, small: 25, from: 10300 }, full: { big: 100, small: 50, from: 10300 } };
var cash = (v) => `${v >= 0 ? "+" : "-"}$${Math.abs(Math.round(v))}`;

// src/nqalert.js
var DAY2 = 1440;
var F = Math.floor;
var tod2 = (t) => (t % DAY2 + DAY2) % DAY2;
var NQA = { age: 7, maxAge: 41, w0: 480, w1: 720, back: 8, deep: 0.75, pad: 0.024, T: 6, minK: 0.6, bigK: 1, reach: 6, near: 3, risk: 50, plan: 465, flat: 1010, late: 3, half: { minK: 0.2, late: 2, wait: 30, warn: 2 } };
function fourHour(h1) {
  const r = [];
  let p = null;
  for (const [t, o, h, l, c] of h1) {
    const k = F((t - 120) / 240) * 240 + 120;
    if (!p || p.t !== k) r.push(p = { t: k, o, h, l, c });
    else {
      p.h = Math.max(p.h, h);
      p.l = Math.min(p.l, l);
      p.c = c;
    }
  }
  return r;
}
function normal(m15, end = Infinity) {
  const w = [];
  for (const b of m15) {
    const t = tod2(b[0]);
    if (b[0] < end && t >= 570 && t < 960) w.push(b[2] - b[3]);
  }
  const x = w.slice(-260);
  return x.length >= 70 ? x.reduce((s, v) => s + v, 0) / x.length : 0;
}
function walkLevels(h1, m15, { avg = null } = {}) {
  const f = fourHour(h1), out = { levels: [], swept: [], signals: [] };
  let z = [], p4 = 0, last = -1;
  if (!m15.length || f.length < 10) return out;
  const start = m15[0][0], pre = h1.filter((b) => b[0] + 60 <= start);
  let ph = 0;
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
  while (p4 < f.length && f[p4].t + 240 <= start) {
    const e = f[p4].t + 240;
    grow();
    const nx = f[p4] ? f[p4].t + 240 : start;
    while (ph < pre.length && pre[ph][0] < e) ph++;
    for (let j = ph; j < pre.length && pre[j][0] < nx; j++) z = z.filter((x) => !(x.d > 0 ? pre[j][3] < x.L : pre[j][2] > x.L));
  }
  for (let i = 0; i < m15.length; i++) {
    const [t, , h, l, c] = m15[i];
    while (p4 < f.length && f[p4].t + 240 <= t) grow();
    const a = avg ? avg(i) : normal(m15, t + 15);
    let sg = null;
    const kp = [];
    for (const x of z) {
      const d = x.d, ex = d > 0 ? l : h;
      if (!x.s && (ex - x.L) * d < 0) {
        x.s = 1;
        x.w = ex;
        x.i = i;
      } else if (x.s) x.w = d > 0 ? Math.min(x.w, l) : Math.max(x.w, h);
      if (x.s) {
        if ((c - x.L) * d > 0) {
          if (p4 - x.b >= NQA.age && i - x.i <= NQA.back && (!sg || Math.abs(x.w - c) > Math.abs(sg.wick - c))) sg = { d, wick: x.w, level: x.L };
          continue;
        }
        if ((x.L - c) * d > NQA.deep * a || i - x.i >= NQA.back) continue;
      }
      kp.push(x);
    }
    z = kp;
    const tc = t + 15, td = tod2(tc), day2 = F((t - 1080) / DAY2);
    if (sg && a > 0 && td > NQA.w0 && td <= NQA.w1 && last !== day2) {
      out.signals.push({ t: tc, i, ...sg, close: c, a });
      last = day2;
    }
  }
  const view = (x) => ({ L: x.L, d: x.d, age: p4 - x.b });
  out.levels = z.filter((x) => !x.s).map(view);
  out.swept = z.filter((x) => x.s).map((x) => ({ ...view(x), wick: x.w }));
  return out;
}
function ticket(s, price, risk = NQA.risk) {
  const stop = s.wick - s.d * NQA.pad * s.a, R = (price - stop) * s.d, k = R / s.a;
  if (!(R > 0)) return { grade: "PASS", why: "price is already past the stop", R, stop };
  const grade = k < NQA.minK ? "PASS" : k < NQA.bigK ? "A" : "B", usd2 = grade === "B" ? risk / 2 : risk;
  return { grade, why: grade === "PASS" ? "stop too tight" : null, side: s.d > 0 ? "LONG" : "SHORT", entry: price, stop, R, target: price + s.d * NQA.T * R, risk: usd2, units: F(usd2 / R * 100) / 100, k };
}
var SHUT = { "2026-12-25": "Christmas", "2027-01-01": "New Year's Day", "2027-01-18": "Martin Luther King Day", "2027-02-15": "Presidents Day", "2027-03-26": "Good Friday", "2027-05-31": "Memorial Day", "2027-06-18": "Juneteenth", "2027-07-05": "Independence Day", "2027-09-06": "Labor Day", "2027-11-25": "Thanksgiving", "2027-12-24": "Christmas" };
var EARLY = { "2026-12-24": "Christmas Eve", "2027-11-26": "the day after Thanksgiving" };
var n0 = (v) => Math.round(v).toLocaleString("en-US");
var day = (t) => new Date(t * 6e4).toISOString().slice(0, 10);
var clock = (t, diff) => {
  const m = tod2(t - diff), h = F(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
function morning({ levels, swept = [], price, a, now, diff = 60 }) {
  const d = day(now), T2 = (m) => clock(F(now / DAY2) * DAY2 + m, diff);
  if (SHUT[d]) return { kind: "none", levels: [], text: `NO TRADE DAY on NASDAQ
US markets are closed for ${SHUT[d]}.` };
  if (EARLY[d]) return { kind: "none", levels: [], text: `NO TRADE DAY on NASDAQ
US markets close early for ${EARLY[d]}, so there isn't time for a trade to reach its target.` };
  const ok = levels.filter((x) => x.age >= NQA.age - 1 && x.age + 1 <= NQA.maxAge && Math.abs(x.L - price) <= NQA.reach * a).map((x) => ({ ...x, dist: Math.abs(x.L - price), after10: x.age < NQA.age })).sort((x, y) => x.dist - y.dist);
  const past = swept.filter((x) => x.age >= NQA.age - 1 && x.age <= NQA.maxAge);
  if (!ok.length && !past.length) {
    const all = levels.filter((x) => x.age >= NQA.age - 1).sort((x, y) => Math.abs(x.L - price) - Math.abs(y.L - price))[0];
    return { kind: "none", levels: [], text: `NO TRADE DAY on NASDAQ
${all ? `The closest good level is ${n0(all.L)}, ${n0(Math.abs(all.L - price))} points from here. Too far: days like this gave a trade about 1 time in 100.` : "There are no good 4-hour levels right now."}
Nothing to do. Next check is the next trading morning.` };
  }
  const kind = past.length || ok[0].dist <= NQA.near * a ? "trade" : "quiet", line = (x) => `${x.d < 0 ? "SHORT" : "LONG"} at ${n0(x.L)} (${n0(x.dist)} points ${x.d < 0 ? "up" : "down"}${x.after10 ? `, only after ${T2(600)}` : ""})`;
  const up = ok.filter((x) => x.d < 0).slice(0, 3), dn = ok.filter((x) => x.d > 0).slice(0, 3);
  return { kind, levels: ok, text: `NASDAQ levels for today (${kind === "trade" ? "in play" : "long shot, price is far away"})
Vest NAS100-PERP is at ${n0(price)}

${past.map((x) => `Already past ${n0(x.L)}: ${x.d < 0 ? "SHORT" : "LONG"} if it closes back ${x.d < 0 ? "below" : "above"}
`).join("")}${[...up.sort((x, y) => y.L - x.L), ...dn.sort((x, y) => y.L - x.L)].map(line).join("\n")}

Don't put orders at these. Wait for price to go past a level and close back on a 15-minute candle, ${T2(NQA.w0)} to ${T2(NQA.w1)}. I'll text you when price reaches a level, then again with the entry if it sets up.` };
}
var headsUp = (x, now, diff = 60) => {
  const sh = x.d < 0, L2 = n0(x.L);
  return `PRICE IS AT YOUR LEVEL: NASDAQ went ${sh ? "above" : "below"} ${L2}
Possible ${sh ? "SHORT" : "LONG"}. Don't enter yet.

1. Open NAS100-PERP on Vest. Pick ${sh ? "Short" : "Long"} and Market, but don't press it.
2. Wait for the 15-minute candle to close at ${clock((F(now / 15) + 1) * 15, diff)}.
3. If it closes back ${sh ? "below" : "above"} ${L2}, I'll text you the size, stop and target within a minute. Then you enter.
4. If it doesn't, stay out. I'll keep checking every 15 minutes.

No entry text from me means no trade.`;
};
var tick = (v) => Math.round(v * 4) / 4;
function halfTicket(s, risk = NQA.risk) {
  const entry = tick((s.close + s.wick) / 2), stop = tick(s.wick - s.d * NQA.pad * s.a), R = (entry - stop) * s.d, k = R / s.a, ok = R > 0 && k >= NQA.half.minK;
  return { grade: ok ? "H" : "PASS", why: ok ? null : "stop too tight", side: s.d > 0 ? "LONG" : "SHORT", d: s.d, entry, stop, R, target: tick(entry + s.d * NQA.T * R), risk, units: R > 0 ? F(risk / R * 100) / 100 : 0, k, wick: s.wick, level: s.level };
}
var n2 = (v) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
var order = (k) => `${k.d > 0 ? "Long" : "Short"} limit at ${n2(k.entry)}
Size ${k.units} (risks about $${k.risk})
Stop ${n2(k.stop)}
Target ${n2(k.target)}`;
var headsUpHalf = (x, now, diff = 60) => {
  const sh = x.d < 0, L2 = n0(x.L), c = (F(now / 15) + 1) * 15;
  return `PRICE IS AT YOUR LEVEL: NASDAQ went ${sh ? "above" : "below"} ${L2}
Possible ${sh ? "SHORT" : "LONG"}. Don't enter yet.

1. Open NAS100-PERP on Vest. Pick ${sh ? "Short" : "Long"} and Limit.
2. If it's setting up, I'll text you the numbers to type in about 2 minutes before a 15-minute candle closes. The next close is ${clock(c, diff)}.
3. At the close I'll text GO or CANCEL. Only place it on GO.

No GO means no trade.`;
};
var warnText = (k, close, diff = 60) => `GET THE ORDER READY, don't place it yet

${order(k)}

The candle closes at ${clock(close, diff)}. I'll text GO or CANCEL right after.`;
var goText = (k, same, close, diff = 60) => `GO: place the ${k.side} limit on NASDAQ now

${same ? "Same numbers as I sent:" : "Use these numbers:"}
${order(k)}

1. Place it in the next minute. Being 2 minutes late ruins this one.
2. Add the stop and target with the order. If Vest won't let you, set them the moment it fills.
3. It has until ${clock(close + NQA.half.wait, diff)} to fill. I'll text you when it fills or when to cancel.

Most of these lose, about 4 out of 5. One trade today, then done.`;
var cancelText = (why) => `CANCEL: no NASDAQ trade
${why}`;
var filledText = (k, diff = 60) => `Your NASDAQ ${k.side.toLowerCase()} should be filled at ${n2(k.entry)}
Check Vest: stop at ${n2(k.stop)}, target at ${n2(k.target)}. Then leave it alone. I'll text you at ${clock(NQA.flat, diff)} if it needs closing.`;
var standDown = (x) => `Stand down: no trade at ${n0(x.L)}
Price didn't come back in time, so that level is done. Clear the order on Vest if you had one ready. I'll text you if another level comes into play.`;
function signalText(s, k, now, diff = 60) {
  if (k.grade === "PASS") return `NASDAQ: skip this one
Price closed back past ${n0(s.level)}, but ${k.why === "stop too tight" ? `the stop would only be ${n0(k.R)} points. Tight stops lost money in the long test.` : "it already ran past the stop."}
That's it for today.`;
  const sh = s.d < 0;
  return `${k.side} NASDAQ now on Vest (grade ${k.grade})
Get in by ${clock(now + NQA.late, diff)} or skip it.

1. ${sh ? "Short" : "Long"} NAS100-PERP at market, size ${k.units}. Price is near ${n0(k.entry)}. This risks about $${k.risk}.
2. Set the stop at ${n0(k.stop)}.
3. Set take profit as a limit at ${n0(k.target)}. If you filled at a different price, put it ${n0(NQA.T * k.R)} points ${sh ? "below" : "above"} your fill.
4. Check that both orders show on the position.
5. Leave it alone. Don't move the stop or add. I'll text you at ${clock(NQA.flat, diff)} if it needs closing.

Most of these don't reach the target, so a loss is normal. One trade today, then done.`;
}
function outcome(tr, bars) {
  for (const [t, , h, l] of bars) {
    if (t < tr.t) continue;
    if (tr.d > 0 ? l <= tr.stop : h >= tr.stop) return "stop";
    if (tr.d > 0 ? h > tr.target : l < tr.target) return "target";
  }
  return "open";
}

// src/nqfade.js
var DAY3 = 1440;
var F2 = Math.floor;
var tod3 = (t) => (t % DAY3 + DAY3) % DAY3;
var FADE = { np: [[15, 2], [60, 2], [240, 1]], age: 92, life: 7 * DAY3, back: 8, deep: 0.75, pad: 0.024, minK: 0.2, maxK: 9, delay: 1, w0: 480, w1: 720, T1: 1.5, T2: 8, part: 1 / 3, late: 4, warn: 2, risk: 50, flat: 1010, plan: 465, reach: 6, near: 3 };
function swings(bars, tf, np, upTo) {
  const Z = [];
  for (let k = 2 * np; k < bars.length; k++) {
    if (bars[k].te > upTo) break;
    const p = k - np, P2 = bars[p];
    for (const d of [1, -1]) {
      const v = (y) => d > 0 ? y.l : -y.h;
      let piv = true;
      for (let j = 1; j <= np; j++) if (!(v(P2) < v(bars[p - j]) && v(P2) < v(bars[p + j]))) piv = false;
      if (piv) Z.push({ tf, d, L: d > 0 ? P2.l : P2.h, born: bars[k].te, to: bars[k].te + FADE.life });
    }
  }
  return Z;
}
function fadeWalk(h1, m15, a) {
  const out = { signals: [], levels: [], swept: [] };
  if (m15.length < 50 || !(a > 0)) return out;
  const start = m15[0][0], end = m15[m15.length - 1][0] + 15, H = h1.map(([t, , h, l]) => ({ t, h, l, te: t + 60 })), Q = m15.map(([t, , h, l]) => ({ t, h, l, te: t + 15 }));
  const Z = [...swings(Q, 15, 2, end), ...swings(H, 60, 2, end), ...swings(fourHour(h1).map((x) => ({ ...x, te: x.t + 240 })), 240, 1, end)].sort((x, y) => x.born - y.born);
  for (const z of Z) if (z.born < start) {
    for (const b of H) if (b.t >= z.born && b.t < start && (z.d > 0 ? b.l <= z.L : b.h >= z.L)) {
      z.dead = 1;
      break;
    }
  }
  const idx = (t) => {
    let lo = -1, hi = m15.length - 1;
    while (lo < hi) {
      const m = lo + hi + 1 >> 1;
      if (m15[m][0] <= t) lo = m;
      else hi = m - 1;
    }
    return lo;
  };
  const age = (z, i) => z.born < start ? i + F2((start - z.born) / 15) : i - idx(z.born);
  let act = [], p = 0;
  const best = /* @__PURE__ */ new Map();
  for (let i = 0; i < m15.length; i++) {
    const [t, o, h, l, c] = m15[i];
    while (p < Z.length && Z[p].born <= t) {
      const z = Z[p++];
      if (!z.dead && (o - z.L) * z.d > 0) act.push(z);
    }
    const kp = [];
    for (const z of act) {
      if (z.to <= t) continue;
      const d = z.d;
      if (!z.s) {
        if (!(d > 0 ? l <= z.L : h >= z.L)) {
          kp.push(z);
          continue;
        }
        z.s = 1;
        z.i = i;
        z.w = d > 0 ? l : h;
      } else z.w = d > 0 ? Math.min(z.w, l) : Math.max(z.w, h);
      if ((c - z.L) * d > 0) {
        const tc = t + 15, td = tod3(tc);
        if (age(z, z.i) >= FADE.age && i - z.i <= FADE.back && td > FADE.w0 && td <= FADE.w1) {
          const k = tc + "|" + d, e = best.get(k);
          if (!e || Math.abs(z.w - c) > Math.abs(e.wick - c)) best.set(k, { t: tc, d, level: z.L, wick: z.w, close: c, tf: z.tf, a });
        }
        continue;
      }
      if ((z.L - c) * d > FADE.deep * a || i - z.i >= FADE.back) continue;
      kp.push(z);
    }
    act = kp;
  }
  out.signals = [...best.values()].sort((x, y) => x.t - y.t || Math.abs(y.wick - y.close) - Math.abs(x.wick - x.close));
  const n = m15.length - 1, view = (z) => ({ L: z.L, d: z.d, tf: z.tf, age: age(z, n + 1) });
  out.levels = act.filter((z) => !z.s && z.to > end).map(view);
  out.swept = act.filter((z) => z.s && age(z, z.i) >= FADE.age).map((z) => ({ ...view(z), wick: z.w }));
  return out;
}
function feedAgrees(s, h1, m15, a) {
  if (!s || !Array.isArray(m15) || m15.length < 200 || !Array.isArray(h1) || h1.length < 150 || m15[m15.length - 1][0] < s.t - 15) return null;
  return fadeWalk(h1, m15.filter((x) => x[0] < s.t), a).signals.some((x) => x.t === s.t && x.d === s.d) ? 1 : 0;
}
var twoText = (two2) => two2 === 1 ? "Two-feed note: both feeds show it." : two2 === 0 ? "Two-feed note: only Vest shows it. Take it the same way, this is only being counted." : "Two-feed note: couldn't check. Take it the same way.";
var tick2 = (v) => Math.round(v * 4) / 4;
var n02 = (v) => Math.round(v).toLocaleString("en-US");
var n22 = (v) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function fadeTicket(s, price, risk = FADE.risk) {
  const stop = tick2(s.wick - s.d * FADE.pad * s.a), R = (price - stop) * s.d, side3 = s.d > 0 ? "LONG" : "SHORT";
  if (!(R > 0)) return { ok: false, why: "Price already ran past the stop.", side: side3, d: s.d, stop, R };
  if (R < FADE.minK * s.a) return { ok: false, why: "The stop would be too tight.", side: side3, d: s.d, stop, R };
  if (R > FADE.maxK * s.a) return { ok: false, why: "The stop would be too wide.", side: side3, d: s.d, stop, R };
  const units = F2(risk / R * 100) / 100, half = F2(units * FADE.part * 100 + 1e-6) / 100, rest = Math.round((units - half) * 100) / 100;
  return { ok: units >= 0.02, why: units >= 0.02 ? null : "The size would be too small.", side: side3, d: s.d, entry: price, stop, R, units, half, rest, tp1: tick2(price + s.d * FADE.T1 * R), tp2: tick2(price + s.d * FADE.T2 * R), risk, level: s.level };
}
function fadeTrack(tr, bars) {
  let half = !!tr.half, st = half ? tr.entry : tr.stop, seen = tr.seen ?? tr.t - 1;
  const d = tr.d;
  for (const [t, , h, l] of bars) {
    if (t <= seen) continue;
    seen = t;
    if (d > 0 ? l <= st : h >= st) return { half, end: half ? "even" : "stop", at: t, seen };
    if (t === tr.t) continue;
    if (!half && (d > 0 ? h >= tr.tp1 : l <= tr.tp1)) {
      half = true;
      st = tr.entry;
    }
    if (d > 0 ? h > tr.tp2 : l < tr.tp2) return { half: true, end: "target", at: t, seen };
  }
  return { half, end: null, at: null, seen };
}
var T = (m, now, diff) => clock(F2(now / DAY3) * DAY3 + m, diff);
var buy = (d) => d > 0 ? "sell" : "buy";
function fadeMorning({ levels, price, a, now, diff = 60 }) {
  const left = Math.max(0, F2((F2(now / DAY3) * DAY3 + FADE.w1 - now) / 15)), ok = levels.filter((x) => x.age + left >= FADE.age && Math.abs(x.L - price) <= FADE.reach * a && (x.L - price) * x.d < 0).map((x) => ({ ...x, dist: Math.abs(x.L - price) })).sort((x, y) => x.dist - y.dist);
  const pick = (d) => {
    const r = [];
    for (const x of ok) if (x.d === d && !r.some((y) => Math.abs(y.L - x.L) < 0.25 * a) && r.length < 2) r.push(x);
    return r.map((x) => n02(x.L)).join(" or ");
  }, up = pick(-1), dn = pick(1), win = `${T(FADE.w0, now, diff)} to ${T(FADE.w1, now, diff)}`;
  if (!ok.length) return { kind: "none", text: `NASDAQ today: no level is close
A trade is unlikely. Nothing to do.
I'm still watching ${win} and will text ENTER NOW if one sets up.` };
  const kind = ok[0].dist <= FADE.near * a ? "trade" : "quiet";
  return { kind, text: `NASDAQ today: ${kind === "trade" ? "levels are close, a trade is possible" : "levels are far, a trade is less likely"}
Vest NAS100-PERP is at ${n02(price)}

${up ? `SHORT if it pokes above ${up} and fails
` : ""}${dn ? `LONG if it dips below ${dn} and comes back
` : ""}
Nothing to do now. Don't place orders at these.
From ${win} I'll text GET READY, then ENTER NOW with the exact size, stop and targets. No text means no trade.` };
}
var readyText = (d, at, diff = 60, closed2 = false) => `GET READY: possible ${d > 0 ? "LONG" : "SHORT"} on NASDAQ
Open NAS100-PERP on Vest. Don't enter yet.
${closed2 ? `I'll text ENTER NOW or CANCEL at ${clock(at, diff)}.` : `The candle closes at ${clock(at, diff)}. I'll text ENTER NOW or CANCEL by ${clock(at + FADE.delay, diff)}.`}`;
var enterText = (k, now, by, diff = 60, link = null, two2) => `ENTER NOW: ${k.side} NASDAQ on Vest
Get in by ${clock(by, diff)} or skip it.

1. ${k.d > 0 ? "Long" : "Short"} NAS100-PERP at market, size ${k.units}
2. Stop loss at ${n22(k.stop)}
${k.half > 0 ? `3. Limit to close a third: ${buy(k.d)} ${k.half} at ${n22(k.tp1)}
4. Limit to close the rest: ${buy(k.d)} ${k.rest} at ${n22(k.tp2)}` : `3. Take profit for all of it at ${n22(k.tp2)}`}

This risks about $${k.risk}. Price is near ${n02(k.entry)}.
${k.half > 0 ? "Then leave it alone. I'll text you when to move the stop." : `Take nothing off early. If it reaches ${n22(k.tp1)} I'll text you to move the stop to entry. Most of these lose or scratch; the few that run pay for them.`}${two2 === void 0 ? "" : `

${twoText(two2)}`}${link ? `

One tap fills it in (computer, or phone unfolded and held sideways):
${link}` : ""}`;
var enterButtons = (k, link = null) => [
  [[`Copy size ${k.units}`, { copy: String(k.units) }], [`Copy stop ${k.stop}`, { copy: String(k.stop) }]],
  [[`Copy ${k.half > 0 ? "final target" : "take profit"} ${k.tp2}`, { copy: String(k.tp2) }]],
  ...k.half > 0 ? [[[`Copy third size ${k.half}`, { copy: String(k.half) }], [`Copy third price ${k.tp1}`, { copy: String(k.tp1) }]]] : [],
  ...link ? [[["Fill ticket, $50", { url: link }]]] : []
];
var stopButtons = (tr) => [[[`Copy new stop ${tr.entry}`, { copy: String(tr.entry) }]]];
var noGoText = (why, more) => `CANCEL: no NASDAQ trade
${why}${more ? "\nI'm still watching." : ""}`;
var halfText = (tr) => FADE.part > 0 ? `A THIRD IS OFF: NASDAQ reached ${n22(tr.tp1)}
Do one thing now: move your stop to ${n22(tr.entry)}, your entry.
The rest can't lose after that. Leave the last limit at ${n22(tr.tp2)} alone.` : `MOVE YOUR STOP NOW: NASDAQ reached ${n22(tr.tp1)}
Do one thing: move your stop to ${n22(tr.entry)}, your entry. Take nothing off.
The trade can't lose after that. Leave the take profit at ${n22(tr.tp2)} alone.`;
var endText = (tr, end, more, until) => {
  const tail = more ? `
I'm still watching until ${until}.` : "\nDone for today.";
  return end === "target" ? `FULL TARGET: NASDAQ reached ${n22(tr.tp2)}
The trade is finished. Check Vest shows no position, and cancel the stop if it's still there.${tail}` : end === "even" ? FADE.part > 0 ? `NASDAQ came back to your entry at ${n22(tr.entry)}
The rest is closed at no loss and you kept the profit on the first third. Cancel the last limit at ${n22(tr.tp2)} on Vest.${tail}` : `NASDAQ came back to your entry at ${n22(tr.entry)}
The trade is closed at no loss. That is the plan working. Check Vest shows no position.${tail}` : `STOPPED OUT: NASDAQ hit ${n22(tr.stop)}
A normal loss, about $${tr.risk}. ${FADE.part > 0 ? "Cancel the two limits on Vest if they're still there." : "Check Vest shows no position."}${tail}`;
};
var backText = (tr) => FADE.part > 0 ? `CLOSE THE REST NOW: NASDAQ hit the first target at ${n22(tr.tp1)} and came straight back to your entry
Close what's left at market on Vest, then cancel the leftover stop and limit.` : `CLOSE IT NOW: NASDAQ reached ${n22(tr.tp1)} and came straight back to your entry
Close the trade at market on Vest. The plan was to be out at entry from there.`;
var flatText = (tr, price, half) => `CLOSE IT NOW: end of day for NASDAQ
Close what's left of your ${tr.d > 0 ? "long" : "short"} at market on Vest, then ${FADE.part > 0 ? `cancel the leftover stop and ${half ? "limit" : "limits"}` : "check no stop or take profit is left behind"}. Price is near ${n02(price)}.`;

// src/vesthelper.js
var VEST = { page: "https://next.vestmarkets.com/trade/NAS100-PERP", market: "NAS100-PERP", fresh: 3, wide: 768 };
function vestLink(k, nowMs, test = false) {
  return `${VEST.page}#vh=1&d=${k.d > 0 ? "L" : "S"}&u=${k.units}&sl=${k.stop}&tp=${k.tp2}&h=${k.half}&p1=${k.tp1}&r=${k.risk}&t=${Math.floor(nowMs / 6e4)}${test ? "&x=1" : ""}`;
}
function openLink(k, market, nowMs, { kind = "T", fresh = VEST.fresh, turn = false, test = false } = {}) {
  return `https://next.vestmarkets.com/trade/${market}#vh=2&m=${market}&k=${kind}&d=${k.d > 0 ? "L" : "S"}&u=${k.u}&sl=${k.stop}&e=${k.e}&r=${k.r}&f=${Math.max(1, Math.floor(fresh))}&t=${Math.floor(nowMs / 6e4)}${turn ? "&c=1" : ""}${test ? "&x=1" : ""}`;
}

// src/nqboard.js
var DAY4 = 1440;
var F3 = Math.floor;
var tod4 = (t) => (t % DAY4 + DAY4) % DAY4;
var BOARD = {
  cost: 1.7,
  // points a round trip, as in the tests
  keep: 400,
  // mornings kept on the server
  carry: 20,
  // mornings carried in a link
  twoNeed: 30,
  // alerts before the two-feed note is judged
  maxLink: 2400,
  // characters of payload, so the text stays well inside Telegram's limit
  gap: { min: 1, stop: 1.5, open: 570, end: 720, far: 0.1, tries: 30 },
  // the tested gap rule: 1+ normal candle from yesterday's 4 pm close, stop 1.5 candles, out at that close, the stop or noon
  tested: { fade: 0.1, gap: 0.05, sd: 1.75 },
  // R a trade to plan on (2020 to 2026 broker prices, about 400 fades), and how much one fade trade swings
  url: "https://jacobetwotwo-ai.github.io/onetap/"
};
var END = { stop: 1, even: 2, target: 3, time: 4, fill: 5 };
var END_NAME = Object.fromEntries(Object.entries(END).map(([k, v]) => [v, k]));
var PLAN = { none: 0, quiet: 1, trade: 2 };
var q = (v) => Math.round(v * 4) / 4;
var dateOf = (day2) => new Date(day2 * 864e5).toISOString().slice(0, 10);
var dayName = (day2) => new Date(day2 * 864e5).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
var rText = (r) => `${r >= 0 ? "+" : "-"}${Math.abs(r).toFixed(1)}R`;
function fadeR(tr, cost = BOARD.cost) {
  const R = (tr.e - tr.s) * tr.d;
  if (!(R > 0) || !tr.end) return null;
  const c = cost / R;
  if (tr.end === "stop") return -1 - c;
  if (tr.end === "even") return FADE.part * FADE.T1 - c;
  if (tr.end === "target") return FADE.part * FADE.T1 + (1 - FADE.part) * FADE.T2 - c;
  if (tr.end === "time") {
    const g = (tr.px - tr.e) * tr.d / R;
    return (tr.half ? FADE.part * FADE.T1 + (1 - FADE.part) * g : g) - c;
  }
  return null;
}
var fadeHow = (tr) => tr.end === "stop" ? "Stopped out" : tr.end === "even" ? FADE.part > 0 ? "A third came off, the rest closed at entry" : "Reached 2R, then closed at entry" : tr.end === "target" ? FADE.part > 0 ? "A third came off and the rest reached the full target" : "Reached the full target" : tr.end === "time" ? FADE.part > 0 && tr.half ? "A third came off, the rest closed at the end of the day" : "Closed at the end of the day" : "Still open";
function gapDay({ m15, m1, a, day: day2, cost = BOARD.cost }) {
  const D0 = day2 * DAY4, G2 = BOARD.gap;
  if (!(a > 0)) return null;
  if (SHUT[dateOf(day2)] || EARLY[dateOf(day2)]) return { none: 1, gs: 0 };
  let prev = null;
  for (const b of m15) {
    if (b[0] >= D0) break;
    const d0 = F3(b[0] / DAY4), date = dateOf(d0), dow = new Date(d0 * 864e5).getUTCDay();
    if (tod4(b[0]) === 945 && dow >= 1 && dow <= 5 && !SHUT[date] && !EARLY[date]) prev = b;
  }
  if (!prev || F3(prev[0] / DAY4) < day2 - 5) return null;
  const first = m15.find((b) => b[0] === D0 + G2.open), at = m1.findIndex((b) => b[0] === D0 + G2.open);
  if (!first || at < 0) return null;
  const op = first[1], gap = op - prev[4], gs = Math.abs(gap) / a;
  if (gs < G2.min) return { none: 1, gs };
  const d = gap > 0 ? -1 : 1, e = m1[at][1], tg = prev[4];
  if ((tg - e) * d <= G2.far * a) return { none: 1, gs };
  const R = G2.stop * a, s = e - d * R, c = cost / R, out = (end, x, g) => ({ d, e: q(e), s: q(s), tg: q(tg), gs, end, x: q(x), r: g - c });
  for (let k = at; k < m1.length; k++) {
    const [t, o, h, l] = m1[k];
    if (t >= D0 + G2.end) return out("time", o, (o - e) * d / R);
    if (d > 0 ? l <= s : h >= s) return out("stop", s, -1);
    if (d > 0 ? h >= tg : l <= tg) return out("fill", tg, (tg - e) * d / R);
  }
  return null;
}
var gapHow = (g) => g.end === "stop" ? "Stopped out" : g.end === "fill" ? "Reached yesterday's close" : "Closed at noon";
var b64 = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
var packDay = (day2, r) => [day2, PLAN[r.plan] ?? 0, (r.fade || []).filter((x) => x.end).map((x) => [tod4(x.t), x.d, q(x.e), q(x.s), x.u || 0, x.half ? 1 : 0, END[x.end] || 0, x.px == null ? 0 : q(x.px), x.two === 1 ? 2 : x.two === 0 ? 1 : 0]), r.gap && !r.gap.none && r.gap.end ? [r.gap.d, r.gap.e, r.gap.s, r.gap.tg, END[r.gap.end], r.gap.x, Math.round(r.gap.gs * 100), Math.round(r.gap.r * 100)] : 0];
function packBoard(days, upTo = Infinity) {
  let keys = Object.keys(days || {}).map(Number).filter((d) => d <= upTo).sort((a, b) => a - b).slice(-BOARD.carry), s = "";
  for (; ; ) {
    s = b64(JSON.stringify({ v: 1, n: keys.map((d) => packDay(d, days[d])) }));
    if (s.length <= BOARD.maxLink || keys.length <= 1) return s;
    keys = keys.slice(1);
  }
}
var boardLink = (days, upTo) => `${BOARD.url}#live=${packBoard(days, upTo)}`;
var sum = (a) => a.reduce((x, y) => x + y, 0);
function paperTotals(days) {
  const keys = Object.keys(days || {}).map(Number).sort((a, b) => a - b), fr = [], gr = [];
  for (const d of keys) {
    for (const x of days[d].fade || []) {
      const r = fadeR(x);
      if (r != null) fr.push(r);
    }
    const g = days[d].gap;
    if (g && !g.none && g.end) gr.push(g.r);
  }
  return { fade: { n: fr.length, r: sum(fr) }, gap: { n: gr.length, r: sum(gr) }, days: keys.length, first: keys[0] ?? null };
}
function twoTotals(list) {
  const part = (k) => {
    const a = list.filter((x) => x.two === k && x.r != null);
    return { n: a.length, r: sum(a.map((x) => x.r)) };
  };
  return { both: part(1), only: part(0), need: BOARD.twoNeed };
}
function scoreText(days, day2, diff = 60) {
  const rec = days[day2] || { fade: [], gap: null }, tot = paperTotals(days), L2 = [`NASDAQ scorecard, ${dayName(day2)} (paper only, no orders)`, ""];
  const done = (rec.fade || []).filter((x) => x.end);
  if (!done.length) L2.push("Fade (paper): no trade today.");
  for (const x of done) L2.push(`Fade (paper): ${x.d > 0 ? "LONG" : "SHORT"} at ${clock(x.t, diff)}, ${rText(fadeR(x))}. ${fadeHow(x)}.${x.two === 1 ? " Both feeds showed it." : x.two === 0 ? " Only Vest showed it." : ""}`);
  const g = rec.gap;
  L2.push(g && !g.none && g.end ? `Opening gap test: ${g.d > 0 ? "LONG" : "SHORT"} at the open, ${rText(g.r)}. ${gapHow(g)}.` : "Opening gap test: no gap big enough today.");
  const part = (name, x) => x.n ? `${name} ${rText(x.r)} over ${x.n}${name === "fade" ? ` trade${x.n === 1 ? "" : "s"}` : ""}` : `${name}: none yet`;
  L2.push("", `Since ${tot.first == null ? dayName(day2) : dayName(tot.first)}: ${part("fade", tot.fade)}. ${part("Gap test", tot.gap).replace(/^G/, "G")}.`);
  const T2 = twoTotals(Object.values(days).flatMap((d) => (d.fade || []).map((x) => ({ two: x.two, r: fadeR(x) }))));
  if (T2.both.n + T2.only.n) L2.push(`Two-feed count: both feeds ${rText(T2.both.r)} over ${T2.both.n}, Vest only ${rText(T2.only.r)} over ${T2.only.n}. Judged at ${T2.need} trades.`);
  L2.push("", "Tap to put it in your app:", boardLink(days, day2));
  return L2.join("\n");
}

// src/nqmom.js
var DAY5 = 1440;
var F4 = Math.floor;
var MOM = { look: 14, step: 30, open: 570, close: 960, cost: 6e-5, hard: 1, keep: 400, test: 0.055, wide: 1.3 };
function bandOf(m15, day2, skip = () => false) {
  const by = /* @__PURE__ */ new Map();
  for (const x of m15) {
    const d = F4(x[0] / DAY5), m = x[0] - d * DAY5;
    if (d >= day2 || m < MOM.open || m >= MOM.close) continue;
    const dow = new Date(d * 864e5).getUTCDay();
    if (dow === 0 || dow === 6 || skip(new Date(d * 864e5).toISOString().slice(0, 10))) continue;
    let a = by.get(d);
    if (!a) by.set(d, a = /* @__PURE__ */ new Map());
    a.set(m, x);
  }
  const days = [...by.keys()].sort((a, b) => a - b).filter((d) => by.get(d).size === 26).slice(-MOM.look);
  if (days.length < MOM.look) return null;
  const sg = {};
  for (let k = MOM.step; k <= MOM.close - MOM.open; k += MOM.step) {
    let s = 0;
    for (const d of days) {
      const a = by.get(d);
      s += Math.abs(a.get(MOM.open + k - 15)[4] / a.get(MOM.open)[1] - 1);
    }
    sg[k] = s / days.length;
  }
  const rng = days.map((d) => {
    const a = [...by.get(d).values()];
    return Math.max(...a.map((x) => x[2])) - Math.min(...a.map((x) => x[3]));
  });
  return { sg, days: days.length, avg: Math.round(rng.reduce((s, x) => s + x, 0) / rng.length * 100) / 100, wide: Math.round(rng[rng.length - 1] / (rng.reduce((s, x) => s + x, 0) / rng.length) * 1e3) / 1e3 };
}
function momCheck(band, k, S2, pos) {
  const g = band && band.sg[k];
  if (!(g > 0) || !(S2.o > 0) || !(S2.pc > 0)) return null;
  const up = Math.max(S2.o, S2.pc) * (1 + g), lo = Math.min(S2.o, S2.pc) * (1 - g);
  if (pos > 0) return S2.c < Math.max(up, S2.vw) ? "close" : null;
  if (pos < 0) return S2.c > Math.min(lo, S2.vw) ? "close" : null;
  return S2.c > up ? "long" : S2.c < lo ? "short" : null;
}
var momR = (p, px) => ((px - p.e) * p.d / p.e - MOM.cost) / p.sd;
var momStop = (e, d, sd) => e * (1 - d * MOM.hard * sd);
function momStopHit(p, bars) {
  let seen = p.seen;
  for (const [t, , h, l] of bars) {
    if (t <= seen) continue;
    seen = t;
    if (p.d > 0 ? l <= p.stop : h >= p.stop) return { hit: true, seen, at: t };
  }
  return { hit: false, seen };
}
var isWide = (band) => !!band && band.wide >= MOM.wide;
var wideText = (w) => `NO TREND OR BREAKOUT TODAY
The last full NASDAQ session's range was ${w.toFixed(1)} times normal. Both have done badly the day after, so there are no new entries today.
Already in one? I still text you when to close.`;
function momTally(all) {
  const log = all.filter((x) => !x.sk);
  const n = log.length, sum2 = log.reduce((s, x) => s + x.r, 0);
  return { n, sum: sum2, avg: n ? sum2 / n : 0, wins: log.filter((x) => x.r > 0).length };
}
var rT = (r) => `${r >= 0 ? "+" : "-"}${Math.abs(r).toFixed(1)}R`;
function momText(log, day2, clock2) {
  const today = log.filter((x) => x.day === day2 && !x.sk), T2 = momTally(log);
  const lines = today.map((x) => `${x.d > 0 ? "Long" : "Short"} ${clock2(x.t0)} to ${clock2(x.t1)}: ${rT(x.r)}${x.why === "stop" ? " (hard stop)" : ""}`);
  return `PAPER ONLY, nothing to do: NASDAQ momentum today
${lines.join("\n")}

On paper so far: ${T2.n} ${T2.n === 1 ? "trade" : "trades"}, ${rT(T2.sum)}, ${T2.wins} won. Average ${T2.avg >= 0 ? "+" : "-"}${Math.abs(T2.avg).toFixed(2)}R a trade (the test averaged +${MOM.test.toFixed(2)}R, with 4 in 10 winning).`;
}

// src/trendlive.js
var TREND = { limit: 180, goal: 0.8, min: 5, url: "https://jacobetwotwo-ai.github.io/onetap/" };
var n03 = (v) => Math.round(v).toLocaleString("en-US");
var side = (d) => d > 0 ? "LONG" : "SHORT";
var HEAD = "PRACTICE, don't trade this";
var trendLink = (n, at, k) => `${TREND.url}#tp=${n}-${at}-${k}`;
var trendSync = (n, at) => `

Practice texts so far: ${n}. Tap to update your count:
${trendLink(n, at, "s")}`;
function trendText(ev, by, link) {
  const res = ev.r == null ? "" : ` It made ${ev.r >= 0 ? "+" : "-"}${Math.abs(ev.r).toFixed(1)}R on paper.`;
  const body = ev.k === "e" ? `TREND: go ${side(ev.d)} on NASDAQ near ${n03(ev.px)}
Hard stop at ${n03(ev.stop)}. No target.` : ev.k === "r" ? `TREND: close your ${side(-ev.d).toLowerCase()} and go ${side(ev.d)} on NASDAQ near ${n03(ev.px)}
Hard stop at ${n03(ev.stop)}. No target.${res}` : ev.k === "f" ? `TREND: end of day, close your ${side(ev.d).toLowerCase()} near ${n03(ev.px)}
${res.trim()}` : `TREND: close your ${side(ev.d).toLowerCase()} now, near ${n03(ev.px)}
${res.trim()}`;
  return `${HEAD}
${body}

Could you have done it by ${by}? Tap to count it:
${link}`;
}
var trendStopText = (d, stop, r) => `${HEAD}
TREND: the hard stop on your ${side(d).toLowerCase()} was hit at ${n03(stop)}, ${r >= 0 ? "+" : "-"}${Math.abs(r).toFixed(1)}R on paper.
It would close by itself. Nothing to do.`;

// src/nqbreak.js
var BRK = { or0: 570, or1: 600, last: 720, flat: 955, wide: 1.3, stop: 0.3, late: 4, cost: 6e-5, keep: 400, minOn: 40, plan: 465, market: "NAS100-PERP", two: { big: 200, small: 150, lab: ["Eval", "Funded"] }, test: 0.2 };
// The other half since Dec 29 2026: the 5-minute range retest (one-minute-high-reward-test-2026-12-29)
// Sizes since Dec 29 2026 (aggressive-sizing-final-2026-12-29): each half risks 2% of a $10K account while passing, 1.5% once funded.
var RET = { or1: 575, last: 690, stop: 0.25, late: 4, two: { big: 200, small: 150, lab: ["Eval", "Funded"] }, test: 0.3 };
var TREND2 = { big: 50, small: 25, from: 10300 };
var sized = (w) => {
  const from = w.from ? w.from.toLocaleString("en-US") : "", L = w.lab, l = L ? L.map((x) => x.toLowerCase()) : null;
  return {
    lines: (a, b) => L ? `   ${L[0]}: size ${a}
   ${L[1]}: size ${b}` : `   $${from} or more: size ${a}
   Under $${from}: size ${b}`,
    risk: L ? `Sizes are for a $10K account. The ${l[0]} size risks about $${w.big} on this half, the ${l[1]} one about $${w.small}.` : `Check your account first. The big size risks about $${w.big}, the small one about $${w.small}.`,
    cash: (r) => L ? `about ${cash(r * w.big)} on the ${l[0]} size, ${cash(r * w.small)} on the ${l[1]} one` : `about ${cash(r * w.big)} on the big size, ${cash(r * w.small)} on the small one`,
    buttons: (a, b) => [[`$${w.big}: size ${a}`, { copy: String(a) }], [`$${w.small}: size ${b}`, { copy: String(b) }]]
  };
};
var BZ = sized(BRK.two), RZ = sized(RET.two);
var side4 = (d) => d > 0 ? "LONG" : "SHORT";
var qt = (v) => Math.round(v * 4) / 4;
/** Today's levels from closed 15-minute candles [t, o, h, l, c] in New York minutes, or null when any part is missing. */
function brkLevels(m15, day2) {
  const D0 = day2 * 1440, a = m15.find((x) => x[0] === D0 + BRK.or0), b = m15.find((x) => x[0] === D0 + BRK.or0 + 15), on = m15.filter((x) => x[0] >= D0 - 360 && x[0] < D0 + BRK.or0);
  if (!a || !b || on.length < BRK.minOn) return null;
  return { h: Math.max(a[2], b[2]), l: Math.min(a[3], b[3]), oh: Math.max(...on.map((x) => x[2])), ol: Math.min(...on.map((x) => x[3])) };
}
/** The first 1-minute close outside the 30-minute range, 10:00 to noon. ok says whether it is also past the overnight high or low. */
function brkFirst(v, m1, day2) {
  const D0 = day2 * 1440;
  for (const [t, , , , c] of m1) {
    if (t < D0 + BRK.or1) continue;
    if (t >= D0 + BRK.last) return { none: 1 };
    if (c > v.h || c < v.l) {
      const d = c > v.h ? 1 : -1;
      return { t, d, e: c, ok: d > 0 ? c > v.oh : c < v.ol };
    }
  }
  return null;
}
/** Stop: 0.3 of the average cash-session range over the last 14 full sessions (avg, in points). */
function brkTicket(d, px, avg, rule = BRK) {
  if (!(px > 0) || !(avg > 0) || avg > px * 0.1) return null;
  const stop = qt(px - d * rule.stop * avg), R = (px - stop) * d;
  if (!(R > 0)) return null;
  const u = (usd2) => Math.floor(usd2 / R * 100) / 100, big2 = u(rule.two.big), units = u(rule.two.small);
  return units >= 0.02 ? { d, e: qt(px), stop, R, units, big: big2 } : null;
}
var brkR = (p, x) => ((x - p.e) * p.d - BRK.cost * p.e) / Math.abs(p.e - p.stop);
/** One size per text (Dec 29 2026). The Vest account is in its evaluation unless the file ./vest-funded exists (`nq vest funded`). */
var NEED = /^(TEST|ENTER NOW: (LONG|SHORT) NASDAQ \(|CLOSE NOW: NASDAQ |(RETEST|BREAKOUT) STOPPED OUT|TOO LATE: don't enter the (retest|breakout) |I can't read Vest's NASDAQ prices|NASDAQ alerts can't read Vest's prices)/;
var vestFunded = () => existsSync("./vest-funded");
var pick = (k, w) => vestFunded() ? { u: k.units, usd: w.small, acct: "Funded" } : { u: k.big, usd: w.big, acct: "Eval" };
var twoEnter = (name, otherName, w, k, by, other, out) => {
  const z = pick(k, w), S = side4(k.d), s = S.toLowerCase(), tot = other && other.u > 0 ? Math.round((other.u + z.u) * 100) / 100 : 0;
  return [
    `ENTER NOW: ${S} NASDAQ (${name})${other ? ", your SECOND trade today" : ""}`,
    `Get in by ${by} or skip it.`,
    ...other ? ["", `Already in the ${otherName} ${s}? Keep it, leave its stop alone, and ADD this one.`, `Skipped the ${otherName}? Take this one alone.`] : [],
    "",
    `Tap FILL TICKET below (or type it in by hand), check these 3 things, then press ${k.d > 0 ? "Buy/Long" : "Sell/Short"}:`,
    `1. NAS100-PERP, Market, ${S}. Price near ${n02(k.e)}`,
    `2. Size ${z.u}${other ? " (this trade only)" : ""}`,
    `3. Stop loss ${n22(k.stop)} (${Math.round(Math.abs(k.e - k.stop))} points ${k.d > 0 ? "under" : "over"} the price)`,
    "",
    `Risk: about $${z.usd} if the stop hits. ${z.acct} account size.`,
    ...other ? [tot ? `If you took both, Vest should show ${S} ${tot} in total and two stops: ${other.u} at ${n22(other.stop)} and ${z.u} at ${n22(k.stop)}. If you see only one stop, add the missing one by hand.` : `If you took both, Vest should show two stops: ${n22(other.stop)} and ${n22(k.stop)}. If you see only one, add the missing one by hand.`] : [],
    `After you're in: do nothing. No target. I text you if the stop hits and when to close${out ? `, about ${out}` : ""}.`,
    ...other ? [] : ["A second ENTER NOW may come later today. It will say what to do."]
  ].join("\n");
};
var twoButtons = (w, k, now, late, test, tag = "") => {
  const z = pick(k, w);
  return [[[`FILL TICKET: ${side4(k.d)} ${z.u}`, { url: openLink({ d: k.d, u: z.u, stop: k.stop, e: k.e, r: z.usd }, BRK.market, now, { kind: "T", fresh: late, test }) + tag }]], [[`Copy size ${z.u}`, { copy: String(z.u) }], [`Copy stop ${k.stop}`, { copy: String(k.stop) }]]];
};
var twoExit = (name, otherName, w, p, r, why, sum, other) => {
  const usd = p.usd || (vestFunded() ? w.small : w.big), S = side4(p.d), Name = name[0].toUpperCase() + name.slice(1);
  const head = why === "stop" ? [
    `${name.toUpperCase()} STOPPED OUT: about ${cash(r * usd)}`,
    `NASDAQ should have hit this trade's stop at ${n22(p.stop)}.`,
    other ? `Your ${otherName} trade stays on. Check Vest still shows ${S}${other.u > 0 ? ` ${other.u}` : ""} with a stop at ${n22(other.stop)}. Do nothing else.` : "Check Vest shows no NAS100 trade and no NAS100 stop. If a trade is still open, close it at market.",
    "Didn't take it? Nothing to do."
  ] : [
    `CLOSE NOW: NASDAQ ${S.toLowerCase()}, end of the day`,
    "In a trade? Close your whole NAS100 position at market, then cancel every NAS100 stop.",
    ...other ? ["You had two trades on. One close covers both. A second text like this follows: once you're flat there is nothing more to do."] : [],
    "Not in, or already flat? Nothing to do."
  ];
  return [...head, ...why === "stop" ? [] : [`${Name} result: about ${cash(r * usd)} (${r >= 0 ? "+" : "-"}${Math.abs(r).toFixed(1)}R).`], sum].filter(Boolean).join("\n");
};
var brkEnter = (k, by, other = null, out = "") => twoEnter("breakout", "retest", BRK.two, k, by, other, out);
var brkButtons = (k, now, test = false) => twoButtons(BRK.two, k, now, BRK.late, test);
var brkPlan = (v) => {
  const up = v.h >= v.oh, dn = v.l <= v.ol;
  if (!up && !dn) return `NO BREAKOUT SETUP so far
The first 30 minutes stayed inside the overnight range (${n02(v.ol)} to ${n02(v.oh)}). I only text if that changes.`;
  return `BREAKOUT LEVELS for NASDAQ
${up ? `Long if a 1-minute candle closes above ${n02(v.h)}` : `A close above ${n02(v.h)} doesn't count, it's still under the overnight high`}
${dn ? `Short if a 1-minute candle closes below ${n02(v.l)}` : `A close below ${n02(v.l)} doesn't count, it's still over the overnight low`}
Only the first close outside counts, until noon New York.
Nothing to do yet. Do not enter on your own. Wait for my ENTER NOW text.`;
};
/** The 5-minute range retest, on closed 1-minute candles from 9:30. Same steps as the test: a close outside the 9:30 to 9:35 range, then a dip back to the edge
 *  that closes outside again. First one that is also past the overnight high or low, by 11:30. t is the signal candle's start. */
function retFirst(v, m1, day2) {
  const D0 = day2 * 1440, or = m1.filter((x) => x[0] >= D0 + BRK.or0 && x[0] < D0 + RET.or1);
  if (or.length < 5) return null;
  const H = Math.max(...or.map((x) => x[2])), L = Math.min(...or.map((x) => x[3])), st = { 1: 0, [-1]: 0 };
  for (const [t, , h, l, c] of m1) {
    if (t < D0 + RET.or1) continue;
    if (t + 1 > D0 + RET.last) return { none: 1 };
    for (const d of [1, -1]) {
      const C = c * d, hi = d > 0 ? H : -L, lo = d > 0 ? L : -H, dip = d > 0 ? l : -h;
      if (!st[d]) {
        if (C > hi) st[d] = 1;
        continue;
      }
      let hit = 0;
      if (st[d] === 1 && dip <= hi && C > hi) {
        st[d] = 2;
        hit = 1;
      }
      if (C < lo) st[d] = 3;
      if (hit && (d > 0 ? c > v.oh : c < v.ol)) return { t, d, e: c };
    }
  }
  return null;
}
/** Overnight high and low from closed 15-minute candles, 6 pm to 9:30. */
function retNight(m15, day2) {
  const D0 = day2 * 1440, on = m15.filter((x) => x[0] >= D0 - 360 && x[0] < D0 + BRK.or0);
  return on.length < BRK.minOn ? null : { oh: Math.max(...on.map((x) => x[2])), ol: Math.min(...on.map((x) => x[3])) };
}
var retEnter = (k, by, other = null, out = "") => twoEnter("retest", "breakout", RET.two, k, by, other, out);
var retButtons = (k, now, test = false) => twoButtons(RET.two, k, now, RET.late, test, "&n=R");
var otherOn = (x) => x && x.tr && x.tr.told ? x.tr : null;
var retSum = (log) => {
  const a = log.filter((x) => x.told), s = a.reduce((x, y) => x + y.r, 0);
  return a.length ? `Retests texted so far: ${a.length}, ${s >= 0 ? "+" : "-"}${Math.abs(s).toFixed(1)}R, ${a.filter((x) => x.r > 0).length} won.` : "";
};
var retExit = (p, r, why, log, other = null) => twoExit("retest", "breakout", RET.two, p, r, why, retSum(log), other);
var retTally = (log) => {
  const f = (a) => `${a.length} trades, ${a.reduce((s, x) => s + x.r, 0).toFixed(1)}R, ${a.filter((x) => x.r > 0).length} won`;
  return log.length ? `Retest texted: ${f(log.filter((x) => x.told))}. Tracked only (late or off): ${f(log.filter((x) => !x.told))}.` : "No retest trades yet. It watches from 9:35 to 11:30 am New York.";
};
var brkNo = (why) => `NO BREAKOUT TRADE TODAY
${why} You can stop watching for this one.`;
var brkSum = (log) => {
  const a = log.filter((x) => x.told), s = a.reduce((x, y) => x + y.r, 0);
  return a.length ? `Breakouts texted so far: ${a.length}, ${s >= 0 ? "+" : "-"}${Math.abs(s).toFixed(1)}R, ${a.filter((x) => x.r > 0).length} won.` : "";
};
var brkExit = (p, r, why, log, other = null) => twoExit("breakout", "retest", BRK.two, p, r, why, brkSum(log), other);
var brkTally = (log) => {
  const f = (a) => `${a.length} trades, ${a.reduce((s, x) => s + x.r, 0).toFixed(1)}R, ${a.filter((x) => x.r > 0).length} won`;
  return log.length ? `Breakout texted: ${f(log.filter((x) => x.told))}. Tracked only (late or off): ${f(log.filter((x) => !x.told))}.` : "No breakout trades yet. It watches from 10:00 am to noon New York.";
};

var TZ = sized(TREND2);

// src/trendticket.js
var TT = { sym: "QQQ-USD-PERP", page: "QQQ-PERP", risk: TREND2.small, late: 3 };
var n23 = (v) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
var side2 = (d) => d > 0 ? "LONG" : "SHORT";
var low = (d) => side2(d).toLowerCase();
var rr = (r) => `${r >= 0 ? "+" : "-"}${Math.abs(r).toFixed(1)}R, ${TZ.cash(r)}`;
function trendTicket(d, px, sd) {
  if (!(px > 0) || !(sd > 0) || sd > 0.2) return null;
  const stop = Math.round(px * (1 - d * sd) * 100) / 100, R = Math.abs(px - stop), units = Math.floor(TT.risk / R * 100) / 100, big2 = Math.floor(TREND2.big / R * 100) / 100;
  return units > 0 ? { d, e: Math.round(px * 100) / 100, stop, units, big: big2, risk: units * R } : null;
}
var trendEnter = (k, by, old = null) => [
  `ENTER NOW: ${side2(k.d)} TREND on Vest`,
  `Get in by ${by} or skip it.`,
  "",
  ...old ? [`1. Close your QQQ ${low(old.d)} at market and cancel its stop, if you have one (${rr(old.r)} on paper)`, `2. ${k.d > 0 ? "Long" : "Short"} QQQ-PERP at market`, TZ.lines(k.big, k.units), `3. Stop loss at ${n23(k.stop)}`] : [`1. ${k.d > 0 ? "Long" : "Short"} QQQ-PERP at market`, TZ.lines(k.big, k.units), `2. Stop loss at ${n23(k.stop)}`],
  "",
  `No target. I text you when to close. QQQ is near ${n23(k.e)}.`,
  TZ.risk
].join("\n");
var trendButtons = (k, now, turn = false) => [TZ.buttons(k.big, k.units), [[`Copy stop ${k.stop}`, { copy: String(k.stop) }]], [[`Fill ticket, $${TREND2.big}`, { url: openLink({ d: k.d, u: k.big, stop: k.stop, e: k.e, r: TREND2.big }, TT.page, now, { turn }) }], [`Fill ticket, $${TREND2.small}`, { url: openLink({ d: k.d, u: k.units, stop: k.stop, e: k.e, r: TREND2.small }, TT.page, now, { turn }) }]]];
var tooLate = (d, name) => `TOO LATE: don't enter the ${name} ${low(d)} now
If you're already in, nothing changes. Keep your stop where it is.
If you're not, skip it and wait for the next ENTER NOW.`;
var trendExit = (d, r, why, stop = 0) => why === "stop" ? `TREND STOPPED OUT
QQQ should have hit your stop near ${n23(stop)}, ${rr(r)}. Check that Vest shows no QQQ trade. If it's still open, close it.` : `CLOSE TREND NOW: ${why === "day end" ? "end of the day" : "the move is over"}
If you're in, close your QQQ ${low(d)} at market and cancel the stop.
On paper ${rr(r)}. Not in? Nothing to do.`;
var trendScore = (text) => text.replace(/^PAPER ONLY, nothing to do: NASDAQ momentum today/, "TREND today, as texted. Nothing to do").replace("On paper so far", "All trend trades so far, on paper");

// bot/mompass.js
var DAY6 = 1440;
var F5 = Math.floor;
var wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function passMom({ now, mom, feed, send, note = () => {
}, pause = wait, practice = false, live: live2 = false, sent = () => 0 }) {
  const t = nyMin(now), day2 = F5(t / DAY6), m = t - day2 * DAY6, dow = new Date(t * 6e4).getUTCDay(), date = new Date(t * 6e4).toISOString().slice(0, 10), diff = t - (F5(now / 6e4) - 360);
  mom.log ||= [];
  if (dow === 0 || dow === 6 || SHUT[date] || EARLY[date]) return "closed";
  if (mom.day !== day2) Object.assign(mom, { day: day2, band: null, pos: null, chk: 0, o: 0, pc: 0, sent: 0, bad: 0, wsent: 0 });
  const k = F5((m - MOM.open) / MOM.step) * MOM.step, slot = MOM.open + k, due = k >= MOM.step && k < MOM.close - MOM.open && m - slot <= 2 && mom.chk !== slot, over = m >= MOM.close;
  const say = async (ev) => {
    if (!practice || ev.sk) return;
    try {
      if (ev.k === "stop") return await send(trendStopText(ev.d, ev.stop, ev.r), true);
      const n = (mom.texts || 0) + 1;
      await send(trendText(ev, clock(t + 3, diff), trendLink(n, F5((sent() || now) / 1e3), ev.k)));
      mom.texts = n;
    } catch (e) {
      note(`trend practice text: ${String(e.message).slice(0, 80)}`);
    }
  };
  const tell = async () => {
    while (mom.due?.length) {
      const q2 = mom.due[0];
      if (q2.day !== day2) {
        mom.due.shift();
        continue;
      }
      await send(q2.text);
      mom.due.shift();
    }
  };
  const out = async (ev) => {
    if (!live2 || !ev.told) return;
    (mom.due ||= []).push({ day: day2, text: trendExit(ev.d, ev.r, ev.why, ev.qs) });
    try {
      await tell();
    } catch (e) {
      note(`trend close text, will retry: ${String(e.message).slice(0, 80)}`);
    }
  };
  const enter = async (p, old) => {
    if (!live2) return;
    let k2 = null;
    try {
      k2 = trendTicket(p.d, await feed.quote(TT.sym), p.sd);
      if (!k2) throw new Error("no QQQ price");
      await send(trendEnter(k2, clock(t + TT.late, diff), old && old.told ? old : null), false, trendButtons(k2, now, !!(old && old.told)));
      p.told = 1;
      p.qs = k2.stop;
      note(`trend live: ${k2.d > 0 ? "long" : "short"} QQQ ${k2.units} at ${k2.e}, stop ${k2.stop}`);
    } catch (e) {
      note(`trend entry text: ${String(e.message).slice(0, 80)}`);
      if (old) await out(old);
    }
  };
  if (live2) {
    try {
      await tell();
      if (mom.pos && mom.pos.told && !mom.pos.late && t >= mom.pos.t + TT.late) {
        if (t < mom.pos.t + 10) await send(tooLate(mom.pos.d, "TREND"));
        mom.pos.late = 1;
      }
    } catch (e) {
      note(`trend text: ${String(e.message).slice(0, 80)}`);
    }
  }
  const close = (px, at, why) => {
    const p = mom.pos, r = momR(p, px);
    mom.log.push({ day: day2, t0: p.t, t1: at, d: p.d, e: p.e, x: px, r: Math.round(r * 1e3) / 1e3, why, ...p.sk ? { sk: 1 } : {} });
    if (mom.log.length > MOM.keep) mom.log.splice(0, mom.log.length - MOM.keep);
    mom.pos = null;
    note(`momentum paper: ${p.d > 0 ? "long" : "short"} closed (${why}) ${r.toFixed(2)}R`);
    return { d: p.d, stop: p.stop, r, why, told: p.told, qs: p.qs, sk: p.sk };
  };
  if (!mom.pos && !due) {
    if (over && mom.sent !== day2 && mom.log.some((x) => x.day === day2 && !x.sk)) {
      await send((live2 ? trendScore : (x) => x)(momText(mom.log, day2, (x) => clock(x, diff))) + (practice && mom.texts ? trendSync(mom.texts, F5((sent() || now) / 1e3)) : ""), true);
      mom.sent = day2;
      return "paper text";
    }
    return "nothing due";
  }
  if (mom.band === "none") return "no band today";
  let bars;
  try {
    const read = async () => (await feed.bars("1m")).filter((x) => x[0] + 6e4 <= now).map((x) => [nyMin(x[0]), ...x.slice(1)]).filter((x) => x[0] >= day2 * DAY6 + MOM.open && x[0] < day2 * DAY6 + MOM.close);
    bars = await read();
    for (let n = 0; n < 4 && due && (!bars.length || bars[bars.length - 1][0] < t - 1); n++) {
      await pause(4e3);
      bars = await read();
    }
    if (!bars.length) throw new Error("no 1-minute candles");
  } catch (e) {
    note(`momentum feed: ${String(e.message).slice(0, 80)}`);
    return "feed error";
  }
  const last = bars[bars.length - 1];
  if (mom.pos) {
    const h = momStopHit(mom.pos, bars);
    mom.pos.seen = h.seen;
    if (h.hit) {
      const ev = close(mom.pos.stop, h.at, "stop");
      await say({ ...ev, k: "stop" });
      await out(ev);
    } else if (over) {
      const ev = close(last[4], day2 * DAY6 + MOM.close, "day end");
      await say({ ...ev, k: "f", px: last[4] });
      await out(ev);
    }
  }
  if (!due || over) return mom.pos ? "in a paper trade" : "flat";
  try {
    if (!mom.band || mom.band.wide === void 0) {
      const b = bandOf((await feed.bandBars(now)).filter((x) => x[0] + 9e5 <= now).map((x) => [nyMin(x[0]), ...x.slice(1)]), day2, (d) => !!(SHUT[d] || EARLY[d]));
      if (!b) {
        mom.band = "none";
        note("momentum: fewer than 14 full sessions of history, no paper trades today");
        return "no band today";
      }
      mom.band = b;
      note(`trend: last full session's range was ${b.wide} times normal${isWide(b) ? ", no entries today" : ""}`);
    }
    if (isWide(mom.band) && (live2 || practice) && mom.wsent !== day2) {
      try {
        await send(wideText(mom.band.wide), true);
        mom.wsent = day2;
      } catch (e) {
        note(`trend skip text, will retry: ${String(e.message).slice(0, 80)}`);
      }
    }
    if (!(mom.o > 0) || !(mom.pc > 0)) {
      const q2 = (await feed.bars("15m")).map((x) => [nyMin(x[0]), ...x.slice(1)]), o = q2.find((x) => x[0] === day2 * DAY6 + MOM.open), pc = q2.filter((x) => x[0] < day2 * DAY6 && x[0] - F5(x[0] / DAY6) * DAY6 === MOM.close - 15).pop();
      if (!o || !pc || day2 * DAY6 - pc[0] > 5 * DAY6) throw new Error("today's open or the prior close is missing");
      mom.o = o[1];
      mom.pc = pc[4];
    }
    if (last[0] < t - 1) throw new Error("the last minute is missing");
    const S2 = { o: mom.o, pc: mom.pc, c: last[4], vw: bars.reduce((s, x) => s + (x[2] + x[3] + x[4]) / 3, 0) / bars.length }, px = await feed.price();
    mom.chk = slot;
    let act = momCheck(mom.band, k, S2, mom.pos ? mom.pos.d : 0);
    let ended = null;
    if (act === "close") {
      ended = close(px, t, "band");
      act = momCheck(mom.band, k, S2, 0);
    }
    if (act === "long" || act === "short") {
      const d = act === "long" ? 1 : -1, sd = mom.band.sg[MOM.close - MOM.open];
      mom.pos = { d, e: px, sd, stop: momStop(px, d, sd), t, seen: last[0] };
      if (isWide(mom.band)) {
        mom.pos.sk = 1;
        note(`trend skipped (wide day), tracked on paper: ${act} at ${Math.round(px)}`);
        if (ended) {
          await say({ ...ended, k: "x", px });
          await out(ended);
        }
        return "skipped " + act;
      }
      note(`momentum paper: ${act} at ${Math.round(px)}, hard stop ${Math.round(mom.pos.stop)}`);
      await say({ k: ended ? "r" : "e", d, px, stop: mom.pos.stop, r: ended ? ended.r : null });
      await enter(mom.pos, ended);
      return "paper " + act;
    }
    if (ended) {
      await say({ ...ended, k: "x", px });
      await out(ended);
    }
  } catch (e) {
    note(`momentum check: ${String(e.message).slice(0, 80)}`);
    mom.bad++;
    return "check skipped";
  }
  return mom.pos ? "in a paper trade" : "flat";
}

// node_modules/@noble/hashes/utils.js
function isBytes(a) {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
}
var atitle = (title) => title ? `"${title}" ` : "";
function anumber(n, title = "") {
  if (typeof n !== "number")
    throw new TypeError(atitle(title) + "expected number, got " + typeof n);
  if (!Number.isSafeInteger(n) || n < 0)
    throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
  return n;
}
function _checkOutputLength(length, title = "outputLen") {
  anumber(length, title);
  if (length >= 2 ** 29)
    throw new RangeError(atitle(title) + "expected fewer than 2^29 bytes");
  return length;
}
function abool(value, title = "") {
  if (typeof value !== "boolean")
    throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
  return value;
}
function abytes(value, length, title = "") {
  if (isBytes(value) && (length === void 0 || value.length === length))
    return value;
  if (length !== void 0)
    anumber(length, "length");
  const bytes = isBytes(value);
  const ofLen = length !== void 0 ? ` of length ${length}` : "";
  const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
  const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
  if (!bytes)
    throw new TypeError(message);
  throw new RangeError(message);
}
function ahash(h) {
  if (typeof h !== "function" || typeof h.create !== "function")
    throw new TypeError("expected hash wrapped by utils.createHasher");
  if (Object.prototype.hasOwnProperty.call(h, "tupleMode") && h.tupleMode)
    throw new TypeError("expected a byte-stream hash");
  anumber(h.outputLen);
  anumber(h.blockLen);
  if (h.outputLen < 1 || h.blockLen < 1)
    throw new Error("hash blockLen / outputLen must be >= 1");
}
function aexists(instance, checkFinished = true) {
  if (checkFinished !== true && checkFinished !== false)
    throw new TypeError('"checkFinished" expected boolean, got type=' + typeof checkFinished);
  if (instance.destroyed)
    throw new Error("hash was destroyed");
  if (checkFinished && instance.finished)
    throw new Error("digest() was already called");
}
function aoutput(out, instance) {
  abytes(out, void 0, "output");
  const min = instance.outputLen;
  if (!(out.length >= min)) {
    throw new RangeError('"output" expected length >= ' + min);
  }
}
function _i32(arr) {
  return new Int32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4));
}
function clean(...arrays) {
  for (let i = 0; i < arrays.length; i++) {
    arrays[i].fill(0);
  }
}
function createView(arr) {
  return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
}
var isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
function byteSwap(word2) {
  return word2 << 24 & 4278190080 | word2 << 8 & 16711680 | word2 >>> 8 & 65280 | word2 >>> 24 & 255;
}
function byteSwap32(arr) {
  for (let i = 0; i < arr.length; i++) {
    arr[i] = byteSwap(arr[i]);
  }
  return arr;
}
var swap32IfBE = isLE ? (u) => u : byteSwap32;
function _hashOnce(hash, message) {
  try {
    _checkOutputLength(hash.outputLen);
    return hash.update(message).digest();
  } catch (error) {
    hash.destroy();
    throw error;
  }
}
function _digestOutput(hash) {
  let out;
  try {
    out = new Uint8Array(_checkOutputLength(hash.outputLen));
    hash.digestInto(out);
    return out;
  } catch (error) {
    if (out)
      clean(out);
    hash.destroy();
    throw error;
  }
}
function _wrapShortHash(stateful, maxLen, direct, onlyDefaultOpts = false) {
  const U8_PROTOTYPE = Uint8Array.prototype;
  const GET_PROTOTYPE = Object.getPrototypeOf;
  const IS_VIEW = ArrayBuffer.isView;
  const HAS_OWN = Object.prototype.hasOwnProperty;
  const GET_TAG = Object.getOwnPropertyDescriptor(GET_PROTOTYPE(U8_PROTOTYPE), Symbol.toStringTag).get;
  const oneShot = (msg, opts) => (
    // These intrinsic checks cannot invoke input-controlled code: Proxies fail isView before
    // getPrototypeOf, while subclasses, Buffer, cross-realm views, and forged metadata stay on the
    // stateful path. Passing all checks guarantees a plain Uint8Array, so abytes(msg) is skipped.
    onlyDefaultOpts && opts !== void 0 || !IS_VIEW(msg) || GET_PROTOTYPE(msg) !== U8_PROTOTYPE || GET_TAG.call(msg) !== "Uint8Array" || HAS_OWN.call(msg, "length") || HAS_OWN.call(msg, "buffer") || HAS_OWN.call(msg, "byteOffset") || HAS_OWN.call(msg, "byteLength") || msg.length > maxLen ? stateful(msg, opts) : direct(msg, msg.length)
  );
  return Object.freeze(Object.assign(oneShot, stateful));
}
function _initHasher(hashC, hashCons, info) {
  const tmp = hashCons(void 0);
  hashC.outputLen = tmp.outputLen;
  hashC.blockLen = tmp.blockLen;
  hashC.canXOF = tmp.canXOF;
  hashC.create = (opts) => hashCons(opts);
  if (info)
    Object.assign(hashC, info);
  return Object.freeze(hashC);
}
function _createHasher(hashCons, info) {
  const hashC = (msg, opts) => {
    const h = hashCons(opts);
    try {
      return h.update(msg).digest();
    } catch (error) {
      h.destroy();
      throw error;
    }
  };
  return _initHasher(hashC, hashCons, info);
}
var oidNist = (suffix) => ({
  // Current NIST hashAlgs suffixes used here fit in one DER subidentifier octet.
  // Larger suffix values would need base-128 OID encoding and a different length byte.
  oid: Uint8Array.from([6, 9, 96, 134, 72, 1, 101, 3, 4, 2, suffix])
});

// node_modules/@noble/hashes/sha3.js
var SHA3_IOTA = /* @__PURE__ */ (() => {
  const t = new Int32Array(48);
  for (let round = 0, R = 1; round < 24; round++) {
    for (let j = 0; j < 7; j++) {
      R = (R << 1 ^ (R >> 7) * 113) & 255;
      if (R & 2) {
        if (j === 0)
          t[round] ^= 1;
        else
          t[round + 24] ^= 1 << (1 << j - 1) - 1;
      }
    }
  }
  return t;
})();
var SHA3_SCRATCH = /* @__PURE__ */ new Int32Array(50);
var rotl = (x, s) => x << s | x >>> 32 - s;
function keccakP1600BI(s, rounds) {
  const t = SHA3_SCRATCH;
  let v;
  let c0, c1, c2, c3, c4;
  let c5, c6, c7, c8, c9;
  let d0, d1, d2, d3, d4;
  let d5, d6, d7, d8, d9;
  let e0, e1, e2, e3, e4;
  c0 = s[0] ^ s[10] ^ s[20] ^ s[30] ^ s[40];
  c1 = s[1] ^ s[11] ^ s[21] ^ s[31] ^ s[41];
  c2 = s[2] ^ s[12] ^ s[22] ^ s[32] ^ s[42];
  c3 = s[3] ^ s[13] ^ s[23] ^ s[33] ^ s[43];
  c4 = s[4] ^ s[14] ^ s[24] ^ s[34] ^ s[44];
  c5 = s[5] ^ s[15] ^ s[25] ^ s[35] ^ s[45];
  c6 = s[6] ^ s[16] ^ s[26] ^ s[36] ^ s[46];
  c7 = s[7] ^ s[17] ^ s[27] ^ s[37] ^ s[47];
  c8 = s[8] ^ s[18] ^ s[28] ^ s[38] ^ s[48];
  c9 = s[9] ^ s[19] ^ s[29] ^ s[39] ^ s[49];
  const start = 24 - rounds;
  for (let round = start & ~1; round < 24; round++) {
    if (round < start)
      t.set(s);
    else {
      const a = s, b = t;
      d0 = rotl(c3, 1) ^ c8;
      d1 = c2 ^ c9;
      d2 = rotl(c5, 1) ^ c0;
      d3 = c4 ^ c1;
      d4 = rotl(c7, 1) ^ c2;
      d5 = c6 ^ c3;
      d6 = rotl(c9, 1) ^ c4;
      d7 = c8 ^ c5;
      d8 = rotl(c1, 1) ^ c6;
      d9 = c0 ^ c7;
      e0 = a[0] ^ d0;
      e1 = rotl(a[12] ^ d2, 22);
      e2 = rotl(a[25] ^ d5, 22);
      e3 = rotl(a[37] ^ d7, 11);
      e4 = rotl(a[48] ^ d8, 7);
      v = e0 ^ e1 & e2 ^ SHA3_IOTA[round];
      b[0] = v;
      c0 = v;
      v = e1 ^ ~e2 & e3;
      b[2] = v;
      c2 = v;
      v = ~e2 ^ (e3 | e4);
      b[4] = v;
      c4 = v;
      v = e3 ^ e4 & e0;
      b[6] = v;
      c6 = v;
      v = e4 ^ (e0 | e1);
      b[8] = v;
      c8 = v;
      e0 = rotl(a[6] ^ d6, 14);
      e1 = rotl(a[18] ^ d8, 10);
      e2 = rotl(a[21] ^ d1, 2);
      e3 = rotl(a[33] ^ d3, 23);
      e4 = rotl(a[45] ^ d5, 31);
      v = e0 ^ e1 & e2;
      b[10] = v;
      c0 ^= v;
      v = e1 ^ (e2 | e3);
      b[12] = v;
      c2 ^= v;
      v = e2 ^ (~e3 | e4);
      b[14] = v;
      c4 ^= v;
      v = e3 ^ e4 & e0;
      b[16] = v;
      c6 ^= v;
      v = e4 ^ (e0 | e1);
      b[18] = v;
      c8 ^= v;
      e0 = rotl(a[3] ^ d3, 1);
      e1 = rotl(a[14] ^ d4, 3);
      e2 = rotl(a[27] ^ d7, 13);
      e3 = rotl(a[38] ^ d8, 4);
      e4 = rotl(a[40] ^ d0, 9);
      v = e0 ^ e1 & e2;
      b[20] = v;
      c0 ^= v;
      v = e1 ^ (e2 | e3);
      b[22] = v;
      c2 ^= v;
      v = e2 ^ e3 & e4;
      b[24] = v;
      c4 ^= v;
      v = e3 ^ (e4 | ~e0);
      b[26] = v;
      c6 ^= v;
      v = e4 ^ (e0 | e1);
      b[28] = v;
      c8 ^= v;
      e0 = rotl(a[9] ^ d9, 14);
      e1 = rotl(a[10] ^ d0, 18);
      e2 = rotl(a[22] ^ d2, 5);
      e3 = rotl(a[35] ^ d5, 8);
      e4 = rotl(a[46] ^ d6, 28);
      v = e0 ^ (e1 | e2);
      b[30] = v;
      c0 ^= v;
      v = e1 ^ e2 & ~e3;
      b[32] = v;
      c2 ^= v;
      v = e2 ^ e3 & e4;
      b[34] = v;
      c4 ^= v;
      v = e3 ^ (e4 | e0);
      b[36] = v;
      c6 ^= v;
      v = e4 ^ e0 & e1;
      b[38] = v;
      c8 ^= v;
      e0 = rotl(a[4] ^ d4, 31);
      e1 = rotl(a[17] ^ d7, 28);
      e2 = rotl(a[29] ^ d9, 20);
      e3 = rotl(a[31] ^ d1, 21);
      e4 = rotl(a[42] ^ d2, 1);
      v = e0 ^ e1 & e2;
      b[40] = v;
      c0 ^= v;
      v = e1 ^ (e2 | ~e3);
      b[42] = v;
      c2 ^= v;
      v = e2 ^ (e3 | e4);
      b[44] = v;
      c4 ^= v;
      v = e3 ^ e4 & e0;
      b[46] = v;
      c6 ^= v;
      v = e4 ^ (e0 | e1);
      b[48] = v;
      c8 ^= v;
      e0 = a[1] ^ d1;
      e1 = rotl(a[13] ^ d3, 22);
      e2 = rotl(a[24] ^ d4, 21);
      e3 = rotl(a[36] ^ d6, 10);
      e4 = rotl(a[49] ^ d9, 7);
      v = e0 ^ e1 & e2 ^ SHA3_IOTA[round + 24];
      b[1] = v;
      c1 = v;
      v = e1 ^ ~e2 & e3;
      b[3] = v;
      c3 = v;
      v = ~e2 ^ (e3 | e4);
      b[5] = v;
      c5 = v;
      v = e3 ^ e4 & e0;
      b[7] = v;
      c7 = v;
      v = e4 ^ (e0 | e1);
      b[9] = v;
      c9 = v;
      e0 = rotl(a[7] ^ d7, 14);
      e1 = rotl(a[19] ^ d9, 10);
      e2 = rotl(a[20] ^ d0, 1);
      e3 = rotl(a[32] ^ d2, 22);
      e4 = rotl(a[44] ^ d4, 30);
      v = e0 ^ e1 & e2;
      b[11] = v;
      c1 ^= v;
      v = e1 ^ (e2 | e3);
      b[13] = v;
      c3 ^= v;
      v = e2 ^ (~e3 | e4);
      b[15] = v;
      c5 ^= v;
      v = e3 ^ e4 & e0;
      b[17] = v;
      c7 ^= v;
      v = e4 ^ (e0 | e1);
      b[19] = v;
      c9 ^= v;
      e0 = a[2] ^ d2;
      e1 = rotl(a[15] ^ d5, 3);
      e2 = rotl(a[26] ^ d6, 12);
      e3 = rotl(a[39] ^ d9, 4);
      e4 = rotl(a[41] ^ d1, 9);
      v = e0 ^ e1 & e2;
      b[21] = v;
      c1 ^= v;
      v = e1 ^ (e2 | e3);
      b[23] = v;
      c3 ^= v;
      v = e2 ^ e3 & e4;
      b[25] = v;
      c5 ^= v;
      v = e3 ^ (e4 | ~e0);
      b[27] = v;
      c7 ^= v;
      v = e4 ^ (e0 | e1);
      b[29] = v;
      c9 ^= v;
      e0 = rotl(a[8] ^ d8, 13);
      e1 = rotl(a[11] ^ d1, 18);
      e2 = rotl(a[23] ^ d3, 5);
      e3 = rotl(a[34] ^ d4, 7);
      e4 = rotl(a[47] ^ d7, 28);
      v = e0 ^ (e1 | e2);
      b[31] = v;
      c1 ^= v;
      v = e1 ^ e2 & ~e3;
      b[33] = v;
      c3 ^= v;
      v = e2 ^ e3 & e4;
      b[35] = v;
      c5 ^= v;
      v = e3 ^ (e4 | e0);
      b[37] = v;
      c7 ^= v;
      v = e4 ^ e0 & e1;
      b[39] = v;
      c9 ^= v;
      e0 = rotl(a[5] ^ d5, 31);
      e1 = rotl(a[16] ^ d6, 27);
      e2 = rotl(a[28] ^ d8, 19);
      e3 = rotl(a[30] ^ d0, 20);
      e4 = rotl(a[43] ^ d3, 1);
      v = e0 ^ e1 & e2;
      b[41] = v;
      c1 ^= v;
      v = e1 ^ (e2 | ~e3);
      b[43] = v;
      c3 ^= v;
      v = e2 ^ (e3 | e4);
      b[45] = v;
      c5 ^= v;
      v = e3 ^ e4 & e0;
      b[47] = v;
      c7 ^= v;
      v = e4 ^ (e0 | e1);
      b[49] = v;
      c9 ^= v;
    }
    round++;
    {
      const a = t, b = s;
      d0 = rotl(c3, 1) ^ c8;
      d1 = c2 ^ c9;
      d2 = rotl(c5, 1) ^ c0;
      d3 = c4 ^ c1;
      d4 = rotl(c7, 1) ^ c2;
      d5 = c6 ^ c3;
      d6 = rotl(c9, 1) ^ c4;
      d7 = c8 ^ c5;
      d8 = rotl(c1, 1) ^ c6;
      d9 = c0 ^ c7;
      e0 = a[0] ^ d0;
      e1 = rotl(a[12] ^ d2, 22);
      e2 = rotl(a[25] ^ d5, 22);
      e3 = rotl(a[37] ^ d7, 11);
      e4 = rotl(a[48] ^ d8, 7);
      v = e0 ^ e1 & e2 ^ SHA3_IOTA[round];
      b[0] = v;
      c0 = v;
      v = e1 ^ ~e2 & e3;
      b[2] = v;
      c2 = v;
      v = ~e2 ^ (e3 | e4);
      b[4] = v;
      c4 = v;
      v = e3 ^ e4 & e0;
      b[6] = v;
      c6 = v;
      v = e4 ^ (e0 | e1);
      b[8] = v;
      c8 = v;
      e0 = rotl(a[6] ^ d6, 14);
      e1 = rotl(a[18] ^ d8, 10);
      e2 = rotl(a[21] ^ d1, 2);
      e3 = rotl(a[33] ^ d3, 23);
      e4 = rotl(a[45] ^ d5, 31);
      v = e0 ^ e1 & e2;
      b[10] = v;
      c0 ^= v;
      v = e1 ^ (e2 | e3);
      b[12] = v;
      c2 ^= v;
      v = e2 ^ (~e3 | e4);
      b[14] = v;
      c4 ^= v;
      v = e3 ^ e4 & e0;
      b[16] = v;
      c6 ^= v;
      v = e4 ^ (e0 | e1);
      b[18] = v;
      c8 ^= v;
      e0 = rotl(a[3] ^ d3, 1);
      e1 = rotl(a[14] ^ d4, 3);
      e2 = rotl(a[27] ^ d7, 13);
      e3 = rotl(a[38] ^ d8, 4);
      e4 = rotl(a[40] ^ d0, 9);
      v = e0 ^ e1 & e2;
      b[20] = v;
      c0 ^= v;
      v = e1 ^ (e2 | e3);
      b[22] = v;
      c2 ^= v;
      v = e2 ^ e3 & e4;
      b[24] = v;
      c4 ^= v;
      v = e3 ^ (e4 | ~e0);
      b[26] = v;
      c6 ^= v;
      v = e4 ^ (e0 | e1);
      b[28] = v;
      c8 ^= v;
      e0 = rotl(a[9] ^ d9, 14);
      e1 = rotl(a[10] ^ d0, 18);
      e2 = rotl(a[22] ^ d2, 5);
      e3 = rotl(a[35] ^ d5, 8);
      e4 = rotl(a[46] ^ d6, 28);
      v = e0 ^ (e1 | e2);
      b[30] = v;
      c0 ^= v;
      v = e1 ^ e2 & ~e3;
      b[32] = v;
      c2 ^= v;
      v = e2 ^ e3 & e4;
      b[34] = v;
      c4 ^= v;
      v = e3 ^ (e4 | e0);
      b[36] = v;
      c6 ^= v;
      v = e4 ^ e0 & e1;
      b[38] = v;
      c8 ^= v;
      e0 = rotl(a[4] ^ d4, 31);
      e1 = rotl(a[17] ^ d7, 28);
      e2 = rotl(a[29] ^ d9, 20);
      e3 = rotl(a[31] ^ d1, 21);
      e4 = rotl(a[42] ^ d2, 1);
      v = e0 ^ e1 & e2;
      b[40] = v;
      c0 ^= v;
      v = e1 ^ (e2 | ~e3);
      b[42] = v;
      c2 ^= v;
      v = e2 ^ (e3 | e4);
      b[44] = v;
      c4 ^= v;
      v = e3 ^ e4 & e0;
      b[46] = v;
      c6 ^= v;
      v = e4 ^ (e0 | e1);
      b[48] = v;
      c8 ^= v;
      e0 = a[1] ^ d1;
      e1 = rotl(a[13] ^ d3, 22);
      e2 = rotl(a[24] ^ d4, 21);
      e3 = rotl(a[36] ^ d6, 10);
      e4 = rotl(a[49] ^ d9, 7);
      v = e0 ^ e1 & e2 ^ SHA3_IOTA[round + 24];
      b[1] = v;
      c1 = v;
      v = e1 ^ ~e2 & e3;
      b[3] = v;
      c3 = v;
      v = ~e2 ^ (e3 | e4);
      b[5] = v;
      c5 = v;
      v = e3 ^ e4 & e0;
      b[7] = v;
      c7 = v;
      v = e4 ^ (e0 | e1);
      b[9] = v;
      c9 = v;
      e0 = rotl(a[7] ^ d7, 14);
      e1 = rotl(a[19] ^ d9, 10);
      e2 = rotl(a[20] ^ d0, 1);
      e3 = rotl(a[32] ^ d2, 22);
      e4 = rotl(a[44] ^ d4, 30);
      v = e0 ^ e1 & e2;
      b[11] = v;
      c1 ^= v;
      v = e1 ^ (e2 | e3);
      b[13] = v;
      c3 ^= v;
      v = e2 ^ (~e3 | e4);
      b[15] = v;
      c5 ^= v;
      v = e3 ^ e4 & e0;
      b[17] = v;
      c7 ^= v;
      v = e4 ^ (e0 | e1);
      b[19] = v;
      c9 ^= v;
      e0 = a[2] ^ d2;
      e1 = rotl(a[15] ^ d5, 3);
      e2 = rotl(a[26] ^ d6, 12);
      e3 = rotl(a[39] ^ d9, 4);
      e4 = rotl(a[41] ^ d1, 9);
      v = e0 ^ e1 & e2;
      b[21] = v;
      c1 ^= v;
      v = e1 ^ (e2 | e3);
      b[23] = v;
      c3 ^= v;
      v = e2 ^ e3 & e4;
      b[25] = v;
      c5 ^= v;
      v = e3 ^ (e4 | ~e0);
      b[27] = v;
      c7 ^= v;
      v = e4 ^ (e0 | e1);
      b[29] = v;
      c9 ^= v;
      e0 = rotl(a[8] ^ d8, 13);
      e1 = rotl(a[11] ^ d1, 18);
      e2 = rotl(a[23] ^ d3, 5);
      e3 = rotl(a[34] ^ d4, 7);
      e4 = rotl(a[47] ^ d7, 28);
      v = e0 ^ (e1 | e2);
      b[31] = v;
      c1 ^= v;
      v = e1 ^ e2 & ~e3;
      b[33] = v;
      c3 ^= v;
      v = e2 ^ e3 & e4;
      b[35] = v;
      c5 ^= v;
      v = e3 ^ (e4 | e0);
      b[37] = v;
      c7 ^= v;
      v = e4 ^ e0 & e1;
      b[39] = v;
      c9 ^= v;
      e0 = rotl(a[5] ^ d5, 31);
      e1 = rotl(a[16] ^ d6, 27);
      e2 = rotl(a[28] ^ d8, 19);
      e3 = rotl(a[30] ^ d0, 20);
      e4 = rotl(a[43] ^ d3, 1);
      v = e0 ^ e1 & e2;
      b[41] = v;
      c1 ^= v;
      v = e1 ^ (e2 | ~e3);
      b[43] = v;
      c3 ^= v;
      v = e2 ^ (e3 | e4);
      b[45] = v;
      c5 ^= v;
      v = e3 ^ e4 & e0;
      b[47] = v;
      c7 ^= v;
      v = e4 ^ (e0 | e1);
      b[49] = v;
      c9 ^= v;
    }
  }
}
function unshuffle32(x) {
  let t = (x ^ x >>> 1) & 572662306;
  x ^= t ^ t << 1;
  t = (x ^ x >>> 2) & 202116108;
  x ^= t ^ t << 2;
  t = (x ^ x >>> 4) & 15728880;
  x ^= t ^ t << 4;
  t = (x ^ x >>> 8) & 65280;
  return x ^ t ^ t << 8;
}
function shuffle32(x) {
  let t = (x ^ x >>> 8) & 65280;
  x ^= t ^ t << 8;
  t = (x ^ x >>> 4) & 15728880;
  x ^= t ^ t << 4;
  t = (x ^ x >>> 2) & 202116108;
  x ^= t ^ t << 2;
  t = (x ^ x >>> 1) & 572662306;
  return x ^ t ^ t << 1;
}
function toBI(s, words) {
  for (let i = 0; i < words; i += 2) {
    const lo = unshuffle32(s[i]);
    const hi = unshuffle32(s[i + 1]);
    s[i] = lo & 65535 | hi << 16;
    s[i + 1] = lo >>> 16 | hi & 4294901760;
  }
}
function fromBI(s, words) {
  for (let i = 0; i < words; i += 2) {
    const ev = s[i];
    const od = s[i + 1];
    s[i] = shuffle32(ev & 65535 | od << 16);
    s[i + 1] = shuffle32(ev >>> 16 | od & 4294901760);
  }
}
function flipLC(s) {
  s[2] = ~s[2];
  s[3] = ~s[3];
  s[14] = ~s[14];
  s[15] = ~s[15];
  s[16] = ~s[16];
  s[17] = ~s[17];
  s[28] = ~s[28];
  s[29] = ~s[29];
  s[34] = ~s[34];
  s[35] = ~s[35];
  s[44] = ~s[44];
  s[45] = ~s[45];
}
function wipeScratch() {
  for (let i = 0; i < 50; i++)
    SHA3_SCRATCH[i] = 0;
}
function keccakP1600(s, rounds) {
  toBI(s, 50);
  flipLC(s);
  keccakP1600BI(s, rounds);
  flipLC(s);
  fromBI(s, 50);
  wipeScratch();
}
function absorbBlocksBI(s, data, offset, blocks, rateWords, rounds) {
  toBI(s, 50);
  flipLC(s);
  for (let b = 0; b < blocks; b++, offset += rateWords) {
    for (let i = 0; i < rateWords; i += 2) {
      const lo = unshuffle32(data[offset + i]);
      const hi = unshuffle32(data[offset + i + 1]);
      s[i] ^= lo & 65535 | hi << 16;
      s[i + 1] ^= lo >>> 16 | hi & 4294901760;
    }
    keccakP1600BI(s, rounds);
  }
  flipLC(s);
  fromBI(s, 50);
  wipeScratch();
}
var setBytes = Uint8Array.prototype.set;
function keccakOneShotCore(input, len, suffix, blockLen, outputLen, state, state32, stateI32) {
  for (let i = 0; i < len; i++)
    state[i] = input[i];
  state[len] ^= suffix;
  const inWords = (len >>> 3) + 1 << 1;
  const lastInTail = len >= blockLen - 8;
  if (lastInTail)
    state[blockLen - 1] ^= 128;
  swap32IfBE(state32);
  toBI(stateI32, inWords);
  if (!lastInTail)
    stateI32[(blockLen >>> 2) - 1] = -2147483648;
  flipLC(stateI32);
  keccakP1600BI(stateI32, 24);
  flipLC(stateI32);
  fromBI(stateI32, outputLen + 7 >>> 3 << 1);
  swap32IfBE(state32);
  wipeScratch();
  const out = new Uint8Array(outputLen);
  for (let i = 0; i < outputLen; i++)
    out[i] = state[i];
  return out;
}
var KeccakFixed = class _KeccakFixed {
  state;
  pos = 0;
  posOut = 0;
  finished = false;
  state32;
  stateI32;
  destroyed = false;
  blockLen;
  suffix;
  outputLen;
  canXOF = false;
  constructor(blockLen, suffix, outputLen) {
    this.blockLen = blockLen;
    this.suffix = suffix;
    this.outputLen = outputLen;
    const buffer = new ArrayBuffer(200);
    this.state = new Uint8Array(buffer);
    this.state32 = new Uint32Array(buffer);
    this.stateI32 = new Int32Array(buffer);
  }
  clone() {
    return this._cloneInto();
  }
  keccak() {
    const { state32 } = this;
    swap32IfBE(state32);
    keccakP1600(this.stateI32, 24);
    swap32IfBE(state32);
    this.posOut = 0;
    this.pos = 0;
  }
  update(data) {
    aexists(this);
    abytes(data);
    const { blockLen, state, stateI32 } = this;
    const len = data.length;
    const blockLen32 = blockLen >>> 2;
    const dataI32 = data.byteOffset % 4 === 0 && len >= blockLen ? _i32(data) : void 0;
    for (let pos = 0; pos < len; ) {
      if (dataI32 !== void 0 && this.pos === 0 && pos % 4 === 0 && len - pos >= blockLen) {
        const blocks = Math.floor((len - pos) / blockLen);
        if (isLE && blocks >= 2) {
          absorbBlocksBI(stateI32, dataI32, pos / 4, blocks, blockLen32, 24);
          pos += blocks * blockLen;
          this.posOut = 0;
          continue;
        }
        for (let i = 0, o = pos / 4; i < blockLen32; i++)
          stateI32[i] ^= dataI32[o + i];
        pos += blockLen;
        this.keccak();
        continue;
      }
      const take = Math.min(blockLen - this.pos, len - pos);
      for (let i = 0; i < take; i++)
        state[this.pos++] ^= data[pos++];
      if (this.pos === blockLen)
        this.keccak();
    }
    return this;
  }
  digestInto(out) {
    aexists(this);
    aoutput(out, this);
    this.finished = true;
    const { state, suffix, pos, blockLen, outputLen } = this;
    state[pos] ^= suffix;
    state[blockLen - 1] ^= 128;
    this.keccak();
    for (let i = 0; i < outputLen; i++)
      out[i] = state[i];
    this.destroy();
  }
  digest() {
    aexists(this);
    const out = new Uint8Array(this.outputLen);
    this.digestInto(out);
    return out;
  }
  destroy() {
    this.destroyed = true;
    this.state.fill(0);
  }
  _cloneInto(to) {
    const { blockLen, suffix, outputLen } = this;
    to ||= new _KeccakFixed(blockLen, suffix, outputLen);
    to.blockLen = blockLen;
    to.state32.set(this.state32);
    to.pos = this.pos;
    to.posOut = this.posOut;
    to.finished = this.finished;
    to.suffix = suffix;
    to.outputLen = outputLen;
    to.destroyed = this.destroyed;
    return to;
  }
};
var genKeccak = (suffix, blockLen, outputLen, info) => {
  const stateful = _createHasher(() => new KeccakFixed(blockLen, suffix, outputLen), info);
  const buf = new ArrayBuffer(200);
  const sharedState = new Uint8Array(buf);
  const sharedState32 = new Uint32Array(buf);
  const sharedStateI32 = new Int32Array(buf);
  let busy = false;
  const hashOneShot = (input, len) => {
    const shared = !busy;
    const b = shared ? buf : new ArrayBuffer(200);
    const state = shared ? sharedState : new Uint8Array(b);
    const state32 = shared ? sharedState32 : new Uint32Array(b);
    const stateI32 = shared ? sharedStateI32 : new Int32Array(b);
    if (shared)
      busy = true;
    try {
      return keccakOneShotCore(input, len, suffix, blockLen, outputLen, state, state32, stateI32);
    } finally {
      for (let i = 0; i < 50; i++)
        stateI32[i] = 0;
      if (shared)
        busy = false;
    }
  };
  return _wrapShortHash(stateful, blockLen - 1, hashOneShot);
};
var keccak_256 = /* @__PURE__ */ genKeccak(1, 136, 32);

// node_modules/@noble/secp256k1/index.js
var freeze = Object.freeze;
var P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
var N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
var Gx = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
var Gy = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;
var secp256k1_CURVE = freeze({
  p: P,
  n: N,
  h: 1n,
  a: 0n,
  b: 7n,
  Gx,
  Gy
});
var L = 32;
var isBytes2 = (a) => {
  return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && a.BYTES_PER_ELEMENT === 1;
};
var abytes2 = (value, length, title = "") => {
  if (isBytes2(value) && (length === void 0 || value.length === length))
    return value;
  const bytes = isBytes2(value);
  const ofLen = length !== void 0 ? ` of length ${length}` : "";
  const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
  const message = (title ? `"${title}" ` : "") + "expected Uint8Array" + ofLen + ", got " + got;
  if (!bytes)
    throw new TypeError(message);
  throw new RangeError(message);
};
var abool2 = (value, title) => {
  if (typeof value !== "boolean")
    throw new TypeError(`"${title}" expected boolean, got type=${typeof value}`);
  return value;
};
var cloneBytes = (value) => Uint8Array.from(value);
var snapshotBytes = (value, title, length) => cloneBytes(abytes2(value, length, title));
var padh = (n, pad) => n.toString(16).padStart(pad, "0");
var hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => padh(i, 2));
var bytesToHex = (bytes) => {
  const batch = [];
  let hex = "";
  for (const byte of abytes2(bytes)) {
    batch.push(hexes[byte]);
    if (batch.length === 4096) {
      hex += batch.join("");
      batch.length = 0;
    }
  }
  return hex + batch.join("");
};
var hexToBytes = (hex) => {
  const e = "hex invalid";
  if (typeof hex !== "string")
    throw new TypeError(e);
  if (hex.length % 2 || !/^[\da-f]*$/i.test(hex))
    throw new RangeError(e);
  const array = new Uint8Array(hex.length / 2);
  for (let ai = 0, hi = 0; ai < array.length; ai++, hi += 2) {
    const n1 = hex.charCodeAt(hi);
    const n24 = hex.charCodeAt(hi + 1);
    array[ai] = ((n1 & 15) + (n1 >> 6) * 9) * 16 + (n24 & 15) + (n24 >> 6) * 9;
  }
  return array;
};
var subtle = () => {
  const s = globalThis?.crypto?.subtle;
  if (s)
    return s;
  throw new Error("crypto.subtle must be defined, consider polyfill");
};
var concatBytes = (...arrays) => {
  let sum2 = 0;
  for (const a of arrays)
    sum2 += abytes2(a).length;
  const res = new Uint8Array(sum2);
  let pad = 0;
  for (const a of arrays) {
    res.set(a, pad);
    pad += a.length;
  }
  return res;
};
var big = BigInt;
var arange = (n, min, max, msg = "bad number: out of range") => {
  if (typeof n !== "bigint")
    throw new TypeError("bad number: expected bigint, got " + typeof n);
  if (min <= n && n < max)
    return n;
  throw new RangeError(msg);
};
var M = (a, b = P) => (a %= b) >= 0n ? a : b + a;
var invert = (number, modulo) => {
  if (number === 0n)
    throw new Error("invert: expected non-zero number");
  if (modulo <= 1n)
    throw new Error("invert: expected modulus > 1, got " + modulo);
  let a = M(number, modulo);
  let b = modulo;
  let x = 0n, u = 1n;
  while (a !== 0n) {
    const q2 = b / a;
    const r = b - a * q2;
    const m = x - u * q2;
    b = a, a = r, x = u, u = m;
  }
  const gcd = b;
  if (gcd !== 1n)
    throw new Error("invert: does not exist");
  return M(x, modulo);
};
var apoint = (p) => {
  if (p instanceof Point)
    return p;
  throw new TypeError("Point expected");
};
var E_BADPOINT = "bad point: not on curve";
var koblitz = (x) => M(M(x * x) * x + 7n);
var FpIsValid = (n) => arange(n, 0n, P);
var FpIsValidNot0 = (n) => arange(n, 1n, P);
var FnIsValidNot0 = (n) => arange(n, 1n, N);
var isEven = (y) => !(y & 1n);
var getPrefix = (y) => Uint8Array.of(isEven(y) ? 2 : 3);
var lift_x = (x) => {
  const c = koblitz(FpIsValidNot0(x));
  let r = 1n;
  for (let num = c, e = (P + 1n) / 4n; e > 0n; e >>= 1n) {
    if (e & 1n)
      r = r * num % P;
    num = num * num % P;
  }
  if (M(r * r) !== c)
    throw new Error("sqrt invalid");
  return new Point(x, isEven(r) ? r : M(-r), 1n);
};
var Point = class _Point {
  static BASE;
  static ZERO;
  X;
  Y;
  Z;
  constructor(X, Y, Z) {
    this.X = FpIsValid(X);
    this.Y = FpIsValidNot0(Y);
    this.Z = FpIsValid(Z);
    freeze(this);
  }
  /** Returns the shared curve metadata object by reference.
   * It is readonly only at type level, and mutating it won't retarget arithmetic,
   * which already uses module-load snapshots. */
  static CURVE() {
    return secp256k1_CURVE;
  }
  /** Create 3d xyz point from 2d xy. (0, 0) => (0, 1, 0), not (0, 0, 1) */
  static fromAffine(ap) {
    const { x, y } = ap;
    return x === 0n && y === 0n ? I : new _Point(x, y, 1n);
  }
  /** Convert Uint8Array or hex string to Point. */
  static fromBytes(bytes) {
    abytes2(bytes);
    const length = bytes.length;
    const head = bytes[0];
    const x = sliceBytesNumBE(bytes, 1, 33);
    try {
      if (length === 33 && (head === 2 || head === 3)) {
        const p = lift_x(x);
        return head === 3 ? p.negate() : p;
      }
      if (length === 65 && head === 4)
        return new _Point(x, sliceBytesNumBE(bytes, 33, 65), 1n).assertValidity();
    } catch (error) {
      throw new Error(E_BADPOINT);
    }
    throw new Error(E_BADPOINT);
  }
  static fromHex(hex) {
    return _Point.fromBytes(hexToBytes(hex));
  }
  get x() {
    return this.toAffine().x;
  }
  get y() {
    return this.toAffine().y;
  }
  /** Equality check: compare points P&Q. */
  equals(other) {
    const { X: X1, Y: Y1, Z: Z1 } = this;
    const { X: X2, Y: Y2, Z: Z2 } = apoint(other);
    return M(X1 * Z2) === M(X2 * Z1) && M(Y1 * Z2) === M(Y2 * Z1);
  }
  is0() {
    return this.Z === 0n;
  }
  /** Flip point over y coordinate. */
  negate() {
    return new _Point(this.X, M(-this.Y), this.Z);
  }
  /** Point doubling: P+P, complete formula. */
  double() {
    return this.add(this);
  }
  /**
   * Point addition: P+Q, complete, exception-free formula
   * (Renes-Costello-Batina, algo 1 of [2015/1060](https://eprint.iacr.org/2015/1060)).
   * Cost: `12M + 0S + 3*a + 3*b3 + 23add`.
   */
  // prettier-ignore
  add(other) {
    const { X: X1, Y: Y1, Z: Z1 } = this;
    const { X: X2, Y: Y2, Z: Z2 } = apoint(other);
    const a = 0n;
    const b = 7n;
    let X3 = 0n, Y3 = 0n, Z3 = 0n;
    const b3 = M(b * 3n);
    let t0 = M(X1 * X2), t1 = M(Y1 * Y2), t2 = M(Z1 * Z2), t3 = M(X1 + Y1);
    let t4 = M(X2 + Y2);
    t3 = M(t3 * t4);
    t4 = M(t0 + t1);
    t3 = M(t3 - t4);
    t4 = M(X1 + Z1);
    let t5 = M(X2 + Z2);
    t4 = M(t4 * t5);
    t5 = M(t0 + t2);
    t4 = M(t4 - t5);
    t5 = M(Y1 + Z1);
    X3 = M(Y2 + Z2);
    t5 = M(t5 * X3);
    X3 = M(t1 + t2);
    t5 = M(t5 - X3);
    Z3 = M(a * t4);
    X3 = M(b3 * t2);
    Z3 = M(X3 + Z3);
    X3 = M(t1 - Z3);
    Z3 = M(t1 + Z3);
    Y3 = M(X3 * Z3);
    t1 = M(t0 + t0);
    t1 = M(t1 + t0);
    t2 = M(a * t2);
    t4 = M(b3 * t4);
    t1 = M(t1 + t2);
    t2 = M(t0 - t2);
    t2 = M(a * t2);
    t4 = M(t4 + t2);
    t0 = M(t1 * t4);
    Y3 = M(Y3 + t0);
    t0 = M(t5 * t4);
    X3 = M(t3 * X3);
    X3 = M(X3 - t0);
    t0 = M(t3 * t1);
    Z3 = M(t5 * Z3);
    Z3 = M(Z3 + t0);
    return new _Point(X3, Y3, Z3);
  }
  subtract(other) {
    return this.add(apoint(other).negate());
  }
  /**
   * Point-by-scalar multiplication. Scalar must be in range 1 <= n < CURVE.n.
   * Uses {@link wNAF} for base point.
   * Uses fake point to mitigate leakage shape in JS, not as a hard constant-time guarantee.
   * @param n scalar by which point is multiplied
   * @param safe safe mode guards against timing attacks; unsafe mode is faster
   */
  multiply(n, safe = true) {
    abool2(safe, "safe");
    if (!safe && n === 0n)
      return I;
    FnIsValidNot0(n);
    if (n === 1n)
      return this;
    if (this.equals(G))
      return wNAF(n).p;
    let p = I;
    let f = I;
    let d = this;
    for (let i = 0; safe ? i < 256 : n > 0n; i++) {
      if (n & 1n)
        p = p.add(d);
      else if (safe)
        f = f.add(d);
      d = d.double();
      n >>= 1n;
    }
    return p;
  }
  multiplyUnsafe(scalar) {
    return this.multiply(scalar, false);
  }
  /** Convert point to 2d xy affine point. (X, Y, Z) ∋ (x=X/Z, y=Y/Z) */
  toAffine() {
    const { X: x, Y: y, Z: z } = this;
    if (z === 0n)
      return { x: 0n, y: 0n };
    if (z === 1n)
      return { x, y };
    const iz = invert(z, P);
    if (M(z * iz) !== 1n)
      throw new Error("inverse invalid");
    return { x: M(x * iz), y: M(y * iz) };
  }
  /** Checks if the point is valid and on-curve. */
  assertValidity() {
    if (this.is0())
      throw new RangeError("bad point: ZERO");
    const { x, y } = this.toAffine();
    FpIsValidNot0(x);
    FpIsValidNot0(y);
    if (M(y * y) !== koblitz(x))
      throw new RangeError(E_BADPOINT);
    return this;
  }
  /** Converts point to 33/65-byte Uint8Array. */
  toBytes(isCompressed = true) {
    abool2(isCompressed, "isCompressed");
    const { x, y } = this.assertValidity().toAffine();
    const x32b = numTo32b(x);
    if (isCompressed)
      return concatBytes(getPrefix(y), x32b);
    return concatBytes(Uint8Array.of(4), x32b, numTo32b(y));
  }
  toHex(isCompressed) {
    return bytesToHex(this.toBytes(isCompressed));
  }
};
var G = new Point(Gx, Gy, 1n);
var I = new Point(0n, 1n, 0n);
Point.BASE = G;
Point.ZERO = I;
var bytesToNumBE = (b) => big("0x" + (bytesToHex(b) || "0"));
var sliceBytesNumBE = (b, from, to) => bytesToNumBE(b.subarray(from, to));
var numTo32b = (num) => hexToBytes(padh(arange(num, 0n, 2n ** 256n), L * 2));
var _sha = "SHA-256";
var hashes = {
  hmacSha256Async: async (key, message) => {
    abytes2(key, void 0, "key");
    const s = subtle();
    const m = snapshotBytes(message, "message");
    try {
      const algo = { name: "HMAC", hash: _sha, length: key.length * 8 };
      const k = await s.importKey("raw", key, algo, false, ["sign"]);
      return new Uint8Array(await s.sign("HMAC", k, m));
    } finally {
      m.fill(0);
    }
  },
  hmacSha256: void 0,
  sha256Async: async (msg) => new Uint8Array(await subtle().digest(_sha, abytes2(msg, void 0, "message"))),
  sha256: void 0
};
var precompute = () => {
  const points = [];
  let p = G;
  let b = p;
  for (let w = 0; w < 33; w++) {
    b = p;
    points.push(b);
    for (let i = 1; i < 128; i++) {
      b = b.add(p);
      points.push(b);
    }
    p = b.double();
  }
  return points;
};
var Gpows = void 0;
var ctneg = (cnd, p) => {
  const n = p.negate();
  return cnd ? n : p;
};
var wNAF = (n) => {
  const comp = Gpows || (Gpows = precompute());
  let p = I;
  let f = G;
  for (let w = 0; w < 33; w++) {
    let wbits = Number(n & 255n);
    n >>= 8n;
    if (wbits > 128) {
      wbits -= 256;
      n += 1n;
    }
    const off = w * 128;
    const offP = off + Math.abs(wbits) - 1;
    const isOddW = w % 2 !== 0;
    const isNeg = wbits < 0;
    if (wbits === 0) {
      f = f.add(ctneg(isOddW, comp[off]));
    } else {
      p = p.add(ctneg(isNeg, comp[offP]));
    }
  }
  if (n !== 0n)
    throw new Error("invalid wnaf");
  return { p, f };
};

// node_modules/@noble/hashes/hmac.js
var _HMAC = class {
  oHash;
  iHash;
  blockLen;
  outputLen;
  canXOF = false;
  finished = false;
  destroyed = false;
  constructor(hash, key) {
    ahash(hash);
    abytes(key, void 0, "key");
    this.iHash = hash.create();
    if (typeof this.iHash.update !== "function")
      throw new Error("expected Hash instance");
    this.blockLen = this.iHash.blockLen;
    this.outputLen = this.iHash.outputLen;
    const blockLen = this.blockLen;
    const pad = new Uint8Array(blockLen);
    let hashedKey;
    let oHash;
    try {
      if (key.length > blockLen) {
        const keyHash = hash.create();
        try {
          hashedKey = new Uint8Array(_checkOutputLength(keyHash.outputLen));
          keyHash.update(key).digestInto(hashedKey);
        } finally {
          keyHash.destroy();
        }
      }
      pad.set(hashedKey ?? key);
      for (let i = 0; i < pad.length; i++)
        pad[i] ^= 54;
      this.iHash.update(pad);
      this.oHash = oHash = hash.create();
      for (let i = 0; i < pad.length; i++)
        pad[i] ^= 54 ^ 92;
      oHash.update(pad);
    } catch (error) {
      this.iHash.destroy();
      oHash?.destroy();
      throw error;
    } finally {
      clean(pad);
      if (hashedKey)
        clean(hashedKey);
    }
  }
  update(buf) {
    aexists(this);
    this.iHash.update(buf);
    return this;
  }
  digestInto(out) {
    aexists(this);
    aoutput(out, this);
    this.finished = true;
    const buf = out.subarray(0, this.outputLen);
    this.iHash.digestInto(buf);
    this.oHash.update(buf);
    this.oHash.digestInto(buf);
    this.destroy();
  }
  digest() {
    aexists(this);
    return _digestOutput(this);
  }
  _cloneInto(to) {
    const existing = to;
    to ||= Object.create(Object.getPrototypeOf(this), {});
    const { oHash, iHash, finished, destroyed, blockLen, outputLen, canXOF } = this;
    to = to;
    to.finished = finished;
    to.destroyed = destroyed;
    to.blockLen = blockLen;
    to.outputLen = outputLen;
    to.canXOF = canXOF;
    to.oHash = oHash._cloneInto(existing?.oHash);
    to.iHash = iHash._cloneInto(existing?.iHash);
    return to;
  }
  clone() {
    return this._cloneInto();
  }
  destroy() {
    this.destroyed = true;
    this.oHash.destroy();
    this.iHash.destroy();
  }
};
var hmac = /* @__PURE__ */ (() => {
  const hmac_ = ((hash, key, message) => _hashOnce(new _HMAC(hash, key), message));
  hmac_.create = (hash, key) => new _HMAC(hash, key);
  return hmac_;
})();

// node_modules/@noble/hashes/_u64.js
var fromNumH = (n) => n / 2 ** 32 | 0;
var fromNumL = (n) => n >>> 0;
function setU64FromNum(view, byteOffset, n, isLE2) {
  const h = fromNumH(n);
  const l = fromNumL(n);
  view.setUint32(byteOffset, isLE2 ? l : h, isLE2);
  view.setUint32(byteOffset + 4, isLE2 ? h : l, isLE2);
}

// node_modules/@noble/hashes/_md.js
var HashMD = class {
  blockLen;
  outputLen;
  canXOF = false;
  padOffset;
  isLE;
  // For partial updates less than block size
  buffer;
  view;
  finished = false;
  length = 0;
  pos = 0;
  destroyed = false;
  constructor(blockLen, outputLen, padOffset, isLE2) {
    anumber(blockLen, "blockLen");
    anumber(outputLen, "outputLen");
    anumber(padOffset, "padOffset");
    abool(isLE2, "isLE");
    this.blockLen = blockLen;
    this.outputLen = outputLen;
    this.padOffset = padOffset;
    this.isLE = isLE2;
    this.buffer = new Uint8Array(blockLen);
    this.view = createView(this.buffer);
  }
  update(data) {
    aexists(this);
    abytes(data);
    const { view, buffer, blockLen } = this;
    const len = data.length;
    let processed = false;
    for (let pos = 0; pos < len; ) {
      const take = Math.min(blockLen - this.pos, len - pos);
      if (take === blockLen) {
        if (len - pos < 2 * blockLen && data.byteLength - pos >= blockLen) {
          buffer.set(len === blockLen ? data : data.subarray(pos, pos + blockLen));
          this.process(view, 0);
          buffer.fill(0);
          pos += blockLen;
          processed = true;
          continue;
        }
        const dataView = createView(data);
        for (; blockLen <= len - pos; pos += blockLen)
          this.process(dataView, pos);
        processed = true;
        continue;
      }
      buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
      this.pos += take;
      pos += take;
      if (this.pos === blockLen) {
        this.process(view, 0);
        this.pos = 0;
        processed = true;
      }
    }
    this.length += data.length;
    if (processed)
      this.roundClean();
    return this;
  }
  digestInto(out) {
    aexists(this);
    aoutput(out, this);
    this.finished = true;
    const { buffer, view, blockLen, isLE: isLE2 } = this;
    let { pos } = this;
    buffer[pos++] = 128;
    buffer.fill(0, pos);
    if (this.padOffset > blockLen - pos) {
      this.process(view, 0);
      buffer.fill(0);
    }
    setU64FromNum(view, blockLen - 8, this.length * 8, isLE2);
    this.process(view, 0);
    this.roundClean();
    const len = this.outputLen;
    const outLen = len / 4;
    const state = this.get();
    if (len % 4 || outLen > state.length)
      throw new Error("invalid outputLen");
    for (let i = 0, p = 0; i < outLen; i++, p += 4) {
      const w = state[i];
      if (isLE2) {
        out[p] = w;
        out[p + 1] = w >>> 8;
        out[p + 2] = w >>> 16;
        out[p + 3] = w >>> 24;
      } else {
        out[p] = w >>> 24;
        out[p + 1] = w >>> 16;
        out[p + 2] = w >>> 8;
        out[p + 3] = w;
      }
    }
  }
  digest() {
    const { buffer, outputLen } = this;
    this.digestInto(buffer);
    const res = buffer.slice(0, outputLen);
    this.destroy();
    return res;
  }
  _cloneIntoMeta(to) {
    const { buffer, length, finished, destroyed, pos } = this;
    to.destroyed = destroyed;
    to.finished = finished;
    to.length = length;
    to.pos = pos;
    if (pos)
      to.buffer.set(buffer);
    return to;
  }
  clone() {
    return this._cloneInto();
  }
};
function _primeRoots(out, fn, check) {
  let h = 0;
  for (let p = 2, i = 0; i < out.length; p++) {
    let d = 2;
    while (p % d)
      d++;
    if (d === p) {
      const w = fn(p) % 1 * 2 ** 32 | 0;
      out[i++] = w;
      h = (h << 5) - h + w | 0;
    }
  }
  if (h !== check)
    throw new Error("invalid SHA2 constants");
  return out;
}
var SHA256_IV = /* @__PURE__ */ _primeRoots(
  /* @__PURE__ */ new Uint32Array(8),
  Math.sqrt,
  -1516613119
);

// node_modules/@noble/hashes/sha2.js
var SHA256_K = /* @__PURE__ */ _primeRoots(
  /* @__PURE__ */ new Int32Array(64),
  Math.cbrt,
  -366505483
);
var SHA256_W = /* @__PURE__ */ new Int32Array(/* @__PURE__ */ new ArrayBuffer(64));
var sha256OneShotBusy = false;
function setBig32(out, pos, word2) {
  out[pos] = word2 >>> 24;
  out[pos + 1] = word2 >>> 16;
  out[pos + 2] = word2 >>> 8;
  out[pos + 3] = word2;
}
var SHA256_S = /* @__PURE__ */ new Int32Array(8);
function sha256Compress(S2, W) {
  let A = S2[0], B = S2[1], C = S2[2], D = S2[3], E = S2[4], F7 = S2[5], G2 = S2[6], H = S2[7];
  let T1 = 0, T2 = 0;
  for (let i = 0; i < 64; i += 2) {
    const j = i & 15;
    let w0 = W[j];
    if (i >= 16) {
      const W15 = W[j + 1 & 15], W2 = W[j + 14 & 15];
      w0 = (w0 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j + 9 & 15] + ((W2 >>> 17 | W2 << 15) ^ (W2 >>> 19 | W2 << 13) ^ W2 >>> 10) | 0) | 0;
      W[j] = w0;
    }
    T1 = ((H + SHA256_K[i] | 0) + w0 | 0) + (G2 ^ E & (F7 ^ G2)) | 0;
    T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
    T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
    H = G2;
    G2 = F7;
    F7 = E;
    E = D + T1 | 0;
    D = C;
    C = B;
    B = A;
    A = T1 + T2 | 0;
    const j1 = i + 1 & 15;
    let w1 = W[j1];
    if (i >= 16) {
      const W15 = W[j1 + 1 & 15], W2 = W[j1 + 14 & 15];
      w1 = (w1 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j1 + 9 & 15] + ((W2 >>> 17 | W2 << 15) ^ (W2 >>> 19 | W2 << 13) ^ W2 >>> 10) | 0) | 0;
      W[j1] = w1;
    }
    T1 = ((H + SHA256_K[i + 1] | 0) + w1 | 0) + (G2 ^ E & (F7 ^ G2)) | 0;
    T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
    T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
    H = G2;
    G2 = F7;
    F7 = E;
    E = D + T1 | 0;
    D = C;
    C = B;
    B = A;
    A = T1 + T2 | 0;
  }
  S2[0] = A + S2[0] | 0;
  S2[1] = B + S2[1] | 0;
  S2[2] = C + S2[2] | 0;
  S2[3] = D + S2[3] | 0;
  S2[4] = E + S2[4] | 0;
  S2[5] = F7 + S2[5] | 0;
  S2[6] = G2 + S2[6] | 0;
  S2[7] = H + S2[7] | 0;
}
function sha256OneShotCore(input, len, IV, outputLen, W, S2) {
  S2.set(IV);
  for (let start = 0; ; start += 64) {
    const blockLen = Math.min(64, Math.max(0, len - start));
    let pos = 0;
    for (; pos + 4 <= blockLen; pos += 4) {
      const offset = start + pos;
      W[pos >>> 2] = input[offset] << 24 | input[offset + 1] << 16 | input[offset + 2] << 8 | input[offset + 3];
    }
    for (let i = pos >>> 2; i < 16; i++)
      W[i] = 0;
    let word2 = 0;
    let shift = 24;
    for (; pos < blockLen; pos++, shift -= 8)
      word2 |= input[start + pos] << shift;
    if (len >= start && blockLen < 64)
      W[pos >>> 2] = word2 | 128 << shift;
    const last = len - start < 56;
    if (last)
      W[15] = len * 8;
    sha256Compress(S2, W);
    if (last)
      break;
  }
  const out = new Uint8Array(outputLen);
  for (let pos = 0; pos < outputLen; pos += 4)
    setBig32(out, pos, S2[pos >>> 2]);
  return out;
}
function sha256HashOneShot(input, len, IV, outputLen) {
  const shared = !sha256OneShotBusy;
  const W = shared ? SHA256_W : new Int32Array(16);
  const S2 = shared ? SHA256_S : new Int32Array(8);
  if (shared)
    sha256OneShotBusy = true;
  try {
    return sha256OneShotCore(input, len, IV, outputLen, W, S2);
  } finally {
    for (let i = 0; i < 16; i++)
      W[i] = 0;
    for (let i = 0; i < 8; i++)
      S2[i] = 0;
    if (shared)
      sha256OneShotBusy = false;
  }
}
function sha256Wrap(stateful, IV) {
  const outputLen = stateful.outputLen;
  return _wrapShortHash(stateful, 119, (input, len) => sha256HashOneShot(input, len, IV, outputLen));
}
var SHA2_32B = class extends HashMD {
  // Chaining value in one Int32Array(8), updated in place by the shared sha256Compress().
  S;
  constructor(outputLen, IV) {
    super(64, outputLen, 8, false);
    const S2 = new Int32Array(8);
    S2.set(IV);
    this.S = S2;
  }
  get() {
    return this.S;
  }
  _cloneInto(to) {
    (to ||= new this.constructor()).S.set(this.S);
    return this._cloneIntoMeta(to);
  }
  process(view, offset) {
    for (let i = 0; i < 16; i++, offset += 4)
      SHA256_W[i] = view.getInt32(offset, false);
    sha256Compress(this.S, SHA256_W);
  }
  roundClean() {
    for (let i = 0; i < 16; i++)
      SHA256_W[i] = 0;
  }
  destroy() {
    this.destroyed = true;
    this.buffer.fill(0);
    for (let i = 0; i < 8; i++)
      this.S[i] = 0;
  }
};
var _SHA256 = class extends SHA2_32B {
  constructor() {
    super(32, SHA256_IV);
  }
};
var sha256 = /* @__PURE__ */ sha256Wrap(
  /* @__PURE__ */ _createHasher(() => new _SHA256(), /* @__PURE__ */ oidNist(1)),
  SHA256_IV
);

// src/msgpack.js
var enc = new TextEncoder();

// src/sign.js
hashes.sha256 = sha256;
hashes.hmacSha256 = (key, msg) => hmac(sha256, key, msg);
var utf8 = (s) => new TextEncoder().encode(s);
function cat(...parts) {
  let n = 0;
  for (const p of parts) n += p.length;
  const u = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    u.set(p, o);
    o += p.length;
  }
  return u;
}
var DOMAIN_TYPEHASH = keccak_256(utf8("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"));
var AGENT_TYPEHASH = keccak_256(utf8("Agent(string source,bytes32 connectionId)"));
function u256(n) {
  const u = new Uint8Array(32);
  let x = BigInt(n);
  for (let i = 31; i >= 0; i--) {
    u[i] = Number(x & 0xffn);
    x >>= 8n;
  }
  return u;
}
var DOMAIN_SEPARATOR = keccak_256(cat(DOMAIN_TYPEHASH, keccak_256(utf8("Exchange")), keccak_256(utf8("1")), u256(1337), new Uint8Array(32)));

// src/api.js
function parsePositions(ch) {
  return (ch && ch.assetPositions || []).map((ap) => ap.position).filter((p) => Number(p.szi) !== 0).map((p) => ({
    coin: p.coin,
    szi: Number(p.szi),
    entry: Number(p.entryPx),
    upnl: Number(p.unrealizedPnl),
    liq: p.liquidationPx ? Number(p.liquidationPx) : null,
    lev: p.leverage ? p.leverage.value : null,
    isCross: p.leverage ? p.leverage.type === "cross" : null,
    pv: Number(p.positionValue)
  }));
}

// src/scan.js
var D20_NEW_FROM = Date.UTC(2026, 11, 18, 0, 0);
var closed = (a, now) => (a || []).filter((x) => x.T < now).map((x) => ({ t: x.t, T: x.T, o: +x.o, h: +x.h, l: +x.l, c: +x.c }));
function atr(cd, n, end = cd.length) {
  if (end < n + 1) return null;
  let s = 0;
  for (let i = end - n; i < end; i++) s += Math.max(cd[i].h - cd[i].l, Math.abs(cd[i].h - cd[i - 1].c), Math.abs(cd[i].l - cd[i - 1].c));
  return s / n;
}

// src/mentors.js
var SWING = { minShare: 0.02, freshH: 8, atr4: 2.5, alert: true, lookD: 3 };
var MENTORS = [
  { name: "JadeCap", tag: "JC", addr: "0xab18e2c525025d7d447f9a5ac236ed0d85735ddc" },
  { name: "worldof100x", tag: "100X", addr: "0xeced0f0c7ba03f7e583b56104a42a54f2b8e6210" },
  { name: "Short Seller", tag: "SS", addr: "0x888e000c78b8f1aada5b3c99f880794907b76d77", rule: SWING },
  { name: "HYPE Sniper", tag: "HS", addr: "0x1e5cf44f64a66dae56104ed91bf15f6147200ac1", rule: SWING }
];
var WHO = Object.fromEntries(MENTORS.map((m) => [m.tag, m.name]));
function setMentors(list) {
  const ok = (list || []).filter((m) => m && /^0x[0-9a-fA-F]{40}$/.test(m.addr) && /^[A-Z0-9]{2,6}$/.test(m.tag) && typeof m.name === "string" && m.name.length <= 32).map((m) => ({ name: m.name, tag: m.tag, addr: m.addr, ...m.swing || m.auto ? { rule: SWING } : {} }));
  if (!ok.length || new Set(ok.map((m) => m.tag)).size !== ok.length) return false;
  MENTORS.splice(0, MENTORS.length, ...ok);
  for (const k of Object.keys(WHO)) delete WHO[k];
  for (const m of ok) WHO[m.tag] = m.name;
  return true;
}
function openTimes(fills) {
  const out = {};
  for (const f of fills || []) if (/^Open/.test(f.dir || "") && Number(f.startPosition) === 0) out[f.coin] = Math.max(out[f.coin] || 0, f.time);
  return out;
}
function usualShare(fills, acct) {
  if (!(acct > 0)) return null;
  const peaks = [], open = {};
  for (const f of [...fills || []].sort((a, b) => a.time - b.time)) {
    const start = Number(f.startPosition), sz = Number(f.sz) * (f.side === "B" ? 1 : -1), end = start + sz, px = Number(f.px);
    if (start === 0) open[f.coin] = 0;
    if (f.coin in open) open[f.coin] = Math.max(open[f.coin], Math.abs(end) * px);
    if (f.coin in open && (end === 0 || Math.sign(end) !== Math.sign(start || end))) {
      peaks.push(open[f.coin]);
      delete open[f.coin];
      if (end !== 0) open[f.coin] = Math.abs(end) * px;
    }
  }
  const big2 = peaks.filter((v) => v >= 0.02 * acct).sort((a, b) => a - b);
  return big2.length >= 5 ? big2[Math.floor(big2.length / 2)] / acct : null;
}

// src/vestmentor.js
var VM = { risk: 50, atr4: 2.5, share: 0.02, freshMin: 240, chase: 0.5, late: 1.5, big: 3, room: 600, stale: 15, keep: 200, tested: { n: 27, won: 22 } };
var STOCKS = "AAPL AMD AMZN ANT ASTS AVGO BABA COIN COST CRWV EWY GOOGL HIMS HOOD INTC IREN IWM LLY META MSFT MSTR MU NBIS NFLX NOW NVDA ORCL PLTR QQQ SMH SNDK SPCX SPY TSLA TSM".split(" ");
function vestMarket(coin) {
  const c = String(coin || "").replace(/^xyz:/, "");
  if (c === "XYZ100" || c === "QQQ") return null;
  if (c === "SP500") return { sym: "SPX-USD-PERP", page: "SP500-PERP", name: "S&P 500" };
  return STOCKS.includes(c) ? { sym: `${c}-USD-PERP`, page: `${c}-PERP`, name: c } : null;
}
function weekOpen(now) {
  const t = nyMin(now), m = (t % 1440 + 1440) % 1440, d = new Date(t * 6e4).getUTCDay();
  return d === 6 ? false : d === 5 ? m < 1200 : d === 0 ? m >= 1200 : true;
}
var two = (v) => Math.round(v * 100) / 100;
var usd = (v) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
var wOf = (k) => k.w ? { big: k.w[0], small: k.w[1], from: MG.half.from } : { big: 150, small: 50, from: 1e4 };
var r2 = (v) => `${v >= 0 ? "+" : "-"}${Math.abs(v).toFixed(2)}R`;
var mentorGate = (log) => {
  const T2 = tally(log), avg = T2.n ? T2.sum / T2.n : 0, stage = T2.n < MG.n ? "half" : avg >= MG.up ? "full" : avg < 0 ? "paper" : "half";
  return { n: T2.n, avg, stage, w: MG[stage === "full" ? "full" : "half"] };
};
var gateLine = (g) => {
  const sz = (w) => `$${w.small}, or $${w.big} at $${w.from.toLocaleString("en-US")} or more`, score = g.n ? `${g.n} closed on paper, ${r2(g.avg)} on average` : "none closed yet";
  if (g.stage === "full") return `Mentor size: full (${sz(MG.full)}). ${score}. Back to half under ${r2(MG.up)}, paper only under zero.`;
  if (g.stage === "paper") return `Mentor alerts: paper only, no texts. ${score}. They come back by themselves at zero or better.`;
  return `Mentor size: half (${sz(MG.half)}). ${score}. Full size needs ${MG.n} closed at ${r2(MG.up)} or better${g.n < MG.n ? `, ${MG.n - g.n} to go` : ""}; under zero they go paper only.`;
};
var gateText = (g, was) => g.stage === "paper" ? `MENTOR ALERTS: paused, paper only
The paper score is under zero: ${g.n} closed, ${r2(g.avg)} on average.
I keep scoring them and turn the texts back on by myself if the score recovers. If you hold a mentor trade, I still text you when to close it.` : g.stage === "full" ? `MENTOR ALERTS: full size from now
They passed the test: ${g.n} closed, ${r2(g.avg)} on average.
Size goes from $${MG.half.small} to $${MG.full.small} a trade ($${MG.full.big} at $${MG.full.from.toLocaleString("en-US")} or more).` : `MENTOR ALERTS: ${was === "paper" ? "back on, at half size" : "back to half size"}
Paper score: ${g.n} closed, ${r2(g.avg)} on average.
Size is $${MG.half.small} a trade ($${MG.half.big} at $${MG.half.from.toLocaleString("en-US")} or more).`;
function mentorTicket({ side: side3, px, distPct, w = MG.half }) {
  if (!(px > 0) || !(distPct > 0) || distPct > 0.4) return null;
  const d = side3 === "LONG" ? 1 : -1, stop = two(px * (1 - d * distPct)), R = Math.abs(px - stop);
  if (!(R > 0)) return null;
  const cut = (raw) => raw >= 100 ? Math.floor(raw) : raw >= 1 ? Math.floor(raw * 100) / 100 : Math.floor(raw * 1e4) / 1e4, u = cut(w.small / R);
  return u > 0 ? { d, e: two(px), stop, R, units: u, big: cut(w.big / R), risk: u * R, limit: two(px + d * VM.chase * R), w: [w.big, w.small] } : null;
}
var calgary = (ms, withDay = false) => {
  const x = new Date(ms - 6 * 36e5), h = x.getUTCHours(), s = `${h % 12 || 12}:${String(x.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
  return withDay ? `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][x.getUTCDay()]} ${s}` : s;
};
var word = (d) => d > 0 ? "LONG" : "SHORT";
var r1 = (v) => `${v >= 0 ? "+" : "-"}${Math.abs(v).toFixed(1)}R`;
var resultR = (tr, px) => (px - tr.e) * tr.d / tr.R;
var tally = (log) => {
  const r = (log || []).map((x) => x.r);
  return { n: r.length, won: r.filter((x) => x > 0).length, sum: r.reduce((a, b) => a + b, 0) };
};
var tallyLine = (log) => {
  const T2 = tally(log);
  return T2.n ? `Mentor alerts so far, on paper: ${T2.n} closed, ${T2.won} won, ${r1(T2.sum)}.` : "No mentor alert has closed yet.";
};
function mentorEnter(k, { who, mk, ago, until, open = 0 }) {
  const n = open + 1, W = wOf(k), all = `$${n * W.big} on the big size or $${n * W.small} on the small one`;
  return [
    `MENTOR TRADE: ${word(k.d)} ${mk.name}`,
    `${who} opened it ${ago < 90 ? `${Math.max(1, Math.round(ago))} min` : `${Math.round(ago / 60)} hours`} ago.`,
    "",
    `1. Market ${k.d > 0 ? "Buy/Long" : "Sell/Short"}`,
    sized(W).lines(k.big, k.units),
    `2. Stop at ${usd(k.stop)}`,
    "3. No target. I text you when he gets out. It can take days.",
    "",
    `Price now ${usd(k.e)}. Skip it if it's ${k.d > 0 ? "above" : "below"} ${usd(k.limit)}, or after ${calgary(until, true)}.`,
    sized(W).risk,
    ...n > 1 ? ["", `This would be mentor trade ${n} open at once: about ${all} at risk together.${n >= VM.big ? ` Careful: they can lose together, and the account fails $${VM.room} down.` : ""}`] : []
  ].join("\n");
}
var mentorButtons = (k, mk, { now = Date.now(), until = now + VM.freshMin * 6e4, test = false } = {}) => [sized(wOf(k)).buttons(k.big, k.units), [[`Copy stop ${k.stop}`, { copy: String(k.stop) }]], [[k.big, wOf(k).big], [k.units, wOf(k).small]].map(([u, r]) => [`Fill ticket, $${r}`, { url: openLink({ d: k.d, u, stop: k.stop, e: k.e, r }, mk.page, now, { kind: "M", fresh: (until - now) / 6e4, test }) }])];
var mentorExit = (tr, r, log) => `CLOSE ${tr.name} NOW, if you took it
${tr.who} is out. Close your ${word(tr.d).toLowerCase()} at market and cancel the stop.
On paper ${r1(r)}, ${sized(wOf(tr)).cash(r)}.
${tallyLine(log)}`;
var mentorStopped = (tr, r, log) => `STOPPED OUT: ${tr.name}
The stop on ${tr.who}'s ${word(tr.d).toLowerCase()} was hit, ${r1(r)}. Nothing to do unless your trade is still open. If it is, close it.
${tallyLine(log)}`;
var mentorWeekend = (list) => `WEEKEND: ${list.length} mentor trade${list.length > 1 ? "s" : ""} open (${list.map((x) => x.name).join(", ")})
Vest locks stocks from 7 pm tonight to 7 pm Sunday, Calgary time. You can't close then, and price can jump past your stop. The test held through weekends.`;
var mentorTest = (k, mk) => `TEST, there is NO trade now
${mentorEnter(k, { who: "A mentor", mk, ago: 6, until: Date.now() + VM.freshMin * 6e4 })}`;

// bot/mentorpass.js
var DAY7 = 864e5;
var sideOf = (p) => p.szi > 0 ? "LONG" : "SHORT";
var short = (e) => String(e.message || e).replace(/0x[0-9a-fA-F]{6,}/g, "[wallet]").slice(0, 80);
async function passMentors({ now, state, hl, vest, send, note = () => {
} }) {
  state.old ||= {};
  state.seen ||= {};
  state.open ||= [];
  state.log ||= [];
  state.gone ||= {};
  state.stage ||= "half";
  if (!weekOpen(now)) return "Vest is closed for the weekend";
  const g0 = mentorGate(state.log);
  if (g0.stage !== state.stage) {
    await send(gateText(g0, state.stage));
    note(`size gate: ${state.stage} to ${g0.stage} (${g0.n} closed, ${r2(g0.avg)})`);
    state.stage = g0.stage;
  }
  const who = MENTORS.filter((m) => m.rule), held = {}, out = [];
  await Promise.all(who.map(async (m) => {
    try {
      const c = await hl({ type: "clearinghouseState", user: m.addr, dex: "xyz" });
      if (!c || !c.marginSummary) throw new Error("no answer");
      held[m.tag] = parsePositions(c);
      m._x = Number(c.marginSummary.accountValue);
    } catch (e) {
      note(`${m.name} not read: ${short(e)}`);
    }
  }));
  const candles = {}, bars = async (sym) => candles[sym] ||= (await vest.minutes(sym)).sort((a, b) => a[0] - b[0]), live2 = (b) => b.length && now - b[b.length - 1][0] <= VM.stale * 6e4;
  const finish = async (tr, px, why, text, silent) => {
    const r = Math.round(resultR(tr, px) * 100) / 100, log = [...state.log, { who: tr.who, name: tr.name, d: tr.d, t0: tr.t, t1: now, r, why }];
    if (!tr.q) await send(text(tr, r, log), silent);
    state.log = log.slice(-VM.keep);
    state.open = state.open.filter((x) => x !== tr);
    delete state.gone[tr.id];
    state.old[tr.id] = 1;
    note(`${tr.name} ${tr.who} ${why} ${r}R`);
    out.push(why);
  };
  for (const tr of [...state.open]) {
    let b;
    try {
      b = await bars(tr.sym);
    } catch (e) {
      note(`${tr.name} price: ${short(e)}`);
      continue;
    }
    if (!live2(b)) continue;
    const fresh = b.filter((x) => x[0] > tr.seen), hit = fresh.find((x) => tr.d > 0 ? x[3] <= tr.stop : x[2] >= tr.stop), px = b[b.length - 1][4];
    if (hit) {
      const gap = tr.d > 0 ? Math.min(tr.stop, hit[1]) : Math.max(tr.stop, hit[1]);
      await finish(tr, gap, "stopped", mentorStopped, false);
      continue;
    }
    const done = b.filter((x) => x[0] + 6e4 <= now);
    if (done.length) tr.seen = Math.max(tr.seen, done[done.length - 1][0]);
    const P2 = held[tr.tag];
    if (!P2) continue;
    if (P2.some((p) => `${tr.tag}:${p.coin}:${sideOf(p)}` === tr.id)) {
      delete state.gone[tr.id];
      continue;
    }
    state.gone[tr.id] = (state.gone[tr.id] || 0) + 1;
    if (state.gone[tr.id] >= 2) await finish(tr, px, "he is out", mentorExit, false);
  }
  for (const m of who) {
    const P2 = held[m.tag];
    if (!P2) continue;
    const ids = new Set(P2.map((p) => `${m.tag}:${p.coin}:${sideOf(p)}`));
    if (!state.seen[m.tag]) {
      state.seen[m.tag] = 1;
      for (const id of ids) state.old[id] = 1;
      note(`${m.name}: watching from now, ${ids.size} open already`);
      continue;
    }
    for (const id of Object.keys(state.old)) if (id.startsWith(m.tag + ":") && !ids.has(id)) delete state.old[id];
    const fresh = P2.filter((p) => {
      const id = `${m.tag}:${p.coin}:${sideOf(p)}`;
      return vestMarket(p.coin) && !state.old[id] && !state.open.some((x) => x.id === id);
    });
    if (!fresh.length) continue;
    let acct, fills;
    try {
      const [ch, sp, f] = await Promise.all([hl({ type: "clearinghouseState", user: m.addr }), hl({ type: "spotClearinghouseState", user: m.addr }), hl({ type: "userFillsByTime", user: m.addr, startTime: now - 60 * DAY7, aggregateByTime: true })]);
      if (!ch || !ch.marginSummary || !sp || !Array.isArray(f)) throw new Error("no answer");
      fills = f;
      acct = m._x + Number(ch.marginSummary.accountValue) + (sp.balances || []).filter((b) => b.coin === "USDC").reduce((s, b) => s + Number(b.total), 0);
    } catch (e) {
      note(`${m.name} account not read: ${short(e)}`);
      continue;
    }
    let recent = fills;
    if (fills.length >= 2e3) {
      try {
        recent = await hl({ type: "userFillsByTime", user: m.addr, startTime: now - 2 * DAY7, aggregateByTime: true });
      } catch {
        continue;
      }
    }
    const opened = openTimes(recent), usual = usualShare(fills, acct);
    for (const p of fresh) {
      const side3 = sideOf(p), id = `${m.tag}:${p.coin}:${side3}`, mk = vestMarket(p.coin), t0 = opened[p.coin], skip = (why) => {
        state.old[id] = 1;
        note(`skip ${mk.name} ${side3} (${m.name}): ${why}`);
      };
      if (!t0 || now - t0 > VM.freshMin * 6e4) {
        skip("not fresh");
        continue;
      }
      if (Math.abs(p.pv) < VM.share * acct) continue;
      if (usual && Math.abs(p.pv) / acct >= 2 * usual) {
        skip("twice his usual size");
        continue;
      }
      if (state.open.some((x) => x.sym === mk.sym)) {
        skip("already an open mentor trade in this market");
        continue;
      }
      if (state.open.length >= MG.cap) {
        skip(`already ${MG.cap} mentor trades open`);
        continue;
      }
      const gate = mentorGate(state.log);
      let k;
      try {
        const b = await bars(mk.sym);
        if (!live2(b)) continue;
        const px = b[b.length - 1][4];
        const c4 = closed(await hl({ type: "candleSnapshot", req: { coin: p.coin, interval: "4h", startTime: now - 8 * DAY7, endTime: now } }), now), a = atr(c4, 14), ref = c4.length ? c4[c4.length - 1].c : 0;
        if (!(a > 0) || !(ref > 0)) {
          skip("too little price history");
          continue;
        }
        const mid = Math.abs(p.pv / p.szi), dist = VM.atr4 * a, moved = side3 === "LONG" ? mid - p.entry : p.entry - mid;
        if (moved / dist > VM.late) {
          skip("price already ran too far");
          continue;
        }
        k = mentorTicket({ side: side3, px, distPct: dist / mid, w: gate.w });
        if (!k) {
          skip("no usable ticket");
          continue;
        }
      } catch (e) {
        note(`${mk.name} price: ${short(e)}`);
        continue;
      }
      const quiet = gate.stage === "paper";
      if (!quiet) await send(mentorEnter(k, { who: m.name, mk, ago: (now - t0) / 6e4, until: t0 + VM.freshMin * 6e4, open: state.open.filter((x) => !x.q).length }), false, mentorButtons(k, mk, { now, until: t0 + VM.freshMin * 6e4 }));
      state.open.push({ id, tag: m.tag, who: m.name, sym: mk.sym, name: mk.name, ...k, t: now, seen: Math.floor(now / 6e4) * 6e4, ...quiet ? { q: 1 } : {} });
      note(`${quiet ? "paper only" : "alert"} ${mk.name} ${side3} (${m.name}) at ${k.e}, stop ${k.stop}`);
      out.push(quiet ? "paper" : "alert");
    }
  }
  const t = nyMin(now), day2 = Math.floor(t / 1440), min = t - day2 * 1440;
  const mine = state.open.filter((x) => !x.q);
  if (mine.length && new Date(t * 6e4).getUTCDay() === 5 && min >= 945 && state.wk !== day2) {
    await send(mentorWeekend(mine));
    state.wk = day2;
    out.push("weekend note");
  }
  return out.length ? out.join(", ") : `watching ${Object.keys(held).length} of ${who.length} mentors, ${state.open.length} open`;
}
var useList = (json) => {
  try {
    return setMentors(JSON.parse(json).mentors);
  } catch {
    return false;
  }
};

// bot/breakpass.js
async function passBreak({ now, b, feed, send, note = () => {
}, live: live2 = true, fadeLive = false, ret = null }) {
  const t = nyMin(now), day2 = Math.floor(t / 1440), D0 = day2 * 1440, m = t - D0, dow = new Date(t * 6e4).getUTCDay(), date = new Date(t * 6e4).toISOString().slice(0, 10), diff = t - (Math.floor(now / 6e4) - 360);
  b.log ||= [];
  if (dow === 0 || dow === 6) return "weekend";
  if (b.day !== day2) Object.assign(b, { day: day2, wide: null, avg: null, v: null, tr: null, done: null, planned: 0, bad: 0, told: 0, shut: 0, due: [] });
  const quiet = async (text) => {
    if (!live2) return false;
    try {
      await send(text, true);
      return true;
    } catch (e) {
      note(`breakout text: ${String(e.message).slice(0, 80)}`);
      return false;
    }
  };
  if (SHUT[date] || EARLY[date]) {
    if (!b.shut && !fadeLive && m >= BRK.plan && await quiet(morning({ levels: [], price: 0, a: 1, now: t, diff }).text)) b.shut = 1;
    return "closed";
  }
  const flush = async () => {
    while (b.due?.length) {
      await send(b.due[0]);
      b.due.shift();
    }
  };
  if (live2 && b.due?.length) {
    try {
      await flush();
    } catch (e) {
      note(`breakout close text, will retry: ${String(e.message).slice(0, 80)}`);
    }
  }
  if (m < BRK.or0 - 10 || b.done && !b.tr) return "nothing due";
  if (!(b.wide > 0 && b.avg > 0) && !b.tr) {
    try {
      const w = bandOf((await feed.bandBars(now)).filter((x) => x[0] + 9e5 <= now).map((x) => [nyMin(x[0]), ...x.slice(1)]), day2, (d) => !!(SHUT[d] || EARLY[d]));
      if (w && w.wide > 0) {
        b.wide = w.wide;
        b.avg = w.avg;
        note(`breakout: last full session's range was ${b.wide} times normal, average range ${b.avg}`);
      }
    } catch (e) {
      note(`breakout range check: ${String(e.message).slice(0, 80)}`);
    }
  }
  if (b.wide >= BRK.wide && !b.tr) {
    b.done = "wide";
    note("breakout: no trade today, the day after a wide day");
    return "wide day";
  }
  if (m < BRK.or1) return "waiting for the range";
  let m1;
  try {
    const ny = (x) => [nyMin(x[0]), ...x.slice(1)];
    if (!b.v) {
      b.v = brkLevels((await feed.bars("15m")).filter((x) => x[0] + 9e5 <= now).map(ny), day2);
      if (!b.v) throw new Error("the first 30 minutes or the overnight candles are missing");
      note(`breakout levels ${JSON.stringify(b.v)}`);
    }
    m1 = (await feed.bars("1m")).filter((x) => x[0] + 6e4 <= now).map(ny).filter((x) => x[0] >= D0 + BRK.or1);
    if (!m1.length && m > BRK.or1 + 1) throw new Error("no 1-minute candles");
    if (!b.tr && m > BRK.or1 + 1 && m1[0][0] !== D0 + BRK.or1) throw new Error("1-minute candles don't reach back to 10:00");
    b.bad = 0;
  } catch (e) {
    note(`breakout feed: ${String(e.message).slice(0, 90)}`);
    b.bad++;
    if (b.bad >= 5 && !b.told && !b.done && m < BRK.last) {
      if (await quiet(b.tr ? `I can't read Vest's NASDAQ prices right now. Your breakout stop still protects you at ${n22(b.tr.stop)}. Close by hand at 3:55 pm New York if I don't text.` : "I can't read Vest's NASDAQ prices right now, so treat today as no breakout trade unless I text ENTER NOW.")) b.told = 1;
    }
    return "feed error";
  }
  if (b.tr) {
    const p = b.tr;
    let end = null, x = 0, at = t;
    for (const [bt, o, h, l] of m1) {
      if (bt < p.from || bt <= p.seen) continue;
      p.seen = bt;
      if (bt >= D0 + BRK.flat) break;
      if (p.d > 0 ? l <= p.stop : h >= p.stop) {
        end = "stop";
        x = bt > p.from && (p.d > 0 ? o < p.stop : o > p.stop) ? o : p.stop;
        at = bt;
        break;
      }
    }
    if (!end && m >= BRK.flat) {
      const z = m1.filter((y) => y[0] < D0 + BRK.flat).pop();
      if (z) {
        end = "day end";
        x = z[4];
      }
    }
    if (end) {
      const r = Math.round(brkR(p, x) * 1e3) / 1e3;
      b.log.push({ day: day2, t0: p.t, t1: at, d: p.d, e: p.e, s: p.stop, x: qt(x), r, why: end, told: p.told });
      if (b.log.length > BRK.keep) b.log.splice(0, b.log.length - BRK.keep);
      b.tr = null;
      b.done = end;
      note(`breakout closed (${end}) ${r.toFixed(2)}R${p.told ? "" : ", tracked only"}`);
      if (live2 && p.told) {
        (b.due ||= []).push(brkExit(p, r, end, b.log, otherOn(ret)));
        try {
          await flush();
        } catch (e) {
          note(`breakout close text, will retry: ${String(e.message).slice(0, 80)}`);
        }
      }
      return "closed " + end;
    }
    if (live2 && p.told && !p.late && t >= p.t + BRK.late) {
      try {
        if (t < p.t + 10) await send(tooLate(p.d, "breakout"));
        p.late = 1;
      } catch (e) {
        note(`breakout text: ${String(e.message).slice(0, 80)}`);
      }
    }
    return "in a trade";
  }
  if (!b.planned) {
    if (m >= BRK.or1 + 20 || await quiet(brkPlan(b.v)) || !live2) b.planned = m >= BRK.or1 + 20 ? 2 : 1;
  }
  const f = brkFirst(b.v, m1, day2);
  const no = async (key, why) => {
    b.done = key;
    note(`breakout: no trade (${key})`);
    if (b.planned === 1 && t - (f?.t ?? t) <= 15) await quiet(brkNo(why));
    return "no trade: " + key;
  };
  if (!f) return m >= BRK.last ? await no("no break", "No 1-minute candle closed outside the first 30-minute range by noon New York.") : "watching";
  if (f.none) return await no("no break", "No 1-minute candle closed outside the first 30-minute range by noon New York.");
  if (!f.ok) return await no("inside overnight", `The first close outside went ${f.d > 0 ? "up" : "down"}, but it was still inside the overnight range.`);
  if (!(b.wide > 0 && b.avg > 0)) return await no("no range check", "I couldn't check yesterday's range, so I'm skipping it to be safe.");
  if (ret && ret.day === day2 && ret.tr && ret.tr.d !== f.d) return await no("against the retest", "It broke out against your open retest, and the two would cancel out on Vest. Keep the retest as it is.");
  if (t - f.t > BRK.late) {
    const z = m1.find((x) => x[0] >= f.t + 2) || m1[m1.length - 1], k2 = brkTicket(f.d, z[1], b.avg);
    if (!k2) return await no("no ticket", "I couldn't work out a safe size and stop.");
    b.tr = { d: k2.d, e: k2.e, stop: k2.stop, t: z[0], from: z[0], seen: z[0] - 1, told: 0, sig: f.t };
    note(`breakout seen ${t - f.t} minutes late, tracked only: ${side4(k2.d)} ${k2.e}, stop ${k2.stop}`);
    return "tracked only";
  }
  let px;
  try {
    px = await feed.price();
  } catch (e) {
    note(`breakout price: ${String(e.message).slice(0, 80)}`);
    return "price error";
  }
  const k = brkTicket(f.d, px, b.avg);
  if (!k) return await no("no ticket", "I couldn't work out a safe size and stop.");
  const p = { d: k.d, e: k.e, stop: k.stop, t, from: t, seen: t - 1, told: 0, late: 0, sig: f.t, ...(({ u, usd }) => ({ u, usd }))(pick(k, BRK.two)) };
  if (live2) {
    try {
      await send(brkEnter(k, clock(t + BRK.late, diff), otherOn(ret), clock(D0 + BRK.flat, diff)), false, brkButtons(k, now));
      p.told = 1;
    } catch (e) {
      note(`breakout entry text: ${String(e.message).slice(0, 80)}`);
      return "entry text failed, will retry";
    }
  }
  b.tr = p;
  note(`breakout ${live2 ? "texted" : "tracked"}: ${side4(k.d)} ${k.units} or ${k.big} at ${k.e}, stop ${k.stop}`);
  return "enter";
}

// bot/retestpass.js
/** One minute of the retest half. b is its own state, brk the breakout's (it already holds the wide day check and the average range). */
async function passRetest({ now, b, brk = {}, feed, send, note = () => {
}, live: live2 = true }) {
  const t = nyMin(now), day2 = Math.floor(t / 1440), D0 = day2 * 1440, m = t - D0, dow = new Date(t * 6e4).getUTCDay(), date = new Date(t * 6e4).toISOString().slice(0, 10), diff = t - (Math.floor(now / 6e4) - 360);
  b.log ||= [];
  if (dow === 0 || dow === 6) return "weekend";
  if (b.day !== day2) Object.assign(b, { day: day2, v: null, tr: null, done: null, bad: 0, told: 0, due: b.due || [] });
  if (SHUT[date] || EARLY[date]) return "closed";
  const flush = async () => {
    while (b.due?.length) {
      await send(b.due[0]);
      b.due.shift();
    }
  };
  if (live2 && b.due?.length) {
    try {
      await flush();
    } catch (e) {
      note(`retest close text, will retry: ${String(e.message).slice(0, 80)}`);
    }
  }
  if (b.done && !b.tr) return "nothing due";
  if (m < RET.or1) return "waiting for the range";
  const same = brk.day === day2, wide = same ? brk.wide : null, avg = same ? brk.avg : null;
  if (wide >= BRK.wide && !b.tr) {
    b.done = "wide";
    note("retest: no trade today, the day after a wide day");
    return "wide day";
  }
  let m1;
  try {
    const ny = (x) => [nyMin(x[0]), ...x.slice(1)];
    if (!b.v) {
      b.v = retNight((await feed.bars("15m")).filter((x) => x[0] + 9e5 <= now).map(ny), day2);
      if (!b.v) throw new Error("the overnight candles are missing");
    }
    m1 = (await feed.bars("1m")).filter((x) => x[0] + 6e4 <= now).map(ny).filter((x) => x[0] >= D0 + BRK.or0);
    if (!m1.length) throw new Error("no 1-minute candles");
    if (!b.tr && m1[0][0] !== D0 + BRK.or0) throw new Error("1-minute candles don't reach back to 9:30");
    b.bad = 0;
  } catch (e) {
    note(`retest feed: ${String(e.message).slice(0, 90)}`);
    b.bad++;
    if (b.bad >= 5 && b.tr && b.tr.told && !b.told && live2) {
      try {
        await send(`I can't read Vest's NASDAQ prices right now. Your retest stop still protects you at ${n22(b.tr.stop)}. Close by hand at 3:55 pm New York if I don't text.`, true);
        b.told = 1;
      } catch {
      }
    }
    return "feed error";
  }
  if (b.tr) {
    const p2 = b.tr;
    let end = null, x = 0, at = t;
    for (const [bt, o, h, l] of m1) {
      if (bt < p2.from || bt <= p2.seen) continue;
      p2.seen = bt;
      if (bt >= D0 + BRK.flat) break;
      if (p2.d > 0 ? l <= p2.stop : h >= p2.stop) {
        end = "stop";
        x = bt > p2.from && (p2.d > 0 ? o < p2.stop : o > p2.stop) ? o : p2.stop;
        at = bt;
        break;
      }
    }
    if (!end && m >= BRK.flat) {
      const z = m1.filter((y) => y[0] < D0 + BRK.flat).pop();
      if (z) {
        end = "day end";
        x = z[4];
      }
    }
    if (end) {
      const r = Math.round(brkR(p2, x) * 1e3) / 1e3;
      b.log.push({ day: day2, t0: p2.t, t1: at, d: p2.d, e: p2.e, s: p2.stop, x: qt(x), r, why: end, told: p2.told });
      if (b.log.length > BRK.keep) b.log.splice(0, b.log.length - BRK.keep);
      b.tr = null;
      b.done = end;
      note(`retest closed (${end}) ${r.toFixed(2)}R${p2.told ? "" : ", tracked only"}`);
      if (live2 && p2.told) {
        (b.due ||= []).push(retExit(p2, r, end, b.log, same ? otherOn(brk) : null));
        try {
          await flush();
        } catch (e) {
          note(`retest close text, will retry: ${String(e.message).slice(0, 80)}`);
        }
      }
      return "closed " + end;
    }
    if (live2 && p2.told && !p2.late && t >= p2.t + RET.late) {
      try {
        if (t < p2.t + 10) await send(tooLate(p2.d, "retest"));
        p2.late = 1;
      } catch (e) {
        note(`retest text: ${String(e.message).slice(0, 80)}`);
      }
    }
    return "in a trade";
  }
  const f = retFirst(b.v, m1, day2), no = (key) => {
    b.done = key;
    note(`retest: no trade (${key})`);
    return "no trade: " + key;
  };
  if (!f) return m > RET.last ? no("no retest") : "watching";
  if (f.none) return no("no retest");
  if (same && brk.tr && brk.tr.d !== f.d) return no("against the breakout");
  if (!(wide > 0 && avg > 0)) return t - f.t > RET.late ? no("no range check") : "waiting for the range check";
  if (t - f.t > RET.late) {
    const z = m1.find((x) => x[0] >= f.t + 2) || m1[m1.length - 1], k2 = brkTicket(f.d, z[1], avg, RET);
    if (!k2) return no("no ticket");
    b.tr = { d: k2.d, e: k2.e, stop: k2.stop, t: z[0], from: z[0], seen: z[0] - 1, told: 0, sig: f.t };
    note(`retest seen ${t - f.t} minutes late, tracked only: ${side4(k2.d)} ${k2.e}, stop ${k2.stop}`);
    return "tracked only";
  }
  let px;
  try {
    px = await feed.price();
  } catch (e) {
    note(`retest price: ${String(e.message).slice(0, 80)}`);
    return "price error";
  }
  const k = brkTicket(f.d, px, avg, RET);
  if (!k) return no("no ticket");
  const p = { d: k.d, e: k.e, stop: k.stop, t, from: t, seen: t - 1, told: 0, late: 0, sig: f.t, ...(({ u, usd }) => ({ u, usd }))(pick(k, RET.two)) };
  if (live2) {
    try {
      await send(retEnter(k, clock(t + RET.late, diff), same ? otherOn(brk) : null, clock(D0 + BRK.flat, diff)), false, retButtons(k, now));
      p.told = 1;
    } catch (e) {
      note(`retest entry text: ${String(e.message).slice(0, 80)}`);
      return "entry text failed, will retry";
    }
  }
  b.tr = p;
  note(`retest ${live2 ? "texted" : "tracked"}: ${side4(k.d)} ${k.units} or ${k.big} at ${k.e}, stop ${k.stop}`);
  return "enter";
}

// bot/nqalert.js
var VEST2 = "https://api-gateway.hz.vestmarkets.com";
var SYM = "NDX-USD-PERP";
var DAY8 = 1440;
var F6 = Math.floor;
var wait2 = (ms) => new Promise((r) => setTimeout(r, ms));
var get = async (url, opt = {}) => {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(9e3) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r.json();
};
var live = {
  bars: async (iv) => ((await get(`${VEST2}/v2/klines?symbol=${SYM}&interval=${iv}&limit=1000`, { headers: { xrestservermm: "restserver0" } })).data || []).map((x) => [Number(x[0]), +x[1], +x[2], +x[3], +x[4]]).sort((a, b) => a[0] - b[0]),
  price: async () => {
    const t = ((await get(`${VEST2}/v3/ticker/latest?symbols=${SYM}`, { headers: { xrestservermm: "restserver0" } })).tickers || [])[0];
    if (!t || t.status !== "TRADING" || !(+t.markPrice > 0)) throw new Error("Vest NASDAQ is not trading");
    return +t.markPrice;
  },
  quote: async (sym) => {
    const t = ((await get(`${VEST2}/v3/ticker/latest?symbols=${sym}`, { headers: { xrestservermm: "restserver0" } })).tickers || [])[0];
    if (!t || t.status !== "TRADING" || !(+t.markPrice > 0)) throw new Error(`${sym} is not trading`);
    return +t.markPrice;
  },
  bandBars: async (now) => (await get("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "candleSnapshot", req: { coin: "xyz:XYZ100", interval: "15m", startTime: now - 30 * 864e5, endTime: now } }) })).map((x) => [x.t, +x.o, +x.h, +x.l, +x.c]),
  /** The second feed for the two-feed note: Hyperliquid's NASDAQ. Short time limit, so a slow answer can't hold up an ENTER NOW. */
  second: async (now) => {
    const one = async (interval, days) => {
      const r = await fetch("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "candleSnapshot", req: { coin: "xyz:XYZ100", interval, startTime: now - days * 864e5, endTime: now } }), signal: AbortSignal.timeout(4e3) });
      if (!r.ok) throw new Error(`second feed ${r.status}`);
      return (await r.json()).map((x) => [x.t, +x.o, +x.h, +x.l, +x.c]);
    };
    const [h1, m15] = await Promise.all([one("1h", 30), one("15m", 18)]);
    return { h1, m15 };
  },
  normalBars: async (now) => (await get("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "candleSnapshot", req: { coin: "xyz:XYZ100", interval: "15m", startTime: now - 18 * 864e5, endTime: now } }) })).map((x) => [x.t, +x.o, +x.h, +x.l, +x.c])
};
async function askSecond(s, a, feed, now, note = () => {
}) {
  if (!feed.second) return null;
  let timer;
  try {
    const got = await Promise.race([feed.second(now), new Promise((_, no) => {
      timer = setTimeout(() => no(new Error("second feed too slow")), 5e3);
    })]), closed2 = (x, w) => x.filter((b) => b[0] + w * 6e4 <= now).map((b) => [nyMin(b[0]), ...b.slice(1)]).filter((b) => inSession(b[0]));
    return feedAgrees(s, closed2(got.h1, 60), closed2(got.m15, 15), a);
  } catch (e) {
    note(`two-feed: ${String(e.message).slice(0, 80)}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
async function pass({ now, state, feed, send, note = () => {
}, test = false, pause = wait2, mode = "half" }) {
  const t = nyMin(now), day2 = F6(t / DAY8), m = t - day2 * DAY8, dow = new Date(t * 6e4).getUTCDay(), date = new Date(t * 6e4).toISOString().slice(0, 10), diff = t - (F6(now / 6e4) - 360);
  if (state.day !== day2) Object.assign(state, { day: day2, plan: null, heads: [], down: [], pre: null, order: null, sig: 0, noon: 0, flat: 0, bad: 0 });
  if (!test && (dow === 0 || dow === 6)) return "weekend";
  const shut = SHUT[date] || EARLY[date];
  const flatTime = state.trade && state.trade.day === day2 && !state.flat && m >= NQA.flat, planTime = !state.plan && m >= NQA.plan && m < NQA.w0 + 60, pending = state.order && state.order.day === day2 && !state.order.done, watch = !shut && state.plan && !state.sig && m >= NQA.plan && m <= NQA.w1 + NQA.late;
  if (!test && !flatTime && !planTime && !watch && !pending) return "nothing due";
  if (planTime && shut && !test) {
    state.plan = "none";
    await send(morning({ levels: [], price: 0, a: 1, now: t, diff }).text);
    return "plan";
  }
  if (pending && !flatTime) {
    const o = state.order, bars = (await feed.bars("1m")).filter((x) => x[0] <= now).map((x) => [nyMin(x[0]), ...x.slice(1)]).filter((x) => x[0] >= o.t + 1 && x[0] < o.t + NQA.half.wait), hit2 = bars.find(([, , h2, l2]) => o.d > 0 ? l2 < o.entry : h2 > o.entry);
    if (hit2) {
      await send(filledText(o, diff));
      o.done = "filled";
      note(`filled ${o.entry}`);
      state.trade = { day: day2, t: F6(t / 15) * 15 + 15, d: o.d, entry: o.entry, stop: o.stop, target: o.target, R: o.R, grade: "H" };
      return "filled";
    }
    if (t >= o.t + NQA.half.wait) {
      await send(cancelText("Your limit didn't fill in 30 minutes. Cancel it on Vest. Done for today."));
      o.done = "cancelled";
      note("not filled");
      return "unfilled";
    }
    return "waiting for the fill";
  }
  const read = async () => {
    const [h2, q2] = await Promise.all([feed.bars("1h"), feed.bars("15m")]), ny = (x) => [nyMin(x[0]), ...x.slice(1)], closed2 = (a2, w) => a2.filter((x) => x[0] + w * 6e4 <= now).map(ny).filter((x) => inSession(x[0]));
    return { h1: closed2(h2, 60), m15: closed2(q2, 15), form: q2.filter((x) => x[0] + 9e5 > now).map(ny)[0] || null };
  };
  let d, price;
  try {
    d = await read();
    const want = F6(t / 15) * 15 - 15;
    for (let k = 0; k < 4 && (!d.m15.length || d.m15[d.m15.length - 1][0] < want) && inSession(want); k++) {
      await pause(4e3);
      d = await read();
    }
    price = await feed.price();
    if (d.m15.length < 200 || d.h1.length < 150) throw new Error("not enough candle history");
    if (inSession(want) && d.m15[d.m15.length - 1][0] < want) throw new Error("the last 15-minute candle is missing");
  } catch (e) {
    note(`feed: ${e.message}`);
    state.bad++;
    if (planTime && m >= NQA.plan + 5 && state.bad >= 3 && !state.told || state.bad === 6 && watch) {
      state.told = day2;
      await send(`NASDAQ alerts can't read Vest's prices right now (${String(e.message).slice(0, 60)}). Treat today as a no trade day unless I text you levels.`);
    }
    return "feed error";
  }
  state.bad = 0;
  delete state.told;
  let a = 0;
  try {
    if (!state.a || state.aDay !== day2 || test) {
      state.a = normal((await feed.normalBars(now)).filter((x) => x[0] + 9e5 <= now).map((x) => [nyMin(x[0]), ...x.slice(1)]).filter((x) => inSession(x[0])));
      state.aDay = day2;
    }
    a = state.a;
  } catch {
  }
  if (!(a > 0)) a = normal(d.m15);
  if (!(a > 0)) return "no normal candle yet";
  const X = walkLevels(d.h1, d.m15, { avg: () => a });
  if (flatTime) {
    state.flat = 1;
    const tr = state.trade, res = outcome(tr, d.m15);
    note(`trade ended: ${res}`);
    if (res === "open") await send(`Close your NASDAQ trade on Vest now if it's still open.
The rule is flat by the end of the day. It's at ${Math.round(price).toLocaleString("en-US")}, ${((price - tr.entry) * tr.d / tr.R).toFixed(1)}R from the alert price. Cancel the leftover stop and target too.`);
    return "flat";
  }
  if (planTime || test) {
    const p = morning({ levels: X.levels, swept: X.swept, price, a, now: t, diff });
    if (test) {
      await send("TEST, not a trade\n" + p.text);
      if (p.levels[0]) await send("TEST of the level text, price is NOT there now\n" + (mode === "half" ? headsUpHalf : headsUp)(p.levels[0], t, diff));
      return "test";
    }
    state.plan = p.kind;
    note(`plan: ${p.kind} ${p.levels.map((x) => Math.round(x.L)).join(",")}`);
    await send(p.text);
    return "plan";
  }
  const s = X.signals[X.signals.length - 1];
  if (s && F6((s.t - 1) / DAY8) === day2 && s.t > day2 * DAY8 + NQA.w0) {
    state.sig = 1;
    if (mode !== "half" && t - s.t > NQA.late) {
      note("signal seen too late");
      await send(`NASDAQ gave a trade at ${clock(s.t, diff)}, but I caught it too late. Skip it. Done for today.`);
      return "late";
    }
    if (mode === "half") {
      const pre = state.pre && state.pre.t === s.t && state.pre.d === s.d ? state.pre : null, same = pre && pre.wick === s.wick, k2 = same ? pre : halfTicket(s);
      state.pre = null;
      note(`signal half ${JSON.stringify(k2)}`);
      if (t - s.t >= NQA.half.late || (price - k2.stop) * s.d <= 0 || k2.grade === "PASS") {
        await send(cancelText(k2.grade === "PASS" ? `Price closed back past ${Math.round(s.level).toLocaleString("en-US")}, but the stop would be only ${Math.round(k2.R)} points. Too tight. Done for today.` : "It moved before you could get in. Done for today."));
        return "skipped";
      }
      await send(goText(k2, same, s.t, diff));
      state.order = { ...k2, day: day2, t: s.t };
      return "go";
    }
    const k = ticket(s, price);
    note(`signal ${JSON.stringify({ d: s.d, L: s.level, ...k })}`);
    await send(signalText(s, k, t, diff));
    if (k.grade !== "PASS") state.trade = { day: day2, t: F6(t / 15) * 15 + 15, d: s.d, entry: k.entry, stop: k.stop, target: k.target, R: k.R, grade: k.grade };
    return "signal";
  }
  if (state.pre && t >= state.pre.t) {
    state.pre = null;
    await send(cancelText("The candle didn't close back past the level. Clear the order. I'm still watching."));
    if (m < NQA.w1) return "cancel";
  }
  if (mode === "half" && d.form && !state.pre && t % 15 >= 15 - NQA.half.warn && m < NQA.w1) {
    const p = walkLevels(d.h1, [...d.m15, d.form], { avg: () => a }).signals.pop();
    if (p && p.t === d.form[0] + 15 && p.t > day2 * DAY8 + NQA.w0 && F6((p.t - 1) / DAY8) === day2) {
      const k = halfTicket(p);
      if (k.grade !== "PASS") {
        await send(warnText(k, p.t, diff));
        state.pre = { ...k, t: p.t };
        note(`warned ${k.entry}`);
        return "warned";
      }
    }
  }
  if (m >= NQA.w1) {
    if (!state.noon) {
      state.noon = 1;
      state.sig = 1;
      if (state.plan !== "none") await send("No NASDAQ trade today. The window is closed, so you can stop watching.", true);
    }
    return "window closed";
  }
  const alive = (L2) => [...X.levels, ...X.swept].some((x) => Math.round(x.L) === L2), gone = state.heads.filter((L2) => !alive(L2) && !(state.down ||= []).includes(L2));
  if (gone.length) {
    state.down.push(...gone);
    if (!state.heads.some(alive)) {
      await send(standDown({ L: gone[gone.length - 1] }));
      return "stand down";
    }
  }
  const [, , h, l] = d.form || [0, 0, -Infinity, Infinity], hit = [...X.levels.filter((x) => x.d > 0 ? l < x.L : h > x.L), ...X.swept].filter((x) => x.age >= NQA.age && x.age <= NQA.maxAge && !state.heads.includes(Math.round(x.L))).sort((x, y) => Math.abs(x.L - price) - Math.abs(y.L - price));
  if (hit.length) {
    const w = hit.filter((x) => x.d === hit[0].d).sort((x, y) => x.d > 0 ? x.L - y.L : y.L - x.L);
    state.heads.push(...w.map((x) => Math.round(x.L)));
    await send((mode === "half" ? headsUpHalf : headsUp)(w[0], t, diff));
    return "heads up";
  }
  return "watching";
}
async function passFade({ now, state, feed, send, note = () => {
}, test = false, pause = wait2 }) {
  const t = nyMin(now), day2 = F6(t / DAY8), m = t - day2 * DAY8, dow = new Date(t * 6e4).getUTCDay(), date = new Date(t * 6e4).toISOString().slice(0, 10), diff = t - (F6(now / 6e4) - 360);
  if (state.day !== day2 || state.mode !== "simple") {
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, { mode: "simple", day: day2, plan: null, pre: null, tr: null, last: 0, noon: 0, bad: 0, took: 0 });
  }
  if (!test && (dow === 0 || dow === 6)) return "weekend";
  const shut = SHUT[date] || EARLY[date], tr = state.tr && !state.tr.end ? state.tr : null, more = m < FADE.w1, until = clock(day2 * DAY8 + FADE.w1, diff);
  const planTime = !state.plan && m >= FADE.plan && m < FADE.w0 + 60, watch = !shut && state.plan && !tr && !state.noon && m >= FADE.plan && m <= FADE.w1 + FADE.late;
  if (!test && !planTime && !watch && !tr) return "nothing due";
  if (planTime && shut && !test) {
    state.plan = "none";
    await send(morning({ levels: [], price: 0, a: 1, now: t, diff }).text);
    return "plan";
  }
  if (tr && !test) {
    let bars;
    try {
      bars = (await feed.bars("1m")).filter((x) => x[0] + 6e4 <= now).map((x) => [nyMin(x[0]), ...x.slice(1)]);
      if (!bars.length) throw new Error("no 1-minute candles");
    } catch (e) {
      note(`feed: ${e.message}`);
      return "feed error";
    }
    const r = fadeTrack(tr, bars), was = tr.half;
    tr.seen = r.seen;
    if (r.half) tr.half = 1;
    if (r.end) {
      tr.end = r.end;
      note(`trade ended: ${r.end}`);
      await send(r.end === "even" && !was ? backText(tr) : endText(tr, r.end, more, until));
      return "trade " + r.end;
    }
    if (m >= FADE.flat) {
      tr.end = "time";
      tr.px = bars[bars.length - 1][4];
      note("trade ended: time");
      await send(flatText(tr, bars[bars.length - 1][4], tr.half));
      return "flat";
    }
    if (r.half && !was) {
      note("half off");
      await send(halfText(tr), false, stopButtons(tr));
      return "half";
    }
    if (!tr.lateSent && t >= tr.t + FADE.late - FADE.delay) {
      if (t < tr.t + 10) await send(tooLate(tr.d, "NASDAQ fade"));
      tr.lateSent = 1;
      return "too late";
    }
    return "in a trade";
  }
  const read = async () => {
    const [h, q2] = await Promise.all([feed.bars("1h"), feed.bars("15m")]), ny = (x) => [nyMin(x[0]), ...x.slice(1)], closed2 = (a2, w) => a2.filter((x) => x[0] + w * 6e4 <= now).map(ny).filter((x) => inSession(x[0]));
    return { h1: closed2(h, 60), m15: closed2(q2, 15), form: q2.filter((x) => x[0] + 9e5 > now).map(ny)[0] || null };
  };
  let d, price;
  try {
    d = await read();
    const want = F6(t / 15) * 15 - 15;
    for (let k = 0; k < 4 && (!d.m15.length || d.m15[d.m15.length - 1][0] < want) && inSession(want); k++) {
      await pause(4e3);
      d = await read();
    }
    price = await feed.price();
    if (d.m15.length < 200 || d.h1.length < 150) throw new Error("not enough candle history");
    if (inSession(want) && d.m15[d.m15.length - 1][0] < want) throw new Error("the last 15-minute candle is missing");
  } catch (e) {
    note(`feed: ${e.message}`);
    state.bad++;
    if (planTime && m >= FADE.plan + 5 && state.bad >= 3 && !state.told || state.bad === 6 && watch) {
      state.told = day2;
      await send(`NASDAQ alerts can't read Vest's prices right now (${String(e.message).slice(0, 60)}). Treat today as a no trade day unless I text ENTER NOW.`);
    }
    return "feed error";
  }
  state.bad = 0;
  delete state.told;
  let a = 0;
  try {
    if (!state.a || state.aDay !== day2 || test) {
      state.a = normal((await feed.normalBars(now)).filter((x) => x[0] + 9e5 <= now).map((x) => [nyMin(x[0]), ...x.slice(1)]).filter((x) => inSession(x[0])));
      state.aDay = day2;
    }
    a = state.a;
  } catch {
  }
  if (!(a > 0)) a = normal(d.m15);
  if (!(a > 0)) return "no normal candle yet";
  const X = fadeWalk(d.h1, d.m15, a);
  if (planTime || test) {
    const p = fadeMorning({ levels: X.levels, price, a, now: t, diff });
    if (test) {
      await send("TEST, not a trade\n" + p.text);
      const x = { d: -1, wick: price + 0.5 * a, level: price + 0.3 * a, a }, k = fadeTicket(x, price);
      await send("TEST of the entry text, there is NO trade now\n" + enterText(k, t, t + FADE.late, diff), false, enterButtons(k, vestLink(k, now, true)));
      return "test";
    }
    state.plan = p.kind;
    note(`plan: ${p.kind} (${X.levels.length} levels)`);
    await send(p.text);
    return "plan";
  }
  const s = X.signals.filter((x) => F6((x.t - 1) / DAY8) === day2).reduce((b, x) => !b || x.t > b.t ? x : b, null);
  if (s && s.t > state.last) {
    const warned = state.pre && state.pre.t === s.t && state.pre.d === s.d;
    if (t - s.t > FADE.late - 2) {
      state.last = s.t;
      note("signal seen too late");
      if (warned) {
        state.pre = null;
        await send(noGoText("I caught it too late to get in.", more));
        return "late";
      }
    } else if (t < s.t + FADE.delay) {
      if (warned) return "confirming";
      state.pre = { t: s.t, d: s.d };
      note(`closed back ${s.d > 0 ? "long" : "short"} at ${Math.round(s.level)}`);
      await send(readyText(s.d, s.t + FADE.delay, diff, true));
      return "ready";
    } else {
      state.last = s.t;
      state.pre = null;
      const k = fadeTicket(s, price);
      note(`signal ${JSON.stringify({ tf: s.tf, L: s.level, wick: s.wick, ...k })}`);
      if (k.ok) {
        const two2 = await askSecond(s, a, feed, now, note);
        note(`two-feed: ${two2 === 1 ? "both" : two2 === 0 ? "Vest only" : "not checked"}`);
        state.tr = { two: two2, day: day2, t, d: k.d, entry: k.entry, stop: k.stop, R: k.R, tp1: k.tp1, tp2: k.tp2, units: k.units, risk: k.risk, half: 0, end: null };
        state.took++;
        await send(enterText(k, t, s.t + FADE.late, diff, null, two2), false, enterButtons(k, vestLink(k, now)));
        return "enter";
      }
      if (warned) await send(noGoText(k.why, more));
      return "skipped";
    }
  }
  if (state.pre && t >= state.pre.t) {
    state.pre = null;
    await send(noGoText("The candle didn't close back past the level.", more));
    return "cancel";
  }
  if (m >= FADE.w1 + FADE.late - 1) {
    if (!state.noon) {
      state.noon = 1;
      if (state.plan !== "none" && !state.took) await send("No NASDAQ trade today. The window is closed, so you can stop watching.", true);
    }
    return "window closed";
  }
  if (d.form && !state.pre && t % 15 >= 15 - FADE.warn && more) {
    const p = fadeWalk(d.h1, [...d.m15, d.form], a).signals.find((x) => x.t === d.form[0] + 15);
    if (p && p.t > state.last) {
      state.pre = { t: p.t, d: p.d };
      note(`ready ${p.d > 0 ? "long" : "short"} at ${Math.round(p.level)}`);
      await send(readyText(p.d, p.t, diff));
      return "ready";
    }
  }
  return "watching";
}
async function boardPass({ now, state, board, feed, send, note = () => {
} }) {
  const t = nyMin(now), day2 = F6(t / DAY8), m = t - day2 * DAY8, dow = new Date(t * 6e4).getUTCDay(), date = new Date(t * 6e4).toISOString().slice(0, 10), diff = t - (F6(now / 6e4) - 360), G2 = BOARD.gap;
  board.days ||= {};
  if (dow === 0 || dow === 6) return "weekend";
  if (state.mode !== "simple" || state.day !== day2) return "no notes for today";
  const rec = board.days[day2] ||= { plan: null, fade: [], gap: null, tries: 0 };
  if (state.plan) rec.plan = state.plan;
  const tr = state.tr;
  if (tr && tr.day === day2) {
    const row = { t: tr.t, d: tr.d, e: tr.entry, s: tr.stop, u: tr.units, half: tr.half ? 1 : 0, end: tr.end || null, px: tr.px ?? null, two: tr.two ?? null }, i = rec.fade.findIndex((x) => x.t === tr.t);
    if (i >= 0) rec.fade[i] = row;
    else rec.fade.push(row);
  }
  if (rec.gap === null && m >= G2.end + 1) {
    if (SHUT[date] || EARLY[date]) rec.gap = { none: 1, gs: 0 };
    else if (rec.tries >= G2.tries) {
      rec.gap = { none: 1, gs: 0, err: 1 };
      note("gap test: candles missing, skipped today");
    } else {
      rec.tries++;
      try {
        const [q15, q1] = await Promise.all([feed.bars("15m"), feed.bars("1m")]), ny = (x) => [nyMin(x[0]), ...x.slice(1)], m15 = q15.filter((x) => x[0] + 9e5 <= now).map(ny), m1 = q1.filter((x) => x[0] + 6e4 <= now).map(ny);
        const a = state.a > 0 ? state.a : normal(m15.filter((x) => inSession(x[0])), day2 * DAY8 + G2.open), g = gapDay({ m15, m1, a, day: day2 });
        if (g) {
          rec.gap = g;
          note(`gap test: ${g.none ? `no trade (gap ${g.gs.toFixed(1)} candles)` : `${g.d > 0 ? "long" : "short"} ${g.e}, ${g.end}, ${g.r.toFixed(2)}R`}`);
        }
      } catch (e) {
        note(`gap test feed: ${String(e.message).slice(0, 80)}`);
      }
    }
  }
  const keys = Object.keys(board.days).map(Number).sort((x, y) => x - y);
  for (const k of keys.slice(0, Math.max(0, keys.length - BOARD.keep))) delete board.days[k];
  const open = rec.fade.some((x) => !x.end), acted = rec.fade.some((x) => x.end) || rec.gap && !rec.gap.none;
  if (board.sent !== day2 && rec.gap !== null && !open && acted && m >= FADE.w1 + FADE.late + 1) {
    await send(scoreText(board.days, day2, diff), true);
    board.sent = day2;
    note("scorecard sent");
    return "scorecard";
  }
  return "kept";
}
var keyboard = (rows) => ({ inline_keyboard: rows.map((r) => r.map(([text, x]) => x.url ? { text, url: x.url } : { text, copy_text: { text: x.copy } })) });
async function main() {
  const env = Object.fromEntries((existsSync("./.env") ? readFileSync("./.env", "utf8") : "").split("\n").map((l) => l.match(/^(TELEGRAM_TOKEN|TELEGRAM_CHAT)=(.*)$/)).filter(Boolean).map((x) => [x[1], x[2].trim().replace(/^["']|["']$/g, "")]));
  const file = "./nq-state.json", state = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {}, now = Date.now(), saved = existsSync("./nq-entry") ? readFileSync("./nq-entry", "utf8").trim() : "simple", mode = ["half", "market"].includes(saved) ? saved : "simple";
  if (state.mode === "simple" !== (mode === "simple")) for (const k of Object.keys(state)) delete state[k];
  const note = (x) => {
    console.log(x);
    appendFileSync("./nq-log.txt", `${new Date(now).toISOString()} ${x}
`);
  };
  const bf = "./nq-board.json", readBoard = () => {
    try {
      return existsSync(bf) ? JSON.parse(readFileSync(bf, "utf8")) : {};
    } catch {
      return {};
    }
  };
  if (process.argv[2] === "board") {
    const b = readBoard(), ks = Object.keys(b.days || {}).map(Number).sort((x, y) => x - y);
    console.log(ks.length ? scoreText(b.days, ks[ks.length - 1], nyMin(now) - (F6(now / 6e4) - 360)) : "No mornings on the scoreboard yet. The first row comes after the next NASDAQ session.");
    return;
  }
  const kf = "./nq-break.json", readBreak = () => {
    try {
      return existsSync(kf) ? JSON.parse(readFileSync(kf, "utf8")) : {};
    } catch {
      return {};
    }
  }, breakLive = !existsSync("./nq-break-off"), fadeLive = existsSync("./nq-fade-live");
  if (process.argv[2] === "break") {
    const k = readBreak();
    console.log(brkTally(k.log || []));
    if (k.v) console.log(`Today: range ${k.v.l} to ${k.v.h}, overnight ${k.v.ol} to ${k.v.oh}, yesterday ${k.wide} times normal. ${k.tr ? `Open ${side4(k.tr.d)} from ${k.tr.e}${k.tr.told ? "" : " (tracked only)"}` : k.done || "watching"}.`);
    return;
  }
  const rf = "./nq-retest.json", readRet = () => {
    try {
      return existsSync(rf) ? JSON.parse(readFileSync(rf, "utf8")) : {};
    } catch {
      return {};
    }
  }, retLive = !existsSync("./nq-retest-off");
  if (process.argv[2] === "retest") {
    const k = readRet();
    console.log(retTally(k.log || []));
    if (k.day) console.log(`Last day watched: ${k.tr ? `open ${side4(k.tr.d)} from ${k.tr.e}${k.tr.told ? "" : " (tracked only)"}` : k.done || "watching"}.`);
    return;
  }
  if (process.argv[2] === "two") {
    const ny = (b, w) => b.filter((x) => x[0] + w * 6e4 <= now).map((x) => [nyMin(x[0]), ...x.slice(1)]).filter((x) => inSession(x[0])), [h, q2, two2] = await Promise.all([live.bars("1h"), live.bars("15m"), live.second(now)]), V = [ny(h, 60), ny(q2, 15)], S2 = [ny(two2.h1, 60), ny(two2.m15, 15)], a = normal(S2[1]) || normal(V[1]);
    const rows = fadeWalk(...V, a).signals;
    console.log(`Vest ${V[1].length} candles, Hyperliquid ${S2[1].length}. Vest signals: ${rows.length}`);
    for (const s of rows) console.log(`${new Date(s.t * 6e4).toISOString().slice(0, 16).replace("T", " ")} New York ${s.d > 0 ? "long" : "short"}: ${feedAgrees(s, ...S2, a) === 1 ? "both feeds" : "Vest only"}`);
    return;
  }
  const mf = "./nq-mom.json", readMom = () => {
    try {
      return existsSync(mf) ? JSON.parse(readFileSync(mf, "utf8")) : {};
    } catch {
      return {};
    }
  };
  if (process.argv[2] === "mom") {
    const T2 = momTally(readMom().log || []);
    console.log(T2.n ? `Momentum on paper: ${T2.n} trades, ${T2.sum >= 0 ? "+" : "-"}${Math.abs(T2.sum).toFixed(1)}R, ${T2.wins} won, average ${T2.avg >= 0 ? "+" : "-"}${Math.abs(T2.avg).toFixed(2)}R a trade. The test averaged +${MOM.test.toFixed(2)}R.${((q2) => q2.length ? ` Skipped after a wide day: ${q2.length}, ${rT(q2.reduce((s, x) => s + x.r, 0))}.` : "")((readMom().log || []).filter((x) => x.sk))}` : "No paper momentum trades yet. It checks every 30 minutes from 10:00 am to 3:30 pm New York.");
    return;
  }
  // Quiet mode (Dec 29 2026, Jacob: "I don't wanna see anything"): only texts he must act on, or that say something is broken, leave the server.
  // Everything else is still worked out and logged, just not sent. `nq lean off` (file ./nq-all) sends everything again.
  const lean = !existsSync("./nq-all");
  const send = async (text, silent = false, buttons = null) => {
    if (lean && !NEED.test(String(text))) {
      try {
        note(`quiet mode, not sent: ${String(text).split("\n")[0].slice(0, 70)}`);
      } catch {
      }
      return;
    }
    if (!env.TELEGRAM_TOKEN || !env.TELEGRAM_CHAT) throw new Error("Telegram is not set up");
    for (let k = 0; ; k++) {
      try {
        const r2 = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT, text, disable_notification: silent, disable_web_page_preview: true, ...buttons ? { reply_markup: keyboard(buttons) } : {} }), signal: AbortSignal.timeout(9e3) });
        if (!r2.ok && buttons) {
          buttons = null;
          k--;
          note(`buttons refused (${r2.status}), sending the plain text`);
          continue;
        }
        if (!r2.ok) throw new Error("Telegram said " + r2.status);
        return;
      } catch (e) {
        if (k >= 2) throw new Error(String(e.message).replace(env.TELEGRAM_TOKEN, "***"));
        await wait2(2e3);
      }
    }
  };
  if (process.argv[2] === "doctor") {
    const bad = [], ok = [], J = (f) => {
      try {
        return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
      } catch {
        bad.push(`${f.slice(2)} is damaged`);
        return null;
      }
    };
    ok.push(`Alert code ${createHash("sha256").update(readFileSync(process.argv[1])).digest("hex").slice(0, 16)}`);
    if (!env.TELEGRAM_TOKEN || !env.TELEGRAM_CHAT) bad.push("Telegram is not set up");
    else for (let k = 0; k < 3; k++) {
      try {
        const r2b = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/getMe`, { signal: AbortSignal.timeout(15e3) });
        (r2b.ok ? ok : bad).push(r2b.ok ? "Telegram answers" : `Telegram refused the bot (${r2b.status})`);
        break;
      } catch {
        if (k === 2) bad.push("Telegram not reachable (3 tries)");
        else await wait2(2e3);
      }
    }
    try {
      const px = await live.price();
      (px > 0 ? ok : bad).push(px > 0 ? "Vest prices answer" : "Vest sent no price");
    } catch {
      bad.push("Vest prices not answering");
    }
    try {
      const m = await get("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "allMids" }) });
      (m && typeof m === "object" ? ok : bad).push(m && typeof m === "object" ? "Hyperliquid answers" : "Hyperliquid sent nothing");
    } catch {
      bad.push("Hyperliquid not answering");
    }
    const ml = J("./mentors.json");
    if (!ml || !Array.isArray(ml.mentors)) bad.push("the audited mentor list is missing, alerts use the built-in one");
    else {
      const d = (now - Date.parse(ml.updated)) / 864e5;
      (d <= 9 ? ok : bad).push(d <= 9 ? `Mentor list: ${ml.mentors.length} mentors, audited ${Math.max(0, Math.round(d))} days ago` : `the mentor list is ${Math.round(d)} days old, the Sunday audit did not land`);
    }
    for (const f of ["./nq-state.json", "./nq-break.json", "./nq-retest.json", "./nq-mom.json", "./nq-board.json"]) J(f);
    const vs = J("./nq-mentors.json") || {};
    ok.push(`Breakout ${existsSync("./nq-break-off") ? "off" : "live"}, retest ${existsSync("./nq-retest-off") ? "off" : "live"}, Trend ${existsSync("./nq-trend-off") ? "off" : existsSync("./nq-trend-practice") ? "practice" : "live"}, fade ${existsSync("./nq-fade-live") ? "live" : "paper"}, mentor alerts ${existsSync("./nq-mentors-off") ? "off" : "on"}`);
    ok.push(existsSync("./nq-all") ? "Quiet mode off: every text is sent" : "Quiet mode on: only ENTER NOW, CLOSE NOW, stop-outs, TOO LATE and broken-feed texts are sent");
    ok.push(`Retest and breakout texts show one size: ${vestFunded() ? `FUNDED, $${RET.two.small}` : `EVAL, $${RET.two.big}`} a trade`);
    ok.push(gateLine(mentorGate(vs.log)));
    console.log([...bad.map((x) => "PROBLEM: " + x), ...ok.map((x) => "ok: " + x)].join("\n"));
    process.exitCode = bad.length ? 1 : 0;
    return;
  }
  if (process.argv[2] === "break-test") {
    const px = await live.price(), k = brkTicket(1, px, 680);
    await send("TEST of the breakout text, there is NO trade now\n" + brkEnter(k, "never"), false, brkButtons(k, now, true));
    console.log("test sent");
    return;
  }
  if (process.argv[2] === "retest-test") {
    const px = await live.price(), k = brkTicket(1, px, 520, RET);
    await send("TEST of the retest text, there is NO trade now\n" + retEnter(k, "never"), false, retButtons(k, now, true));
    console.log("test sent");
    return;
  }
  if (/^mentors/.test(process.argv[2] || "")) {
    const vf = "./nq-mentors.json", raw = existsSync(vf) ? readFileSync(vf, "utf8") : "{}", vs = JSON.parse(raw), sub = process.argv[2];
    if (sub === "mentors-show") {
      console.log((vs.open || []).map((x) => `Open: ${x.name} ${x.d > 0 ? "long" : "short"} from ${x.e}, stop ${x.stop} (${x.who})${x.q ? ", paper only" : ""}`).join("\n") || "No mentor trade open.");
      console.log(tallyLine(vs.log));
      console.log(gateLine(mentorGate(vs.log)));
      return;
    }
    if (sub === "mentors-test") {
      const mk = vestMarket("NVDA"), k = mentorTicket({ side: "LONG", px: 140, distPct: 0.05 });
      await send(mentorTest(k, mk), false, mentorButtons(k, mk, { test: true }));
      console.log("test sent");
      return;
    }
    if (existsSync("./nq-mentors-off")) {
      console.log("mentor alerts are off");
      return;
    }
    if (!(existsSync("./mentors.json") && useList(readFileSync("./mentors.json", "utf8")))) note("mentors: audited list not found, using the built-in one");
    const hl = async (b) => {
      for (let k = 0; ; k++) {
        try {
          return await get("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
        } catch (e) {
          if (k >= 1 || !/\b429\b/.test(String(e && e.message))) throw e;
          await wait2(1500 + Math.floor(Math.random() * 1500));
        }
      }
    };
    const vest = { minutes: async (sym) => ((await get(`${VEST2}/v2/klines?symbol=${sym}&interval=1m&limit=1000`, { headers: { xrestservermm: "restserver0" } })).data || []).map((x) => [Number(x[0]), +x[1], +x[2], +x[3], +x[4]]) };
    try {
      console.log(await passMentors({ now, state: vs, hl, vest, send, note: (x) => note("mentors: " + x) }));
    } catch (e) {
      note("mentors error: " + String(e.message).slice(0, 120));
      process.exitCode = 1;
    }
    if (JSON.stringify(vs) !== raw) writeFileSync(vf, JSON.stringify(vs));
    return;
  }
  if (process.argv[2] !== "test") {
    try {
      const b = readBreak(), was = JSON.stringify(b);
      console.log("breakout: " + await passBreak({ now, b, feed: live, send, note, live: breakLive, fadeLive, ret: readRet() }));
      if (JSON.stringify(b) !== was) writeFileSync(kf, JSON.stringify(b));
    } catch (e) {
      try {
        note("breakout: " + String(e.message).slice(0, 120));
      } catch {
      }
    }
    try {
      const b = readRet(), was = JSON.stringify(b);
      console.log("retest: " + await passRetest({ now, b, brk: readBreak(), feed: live, send, note, live: retLive }));
      if (JSON.stringify(b) !== was) writeFileSync(rf, JSON.stringify(b));
    } catch (e) {
      try {
        note("retest: " + String(e.message).slice(0, 120));
      } catch {
      }
    }
  }
  const before = JSON.stringify(state), today = F6(nyMin(now) / DAY8), hush = mode === "simple" && !fadeLive && process.argv[2] !== "test" && (state.day !== today || !!state.paper);
  let r;
  try {
    r = await (mode === "simple" ? passFade : pass)({ now, state, feed: live, send: hush ? async () => {
    } : send, note, mode, test: process.argv[2] === "test" });
    if (hush) state.paper = 1;
  } catch (e) {
    note("error: " + e.message);
    process.exitCode = 1;
    writeFileSync(file, before);
    return;
  }
  writeFileSync(file, JSON.stringify(state));
  console.log(r);
  if (mode === "simple" && process.argv[2] !== "test") {
    try {
      const board = readBoard(), was = JSON.stringify(board);
      await boardPass({ now, state, board, feed: live, send, note });
      if (JSON.stringify(board) !== was) writeFileSync(bf, JSON.stringify(board));
    } catch (e) {
      try {
        note("board: " + String(e.message).slice(0, 120));
      } catch {
      }
    }
  }
  if (process.argv[2] !== "test") {
    try {
      const mom = readMom(), was = JSON.stringify(mom);
      await passMom({ now, mom, feed: live, send, note, sent: () => Date.now(), live: !existsSync("./nq-trend-off") && !existsSync("./nq-trend-practice"), practice: !existsSync("./nq-trend-off") && existsSync("./nq-trend-practice") });
      if (JSON.stringify(mom) !== was) writeFileSync(mf, JSON.stringify(mom));
    } catch (e) {
      try {
        note("momentum: " + String(e.message).slice(0, 120));
      } catch {
      }
    }
  }
}
if (/nqalert\.mjs$/.test(process.argv[1] || "")) main();
export {
  passMentors,
  mentorGate,
  gateLine,
  gateText,
  mentorTicket,
  mentorEnter,
  mentorButtons,
  mentorExit,
  MG,
  askSecond,
  boardPass,
  keyboard,
  live,
  pass,
  passFade,
  passMom,
  bandOf,
  momTally,
  passBreak,
  passRetest,
  retFirst,
  retNight,
  RET,
  BRK,
  brkLevels,
  brkFirst,
  brkTicket,
  brkEnter,
  brkButtons,
  brkPlan,
  trendTicket,
  trendEnter,
  trendButtons,
  nyMin
};
/*! Bundled license information:

@noble/secp256k1/index.js:
  (*! noble-secp256k1 - MIT License (c) 2019 Paul Miller (paulmillr.com) *)
*/
