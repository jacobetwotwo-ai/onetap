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
  const d = day(now), T = (m) => clock(F(now / DAY2) * DAY2 + m, diff);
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
  const kind = past.length || ok[0].dist <= NQA.near * a ? "trade" : "quiet", line = (x) => `${x.d < 0 ? "SHORT" : "LONG"} at ${n0(x.L)} (${n0(x.dist)} points ${x.d < 0 ? "up" : "down"}${x.after10 ? `, only after ${T(600)}` : ""})`;
  const up = ok.filter((x) => x.d < 0).slice(0, 3), dn = ok.filter((x) => x.d > 0).slice(0, 3);
  return { kind, levels: ok, text: `NASDAQ levels for today (${kind === "trade" ? "in play" : "long shot, price is far away"})
Vest NAS100-PERP is at ${n0(price)}

${past.map((x) => `Already past ${n0(x.L)}: ${x.d < 0 ? "SHORT" : "LONG"} if it closes back ${x.d < 0 ? "below" : "above"}
`).join("")}${[...up.sort((x, y) => y.L - x.L), ...dn.sort((x, y) => y.L - x.L)].map(line).join("\n")}

Don't put orders at these. Wait for price to go past a level and close back on a 15-minute candle, ${T(NQA.w0)} to ${T(NQA.w1)}. I'll text you when price reaches a level, then again with the entry if it sets up.` };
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

// bot/nqalert.js
var VEST = "https://api-gateway.hz.vestmarkets.com";
var SYM = "NDX-USD-PERP";
var DAY3 = 1440;
var F2 = Math.floor;
var wait = (ms) => new Promise((r) => setTimeout(r, ms));
var get = async (url, opt = {}) => {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(9e3) });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}`);
  return r.json();
};
var live = {
  bars: async (iv) => ((await get(`${VEST}/v2/klines?symbol=${SYM}&interval=${iv}&limit=1000`, { headers: { xrestservermm: "restserver0" } })).data || []).map((x) => [Number(x[0]), +x[1], +x[2], +x[3], +x[4]]).sort((a, b) => a[0] - b[0]),
  price: async () => {
    const t = ((await get(`${VEST}/v3/ticker/latest?symbols=${SYM}`, { headers: { xrestservermm: "restserver0" } })).tickers || [])[0];
    if (!t || t.status !== "TRADING" || !(+t.markPrice > 0)) throw new Error("Vest NASDAQ is not trading");
    return +t.markPrice;
  },
  normalBars: async (now) => (await get("https://api.hyperliquid.xyz/info", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "candleSnapshot", req: { coin: "xyz:XYZ100", interval: "15m", startTime: now - 18 * 864e5, endTime: now } }) })).map((x) => [x.t, +x.o, +x.h, +x.l, +x.c])
};
async function pass({ now, state, feed, send, note = () => {
}, test = false, pause = wait, mode = "half" }) {
  const t = nyMin(now), day2 = F2(t / DAY3), m = t - day2 * DAY3, dow = new Date(t * 6e4).getUTCDay(), date = new Date(t * 6e4).toISOString().slice(0, 10), diff = t - (F2(now / 6e4) - 360);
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
      state.trade = { day: day2, t: F2(t / 15) * 15 + 15, d: o.d, entry: o.entry, stop: o.stop, target: o.target, R: o.R, grade: "H" };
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
    const [h2, q] = await Promise.all([feed.bars("1h"), feed.bars("15m")]), ny = (x) => [nyMin(x[0]), ...x.slice(1)], closed = (a2, w) => a2.filter((x) => x[0] + w * 6e4 <= now).map(ny).filter((x) => inSession(x[0]));
    return { h1: closed(h2, 60), m15: closed(q, 15), form: q.filter((x) => x[0] + 9e5 > now).map(ny)[0] || null };
  };
  let d, price;
  try {
    d = await read();
    const want = F2(t / 15) * 15 - 15;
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
  if (s && F2((s.t - 1) / DAY3) === day2 && s.t > day2 * DAY3 + NQA.w0) {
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
    if (k.grade !== "PASS") state.trade = { day: day2, t: F2(t / 15) * 15 + 15, d: s.d, entry: k.entry, stop: k.stop, target: k.target, R: k.R, grade: k.grade };
    return "signal";
  }
  if (state.pre && t >= state.pre.t) {
    state.pre = null;
    await send(cancelText("The candle didn't close back past the level. Clear the order. I'm still watching."));
    if (m < NQA.w1) return "cancel";
  }
  if (mode === "half" && d.form && !state.pre && t % 15 >= 15 - NQA.half.warn && m < NQA.w1) {
    const p = walkLevels(d.h1, [...d.m15, d.form], { avg: () => a }).signals.pop();
    if (p && p.t === d.form[0] + 15 && p.t > day2 * DAY3 + NQA.w0 && F2((p.t - 1) / DAY3) === day2) {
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
async function main() {
  const env = Object.fromEntries((existsSync("./.env") ? readFileSync("./.env", "utf8") : "").split("\n").map((l) => l.match(/^(TELEGRAM_TOKEN|TELEGRAM_CHAT)=(.*)$/)).filter(Boolean).map((x) => [x[1], x[2].trim().replace(/^["']|["']$/g, "")]));
  const file = "./nq-state.json", state = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {}, now = Date.now(), mode = existsSync("./nq-entry") && readFileSync("./nq-entry", "utf8").trim() === "market" ? "market" : "half";
  const note = (x) => {
    console.log(x);
    appendFileSync("./nq-log.txt", `${new Date(now).toISOString()} ${x}
`);
  };
  const send = async (text, silent = false) => {
    if (!env.TELEGRAM_TOKEN || !env.TELEGRAM_CHAT) throw new Error("Telegram is not set up");
    for (let k = 0; ; k++) {
      try {
        const r2 = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_TOKEN}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT, text, disable_notification: silent }), signal: AbortSignal.timeout(9e3) });
        if (!r2.ok) throw new Error("Telegram said " + r2.status);
        return;
      } catch (e) {
        if (k >= 2) throw new Error(String(e.message).replace(env.TELEGRAM_TOKEN, "***"));
        await wait(2e3);
      }
    }
  };
  const before = JSON.stringify(state);
  let r;
  try {
    r = await pass({ now, state, feed: live, send, note, mode, test: process.argv[2] === "test" });
  } catch (e) {
    note("error: " + e.message);
    process.exitCode = 1;
    writeFileSync(file, before);
    return;
  }
  writeFileSync(file, JSON.stringify(state));
  console.log(r);
}
if (/nqalert\.mjs$/.test(process.argv[1] || "")) main();
export {
  live,
  pass
};
