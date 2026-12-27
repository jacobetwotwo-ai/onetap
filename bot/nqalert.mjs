// bot/nqalert.js
import { readFileSync, writeFileSync, appendFileSync, existsSync } from "node:fs";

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
  const grade = k < NQA.minK ? "PASS" : k < NQA.bigK ? "A" : "B", usd = grade === "B" ? risk / 2 : risk;
  return { grade, why: grade === "PASS" ? "stop too tight" : null, side: s.d > 0 ? "LONG" : "SHORT", entry: price, stop, R, target: price + s.d * NQA.T * R, risk: usd, units: F(usd / R * 100) / 100, k };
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
  const sh = x.d < 0, L = n0(x.L);
  return `PRICE IS AT YOUR LEVEL: NASDAQ went ${sh ? "above" : "below"} ${L}
Possible ${sh ? "SHORT" : "LONG"}. Don't enter yet.

1. Open NAS100-PERP on Vest. Pick ${sh ? "Short" : "Long"} and Market, but don't press it.
2. Wait for the 15-minute candle to close at ${clock((F(now / 15) + 1) * 15, diff)}.
3. If it closes back ${sh ? "below" : "above"} ${L}, I'll text you the size, stop and target within a minute. Then you enter.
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
  const sh = x.d < 0, L = n0(x.L), c = (F(now / 15) + 1) * 15;
  return `PRICE IS AT YOUR LEVEL: NASDAQ went ${sh ? "above" : "below"} ${L}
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
    const p = k - np, P = bars[p];
    for (const d of [1, -1]) {
      const v = (y) => d > 0 ? y.l : -y.h;
      let piv = true;
      for (let j = 1; j <= np; j++) if (!(v(P) < v(bars[p - j]) && v(P) < v(bars[p + j]))) piv = false;
      if (piv) Z.push({ tf, d, L: d > 0 ? P.l : P.h, born: bars[k].te, to: bars[k].te + FADE.life });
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
var twoText = (two) => two === 1 ? "Two-feed note: both feeds show it." : two === 0 ? "Two-feed note: only Vest shows it. Take it the same way, this is only being counted." : "Two-feed note: couldn't check. Take it the same way.";
var tick2 = (v) => Math.round(v * 4) / 4;
var n02 = (v) => Math.round(v).toLocaleString("en-US");
var n22 = (v) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function fadeTicket(s, price, risk = FADE.risk) {
  const stop = tick2(s.wick - s.d * FADE.pad * s.a), R = (price - stop) * s.d, side2 = s.d > 0 ? "LONG" : "SHORT";
  if (!(R > 0)) return { ok: false, why: "Price already ran past the stop.", side: side2, d: s.d, stop, R };
  if (R < FADE.minK * s.a) return { ok: false, why: "The stop would be too tight.", side: side2, d: s.d, stop, R };
  if (R > FADE.maxK * s.a) return { ok: false, why: "The stop would be too wide.", side: side2, d: s.d, stop, R };
  const units = F2(risk / R * 100) / 100, half = F2(units * FADE.part * 100 + 1e-6) / 100, rest = Math.round((units - half) * 100) / 100;
  return { ok: units >= 0.02, why: units >= 0.02 ? null : "The size would be too small.", side: side2, d: s.d, entry: price, stop, R, units, half, rest, tp1: tick2(price + s.d * FADE.T1 * R), tp2: tick2(price + s.d * FADE.T2 * R), risk, level: s.level };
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
var readyText = (d, at, diff = 60, closed = false) => `GET READY: possible ${d > 0 ? "LONG" : "SHORT"} on NASDAQ
Open NAS100-PERP on Vest. Don't enter yet.
${closed ? `I'll text ENTER NOW or CANCEL at ${clock(at, diff)}.` : `The candle closes at ${clock(at, diff)}. I'll text ENTER NOW or CANCEL by ${clock(at + FADE.delay, diff)}.`}`;
var enterText = (k, now, by, diff = 60, link = null, two) => `ENTER NOW: ${k.side} NASDAQ on Vest
Get in by ${clock(by, diff)} or skip it.

1. ${k.d > 0 ? "Long" : "Short"} NAS100-PERP at market, size ${k.units}
2. Stop loss at ${n22(k.stop)}
${k.half > 0 ? `3. Limit to close a third: ${buy(k.d)} ${k.half} at ${n22(k.tp1)}
4. Limit to close the rest: ${buy(k.d)} ${k.rest} at ${n22(k.tp2)}` : `3. Take profit for all of it at ${n22(k.tp2)}`}

This risks about $${k.risk}. Price is near ${n02(k.entry)}.
${k.half > 0 ? "Then leave it alone. I'll text you when to move the stop." : `Take nothing off early. If it reaches ${n22(k.tp1)} I'll text you to move the stop to entry. Most of these lose or scratch; the few that run pay for them.`}${two === void 0 ? "" : `

${twoText(two)}`}${link ? `

One tap fills it in (computer, or phone unfolded and held sideways):
${link}` : ""}`;
var enterButtons = (k, link = null) => [
  [[`Copy size ${k.units}`, { copy: String(k.units) }], [`Copy stop ${k.stop}`, { copy: String(k.stop) }]],
  [[`Copy ${k.half > 0 ? "final target" : "take profit"} ${k.tp2}`, { copy: String(k.tp2) }]],
  ...k.half > 0 ? [[[`Copy third size ${k.half}`, { copy: String(k.half) }], [`Copy third price ${k.tp1}`, { copy: String(k.tp1) }]]] : [],
  ...link ? [[["Fill my ticket on Vest", { url: link }]]] : []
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
  const D0 = day2 * DAY4, G = BOARD.gap;
  if (!(a > 0)) return null;
  if (SHUT[dateOf(day2)] || EARLY[dateOf(day2)]) return { none: 1, gs: 0 };
  let prev = null;
  for (const b of m15) {
    if (b[0] >= D0) break;
    const d0 = F3(b[0] / DAY4), date = dateOf(d0), dow = new Date(d0 * 864e5).getUTCDay();
    if (tod4(b[0]) === 945 && dow >= 1 && dow <= 5 && !SHUT[date] && !EARLY[date]) prev = b;
  }
  if (!prev || F3(prev[0] / DAY4) < day2 - 5) return null;
  const first = m15.find((b) => b[0] === D0 + G.open), at = m1.findIndex((b) => b[0] === D0 + G.open);
  if (!first || at < 0) return null;
  const op = first[1], gap = op - prev[4], gs = Math.abs(gap) / a;
  if (gs < G.min) return { none: 1, gs };
  const d = gap > 0 ? -1 : 1, e = m1[at][1], tg = prev[4];
  if ((tg - e) * d <= G.far * a) return { none: 1, gs };
  const R = G.stop * a, s = e - d * R, c = cost / R, out = (end, x, g) => ({ d, e: q(e), s: q(s), tg: q(tg), gs, end, x: q(x), r: g - c });
  for (let k = at; k < m1.length; k++) {
    const [t, o, h, l] = m1[k];
    if (t >= D0 + G.end) return out("time", o, (o - e) * d / R);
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
  const rec = days[day2] || { fade: [], gap: null }, tot = paperTotals(days), L = [`NASDAQ scorecard, ${dayName(day2)} (paper only, no orders)`, ""];
  const done = (rec.fade || []).filter((x) => x.end);
  if (!done.length) L.push("Fade alert: no trade today.");
  for (const x of done) L.push(`Fade alert: ${x.d > 0 ? "LONG" : "SHORT"} at ${clock(x.t, diff)}, ${rText(fadeR(x))}. ${fadeHow(x)}.${x.two === 1 ? " Both feeds showed it." : x.two === 0 ? " Only Vest showed it." : ""}`);
  const g = rec.gap;
  L.push(g && !g.none && g.end ? `Opening gap test: ${g.d > 0 ? "LONG" : "SHORT"} at the open, ${rText(g.r)}. ${gapHow(g)}.` : "Opening gap test: no gap big enough today.");
  const part = (name, x) => x.n ? `${name} ${rText(x.r)} over ${x.n}${name === "fade" ? ` trade${x.n === 1 ? "" : "s"}` : ""}` : `${name}: none yet`;
  L.push("", `Since ${tot.first == null ? dayName(day2) : dayName(tot.first)}: ${part("fade", tot.fade)}. ${part("Gap test", tot.gap).replace(/^G/, "G")}.`);
  const T2 = twoTotals(Object.values(days).flatMap((d) => (d.fade || []).map((x) => ({ two: x.two, r: fadeR(x) }))));
  if (T2.both.n + T2.only.n) L.push(`Two-feed count: both feeds ${rText(T2.both.r)} over ${T2.both.n}, Vest only ${rText(T2.only.r)} over ${T2.only.n}. Judged at ${T2.need} trades.`);
  L.push("", done.length ? "Tap to put it in your app and log what you did:" : "Tap to put it in your app:", boardLink(days, day2));
  return L.join("\n");
}

// src/nqmom.js
var DAY5 = 1440;
var F4 = Math.floor;
var MOM = { look: 14, step: 30, open: 570, close: 960, cost: 6e-5, hard: 1, keep: 400, test: 0.055 };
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
  return { sg, days: days.length };
}
function momCheck(band, k, S, pos) {
  const g = band && band.sg[k];
  if (!(g > 0) || !(S.o > 0) || !(S.pc > 0)) return null;
  const up = Math.max(S.o, S.pc) * (1 + g), lo = Math.min(S.o, S.pc) * (1 - g);
  if (pos > 0) return S.c < Math.max(up, S.vw) ? "close" : null;
  if (pos < 0) return S.c > Math.min(lo, S.vw) ? "close" : null;
  return S.c > up ? "long" : S.c < lo ? "short" : null;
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
function momTally(log) {
  const n = log.length, sum2 = log.reduce((s, x) => s + x.r, 0);
  return { n, sum: sum2, avg: n ? sum2 / n : 0, wins: log.filter((x) => x.r > 0).length };
}
var rT = (r) => `${r >= 0 ? "+" : "-"}${Math.abs(r).toFixed(1)}R`;
function momText(log, day2, clock2) {
  const today = log.filter((x) => x.day === day2), T2 = momTally(log);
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

// bot/mompass.js
var DAY6 = 1440;
var F5 = Math.floor;
var wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function passMom({ now, mom, feed, send, note = () => {
}, pause = wait, practice = false, sent = () => 0 }) {
  const t = nyMin(now), day2 = F5(t / DAY6), m = t - day2 * DAY6, dow = new Date(t * 6e4).getUTCDay(), date = new Date(t * 6e4).toISOString().slice(0, 10), diff = t - (F5(now / 6e4) - 360);
  mom.log ||= [];
  if (dow === 0 || dow === 6 || SHUT[date] || EARLY[date]) return "closed";
  if (mom.day !== day2) Object.assign(mom, { day: day2, band: null, pos: null, chk: 0, o: 0, pc: 0, sent: 0, bad: 0 });
  const k = F5((m - MOM.open) / MOM.step) * MOM.step, slot = MOM.open + k, due = k >= MOM.step && k < MOM.close - MOM.open && m - slot <= 2 && mom.chk !== slot, over = m >= MOM.close;
  const say = async (ev) => {
    if (!practice) return;
    try {
      if (ev.k === "stop") return await send(trendStopText(ev.d, ev.stop, ev.r), true);
      const n = (mom.texts || 0) + 1;
      await send(trendText(ev, clock(t + 3, diff), trendLink(n, F5((sent() || now) / 1e3), ev.k)));
      mom.texts = n;
    } catch (e) {
      note(`trend practice text: ${String(e.message).slice(0, 80)}`);
    }
  };
  const close = (px, at, why) => {
    const p = mom.pos, r = momR(p, px);
    mom.log.push({ day: day2, t0: p.t, t1: at, d: p.d, e: p.e, x: px, r: Math.round(r * 1e3) / 1e3, why });
    if (mom.log.length > MOM.keep) mom.log.splice(0, mom.log.length - MOM.keep);
    mom.pos = null;
    note(`momentum paper: ${p.d > 0 ? "long" : "short"} closed (${why}) ${r.toFixed(2)}R`);
    return { d: p.d, stop: p.stop, r };
  };
  if (!mom.pos && !due) {
    if (over && mom.sent !== day2 && mom.log.some((x) => x.day === day2)) {
      await send(momText(mom.log, day2, (x) => clock(x, diff)) + (practice && mom.texts ? trendSync(mom.texts, F5((sent() || now) / 1e3)) : ""), true);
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
    if (h.hit) await say({ ...close(mom.pos.stop, h.at, "stop"), k: "stop" });
    else if (over) await say({ ...close(last[4], day2 * DAY6 + MOM.close, "day end"), k: "f", px: last[4] });
  }
  if (!due || over) return mom.pos ? "in a paper trade" : "flat";
  try {
    if (!mom.band) {
      const b = bandOf((await feed.bandBars(now)).filter((x) => x[0] + 9e5 <= now).map((x) => [nyMin(x[0]), ...x.slice(1)]), day2, (d) => !!(SHUT[d] || EARLY[d]));
      if (!b) {
        mom.band = "none";
        note("momentum: fewer than 14 full sessions of history, no paper trades today");
        return "no band today";
      }
      mom.band = b;
    }
    if (!(mom.o > 0) || !(mom.pc > 0)) {
      const q2 = (await feed.bars("15m")).map((x) => [nyMin(x[0]), ...x.slice(1)]), o = q2.find((x) => x[0] === day2 * DAY6 + MOM.open), pc = q2.filter((x) => x[0] < day2 * DAY6 && x[0] - F5(x[0] / DAY6) * DAY6 === MOM.close - 15).pop();
      if (!o || !pc || day2 * DAY6 - pc[0] > 5 * DAY6) throw new Error("today's open or the prior close is missing");
      mom.o = o[1];
      mom.pc = pc[4];
    }
    if (last[0] < t - 1) throw new Error("the last minute is missing");
    const S = { o: mom.o, pc: mom.pc, c: last[4], vw: bars.reduce((s, x) => s + (x[2] + x[3] + x[4]) / 3, 0) / bars.length }, px = await feed.price();
    mom.chk = slot;
    let act = momCheck(mom.band, k, S, mom.pos ? mom.pos.d : 0);
    let ended = null;
    if (act === "close") {
      ended = close(px, t, "band");
      act = momCheck(mom.band, k, S, 0);
    }
    if (act === "long" || act === "short") {
      const d = act === "long" ? 1 : -1, sd = mom.band.sg[MOM.close - MOM.open];
      mom.pos = { d, e: px, sd, stop: momStop(px, d, sd), t, seen: last[0] };
      note(`momentum paper: ${act} at ${Math.round(px)}, hard stop ${Math.round(mom.pos.stop)}`);
      await say({ k: ended ? "r" : "e", d, px, stop: mom.pos.stop, r: ended ? ended.r : null });
      return "paper " + act;
    }
    if (ended) await say({ ...ended, k: "x", px });
  } catch (e) {
    note(`momentum check: ${String(e.message).slice(0, 80)}`);
    mom.bad++;
    return "check skipped";
  }
  return mom.pos ? "in a paper trade" : "flat";
}

// bot/nqalert.js
var VEST2 = "https://api-gateway.hz.vestmarkets.com";
var SYM = "NDX-USD-PERP";
var DAY7 = 1440;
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
    })]), closed = (x, w) => x.filter((b) => b[0] + w * 6e4 <= now).map((b) => [nyMin(b[0]), ...b.slice(1)]).filter((b) => inSession(b[0]));
    return feedAgrees(s, closed(got.h1, 60), closed(got.m15, 15), a);
  } catch (e) {
    note(`two-feed: ${String(e.message).slice(0, 80)}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
async function pass({ now, state, feed, send, note = () => {
}, test = false, pause = wait2, mode = "half" }) {
  const t = nyMin(now), day2 = F6(t / DAY7), m = t - day2 * DAY7, dow = new Date(t * 6e4).getUTCDay(), date = new Date(t * 6e4).toISOString().slice(0, 10), diff = t - (F6(now / 6e4) - 360);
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
    const [h2, q2] = await Promise.all([feed.bars("1h"), feed.bars("15m")]), ny = (x) => [nyMin(x[0]), ...x.slice(1)], closed = (a2, w) => a2.filter((x) => x[0] + w * 6e4 <= now).map(ny).filter((x) => inSession(x[0]));
    return { h1: closed(h2, 60), m15: closed(q2, 15), form: q2.filter((x) => x[0] + 9e5 > now).map(ny)[0] || null };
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
  if (s && F6((s.t - 1) / DAY7) === day2 && s.t > day2 * DAY7 + NQA.w0) {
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
    if (p && p.t === d.form[0] + 15 && p.t > day2 * DAY7 + NQA.w0 && F6((p.t - 1) / DAY7) === day2) {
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
  const alive = (L) => [...X.levels, ...X.swept].some((x) => Math.round(x.L) === L), gone = state.heads.filter((L) => !alive(L) && !(state.down ||= []).includes(L));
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
  const t = nyMin(now), day2 = F6(t / DAY7), m = t - day2 * DAY7, dow = new Date(t * 6e4).getUTCDay(), date = new Date(t * 6e4).toISOString().slice(0, 10), diff = t - (F6(now / 6e4) - 360);
  if (state.day !== day2 || state.mode !== "simple") {
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, { mode: "simple", day: day2, plan: null, pre: null, tr: null, last: 0, noon: 0, bad: 0, took: 0 });
  }
  if (!test && (dow === 0 || dow === 6)) return "weekend";
  const shut = SHUT[date] || EARLY[date], tr = state.tr && !state.tr.end ? state.tr : null, more = m < FADE.w1, until = clock(day2 * DAY7 + FADE.w1, diff);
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
    return "in a trade";
  }
  const read = async () => {
    const [h, q2] = await Promise.all([feed.bars("1h"), feed.bars("15m")]), ny = (x) => [nyMin(x[0]), ...x.slice(1)], closed = (a2, w) => a2.filter((x) => x[0] + w * 6e4 <= now).map(ny).filter((x) => inSession(x[0]));
    return { h1: closed(h, 60), m15: closed(q2, 15), form: q2.filter((x) => x[0] + 9e5 > now).map(ny)[0] || null };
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
      const k = fadeTicket({ d: -1, wick: price + 0.5 * a, level: price + 0.3 * a, a }, price);
      await send("TEST of the entry text, there is NO trade now\n" + enterText(k, t, t + FADE.late, diff, vestLink(k, now, true)), false, enterButtons(k, vestLink(k, now, true)));
      return "test";
    }
    state.plan = p.kind;
    note(`plan: ${p.kind} (${X.levels.length} levels)`);
    await send(p.text);
    return "plan";
  }
  const s = X.signals.filter((x) => F6((x.t - 1) / DAY7) === day2).reduce((b, x) => !b || x.t > b.t ? x : b, null);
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
        const two = await askSecond(s, a, feed, now, note);
        note(`two-feed: ${two === 1 ? "both" : two === 0 ? "Vest only" : "not checked"}`);
        state.tr = { two, day: day2, t, d: k.d, entry: k.entry, stop: k.stop, R: k.R, tp1: k.tp1, tp2: k.tp2, units: k.units, risk: k.risk, half: 0, end: null };
        state.took++;
        await send(enterText(k, t, s.t + FADE.late, diff, vestLink(k, now), two), false, enterButtons(k, vestLink(k, now)));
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
  const t = nyMin(now), day2 = F6(t / DAY7), m = t - day2 * DAY7, dow = new Date(t * 6e4).getUTCDay(), date = new Date(t * 6e4).toISOString().slice(0, 10), diff = t - (F6(now / 6e4) - 360), G = BOARD.gap;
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
  if (rec.gap === null && m >= G.end + 1) {
    if (SHUT[date] || EARLY[date]) rec.gap = { none: 1, gs: 0 };
    else if (rec.tries >= G.tries) {
      rec.gap = { none: 1, gs: 0, err: 1 };
      note("gap test: candles missing, skipped today");
    } else {
      rec.tries++;
      try {
        const [q15, q1] = await Promise.all([feed.bars("15m"), feed.bars("1m")]), ny = (x) => [nyMin(x[0]), ...x.slice(1)], m15 = q15.filter((x) => x[0] + 9e5 <= now).map(ny), m1 = q1.filter((x) => x[0] + 6e4 <= now).map(ny);
        const a = state.a > 0 ? state.a : normal(m15.filter((x) => inSession(x[0])), day2 * DAY7 + G.open), g = gapDay({ m15, m1, a, day: day2 });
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
  if (process.argv[2] === "two") {
    const ny = (b, w) => b.filter((x) => x[0] + w * 6e4 <= now).map((x) => [nyMin(x[0]), ...x.slice(1)]).filter((x) => inSession(x[0])), [h, q2, two] = await Promise.all([live.bars("1h"), live.bars("15m"), live.second(now)]), V = [ny(h, 60), ny(q2, 15)], S2 = [ny(two.h1, 60), ny(two.m15, 15)], a = normal(S2[1]) || normal(V[1]);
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
    console.log(T2.n ? `Momentum on paper: ${T2.n} trades, ${T2.sum >= 0 ? "+" : "-"}${Math.abs(T2.sum).toFixed(1)}R, ${T2.wins} won, average ${T2.avg >= 0 ? "+" : "-"}${Math.abs(T2.avg).toFixed(2)}R a trade. The test averaged +${MOM.test.toFixed(2)}R.` : "No paper momentum trades yet. It checks every 30 minutes from 10:00 am to 3:30 pm New York.");
    return;
  }
  const send = async (text, silent = false, buttons = null) => {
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
  const before = JSON.stringify(state);
  let r;
  try {
    r = await (mode === "simple" ? passFade : pass)({ now, state, feed: live, send, note, mode, test: process.argv[2] === "test" });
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
      await passMom({ now, mom, feed: live, send, note, sent: () => Date.now(), practice: !existsSync("./nq-trend-off") });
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
  askSecond,
  boardPass,
  keyboard,
  live,
  pass,
  passFade,
  passMom
};
