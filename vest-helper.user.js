// ==UserScript==
// @name         Vest one-tap helper (NASDAQ alerts)
// @namespace    https://jacobetwotwo-ai.github.io/onetap/
// @version      1.4.3
// @description  Fills Vest's order ticket from your own alert link and shows which button to press. It never presses Buy or Sell.
// @match        https://next.vestmarkets.com/*
// @run-at       document-start
// @grant        none
// @updateURL    https://jacobetwotwo-ai.github.io/onetap/vest-helper.user.js
// @downloadURL  https://jacobetwotwo-ai.github.io/onetap/vest-helper.user.js
// ==/UserScript==
(() => {
  // src/vesthelper.js
  var VEST = { page: "https://next.vestmarkets.com/trade/NAS100-PERP", market: "NAS100-PERP", fresh: 3, wide: 768 };
  var tooNarrow = (w) => !(w >= VEST.wide);
  var num = (v) => typeof v === "string" && /^\d+(\.\d+)?$/.test(v) ? +v : NaN;
  function parseOpen(q2) {
    const p = Object.fromEntries(q2.split("&").map((x) => x.split("="))), d = p.d === "L" ? 1 : p.d === "S" ? -1 : 0;
    const T = { d, m: p.m, kind: p.k, u: num(p.u), sl: num(p.sl), e: num(p.e), tp: 0, h: 0, p1: 0, r: num(p.r), f: num(p.f), t: num(p.t), turn: p.c === "1", ret: p.n === "R", test: p.x === "1" };
    if (!d || !/^[A-Z0-9]{1,8}-PERP$/.test(T.m || "") || !["T", "M"].includes(T.kind) || ![T.u, T.sl, T.e, T.r, T.f, T.t].every((v) => v > 0) || T.f > 240 || T.r > 200) return null;
    const R = (T.e - T.sl) * d;
    return R > 0 && Math.abs(T.u * R - T.r) <= 0.1 * T.r ? T : null;
  }
  function parseLink(hash) {
    const o = /^#?vh=2&(.*)$/.exec(String(hash || ""));
    if (o) return parseOpen(o[1]);
    const m = /^#?vh=1&(.*)$/.exec(String(hash || ""));
    if (!m) return null;
    const p = Object.fromEntries(m[1].split("&").map((x) => x.split("="))), d = p.d === "L" ? 1 : p.d === "S" ? -1 : 0;
    const T = { d, m: VEST.market, kind: "F", f: VEST.fresh, u: num(p.u), sl: num(p.sl), tp: num(p.tp), h: num(p.h), p1: num(p.p1), r: num(p.r), t: num(p.t), test: p.x === "1" };
    if (!d || ![T.u, T.sl, T.tp, T.p1, T.r, T.t].every((v) => v > 0) || !(T.h >= 0)) return null;
    if (!(T.h < T.u) || !((T.p1 - T.sl) * d > 0 && (T.tp - T.p1) * d > 0)) return null;
    const fits = (k) => {
      const R = Math.abs(T.p1 - T.sl) / k;
      return Math.abs(T.u * R - T.r) <= 0.25 * T.r + 2 * R * 0.01;
    };
    if (!fits(2.5) && !fits(3)) return null;
    return T;
  }
  var linkAge = (T, nowMs) => Math.floor(nowMs / 6e4) - T.t;
  var isFresh = (T, nowMs) => {
    const a = linkAge(T, nowMs);
    return a >= -1 && a <= (T.f || VEST.fresh);
  };
  var doneKey = (T) => "vh-done-" + T.t + (T.kind && T.kind !== "F" ? "-" + T.m : "");
  var linkName = (T) => T.kind === "T" ? T.m === VEST.market ? T.ret ? "RETEST on NASDAQ" : "BREAKOUT on NASDAQ" : "TREND on QQQ" : T.kind === "M" ? "MENTOR " + T.m.replace("-PERP", "") : "NASDAQ";
  var money = (v) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function stopLoss(lines, d) {
    for (const x of lines) {
      const f = estLine(x, d);
      if (f && f.own === f.sign < 0) return f.usd;
    }
    return NaN;
  }
  function estLine(x, d) {
    const t = String(x.text || "").replace(/[\u2212\u2013]/g, "-"), m = /([+-])\s*\$\s*([\d,]+(?:\.\d+)?)|\$\s*([+-])\s*([\d,]+(?:\.\d+)?)/.exec(t);
    if (!m) return null;
    const w = /\b(long|short)\b/i.exec(t) || /-(long|short)$/.exec(x.id || ""), sd = w ? w[1].toLowerCase() === "long" ? 1 : -1 : d;
    return { sign: (m[1] || m[3]) === "-" ? -1 : 1, usd: parseFloat((m[2] || m[4]).replace(/,/g, "")), own: sd === d };
  }
  function titlePrice(title, market = VEST.market) {
    const m = /^\s*\$([\d,]+(?:\.\d+)?)\s*\|\s*([A-Z0-9-]+)/.exec(String(title || ""));
    return m && m[2] === market ? parseFloat(m[1].replace(/,/g, "")) : NaN;
  }
  function lossCheck(lines, T, title) {
    const near = (v) => Math.abs(v - T.r) <= (T.kind === "M" ? 0.52 : 0.35) * T.r, lost = stopLoss(lines, T.d);
    if (!isNaN(lost)) return [`Vest says the stop loses $${money(lost)} (alert: about $${T.r})`, near(lost)];
    if (lines.some((x) => estLine(x, T.d))) return ["Vest shows the stop on the wrong side", false];
    const px = titlePrice(title, T.m || VEST.market), calc = (px - T.sl) * T.d * T.u;
    if (!(px > 0)) return ["Vest shows no loss figure and no price", false];
    return [`Stop loses about $${money(Math.max(0, calc))} at Vest's price now (my sum, alert: about $${T.r})`, calc > 0 && near(calc)];
  }

  // helper/vest-helper.src.js
  var KEY = "vh-ticket";
  var q = (id) => document.querySelector(`[data-testid="${id}"]`);
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  var waitFor = async (fn, ms = 2e4) => {
    for (let t = 0; t < ms; t += 150) {
      const v = fn();
      if (v) return v;
      await sleep(150);
    }
    return null;
  };
  var isSubmit = (el) => /^submit/.test(el && el.getAttribute("data-testid") || "");
  function press(el) {
    if (!el || isSubmit(el)) throw new Error("the helper never presses an order button");
    for (const t of ["mousedown", "mouseup", "click"]) el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, button: 0 }));
  }
  function type(el, v) {
    if (!el) throw new Error("a field is missing");
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    el.focus();
    set.call(el, String(v));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  var state = (id) => {
    const e = q(id);
    return e ? e.getAttribute("data-state") : null;
  };
  var unitText = () => {
    const e = q("size-unit-select") || q("size-unit-toggle");
    return e ? e.innerText : "";
  };
  async function pickUnit(T) {
    await waitFor(() => q("size-unit-select") || q("size-unit-toggle"), 4e3);
    if (unitText().includes(T.m)) return;
    const tog = q("size-unit-toggle");
    if (tog) {
      press(tog);
      if (await waitFor(() => unitText().includes(T.m), 1500)) {
        await sleep(200);
        return;
      }
      throw new Error("the size unit didn't change to " + T.m);
    }
    const sel = q("size-unit-select");
    if (!sel) throw new Error("no size unit control");
    const key = (el, k) => el.dispatchEvent(new KeyboardEvent("keydown", { key: k, code: k, bubbles: true, cancelable: true }));
    sel.focus();
    key(sel, "ArrowDown");
    const o = await waitFor(() => q("size-unit-option-token"), 2e3);
    if (!o) throw new Error("the size unit menu didn't open");
    key(o, "Enter");
    if (!await waitFor(() => unitText().includes(T.m), 2e3)) throw new Error("the size unit didn't change to " + T.m);
    await sleep(200);
  }
  var val = (id) => {
    const e = q(id);
    return e ? parseFloat(String(e.value).replace(/,/g, "")) : NaN;
  };
  var same = (a, b) => Math.abs(a - b) < 1e-9;
  function needWide(T, step) {
    if (!tooNarrow(innerWidth)) return false;
    save(T, step);
    guard("X");
    panel("", `${T.test ? "TEST: " : ""}${linkName(T)} ${side(T.d)}`, [], "Unfold your phone and hold it sideways.", [["Close", () => {
      clearInterval(t);
      close();
    }]], "I fill the ticket as soon as the screen is wide enough. Keep it open until both orders are in.");
    const t = setInterval(() => {
      if (tooNarrow(innerWidth)) return;
      clearInterval(t);
      location.assign("/trade/" + T.m);
    }, 300);
    return true;
  }
  async function fillEntry(T) {
    if (!await waitFor(() => q("size-input") && q("ordertype-tab-market"))) throw new Error("Vest's order ticket didn't load");
    if (state("ordertype-tab-market") !== "active") {
      press(q("ordertype-tab-market"));
      await sleep(400);
    }
    await pickUnit(T);
    if (state("reduce-only-checkbox") === "checked") {
      press(q("reduce-only-checkbox"));
      await sleep(200);
    }
    type(q("size-input"), T.u);
    await sleep(250);
    if (state("tpsl-toggle") !== "checked") {
      press(q("tpsl-toggle"));
    }
    if (!await waitFor(() => q("tpsl-input-tp") && q("tpsl-input-sl"), 3e3)) throw new Error("the TP/SL fields didn't open");
    if (state("tpsl-unit-price") !== "active") {
      press(q("tpsl-unit-price"));
      await sleep(300);
    }
    if (state("tpsl-limit-switch") === "checked") {
      press(q("tpsl-limit-switch"));
      await sleep(200);
    }
    type(q("tpsl-input-tp"), T.tp > 0 ? T.tp : "");
    await sleep(200);
    type(q("tpsl-input-sl"), T.sl);
    await sleep(500);
    document.activeElement && document.activeElement.blur();
    await sleep(300);
    const est = () => [...document.querySelectorAll('[data-testid^="tpsl-est-sl"]')].map((e) => ({ id: e.dataset.testid, text: e.innerText || e.textContent }));
    await waitFor(() => !isNaN(stopLoss(est(), T.d)), 2e3);
    return [
      ["Market order on " + T.m, state("ordertype-tab-market") === "active" && location.pathname.endsWith("/" + T.m)],
      [`Size ${T.u} ${T.m}`, same(val("size-input"), T.u) && unitText().includes(T.m)],
      [`Stop loss ${money(T.sl)}`, same(val("tpsl-input-sl"), T.sl)],
      T.tp > 0 ? [`${T.h > 0 ? "Final target" : "Take profit"} ${money(T.tp)}`, same(val("tpsl-input-tp"), T.tp)] : ["No take profit", q("tpsl-input-tp").value === ""],
      lossCheck(est(), T, document.title)
    ];
  }
  async function fillHalf(T) {
    if (!await waitFor(() => q("ordertype-tab-limit"))) throw new Error("Vest's order ticket didn't load");
    if (state("ordertype-tab-limit") !== "active") press(q("ordertype-tab-limit"));
    if (!await waitFor(() => q("price-input"), 3e3)) throw new Error("the limit price field didn't open");
    await pickUnit(T);
    if (state("tpsl-toggle") === "checked") {
      press(q("tpsl-toggle"));
      await sleep(300);
    }
    type(q("price-input"), T.p1);
    await sleep(200);
    type(q("size-input"), T.h);
    await sleep(300);
    const ro = q("reduce-only-checkbox");
    if (ro && state("reduce-only-checkbox") !== "checked" && !ro.disabled) {
      press(ro);
      await sleep(300);
    }
    document.activeElement && document.activeElement.blur();
    await sleep(300);
    return [
      ["Limit order on " + T.m, state("ordertype-tab-limit") === "active"],
      [`Price ${money(T.p1)}`, same(val("price-input"), T.p1)],
      [`Size ${T.h} ${T.m} (a third)`, same(val("size-input"), T.h)],
      ["Reduce Only is ticked", state("reduce-only-checkbox") === "checked"],
      ["No TP/SL on this one", state("tpsl-toggle") !== "checked"]
    ];
  }
  var CSS = `#vh-box{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:2147483647;width:440px;max-width:94vw;background:#0d1117;color:#f2f4f8;border:3px solid #d4af37;border-radius:14px;padding:14px 16px;font:15px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.6)}
#vh-box.bad{border-color:#ff4d5e}#vh-box.good{border-color:#3ddc84}#vh-box h1{font-size:18px;margin:0 0 6px;font-weight:700}#vh-box .do{font-size:17px;font-weight:700;margin:10px 0 8px}
#vh-box .row{display:flex;gap:8px;align-items:baseline}#vh-box .ok{color:#3ddc84;font-weight:700;min-width:52px}#vh-box .no{color:#ff4d5e;font-weight:700;min-width:52px}
#vh-box button{font:inherit;font-weight:600;padding:8px 12px;border-radius:9px;border:1px solid #3a4150;background:#1c2330;color:#f2f4f8;cursor:pointer;margin:6px 8px 0 0}#vh-box button.main{background:#2a56f5;border-color:#2a56f5}
#vh-box small{color:#9aa4b2;display:block;margin-top:8px}
@media (max-width:1250px){#vh-box{left:10px;transform:none;max-width:calc(100vw - 340px);max-height:calc(100vh - 50px);overflow:auto;box-sizing:border-box}}@media (max-width:767px){#vh-box{right:10px;width:auto;max-width:none}}
body[data-vh="L"] [data-testid="submit-short"],body[data-vh="S"] [data-testid="submit-long"],body[data-vh="X"] [data-testid^="submit-"]{opacity:.15!important;pointer-events:none!important}
body[data-vh="L"] [data-testid="submit-long"],body[data-vh="S"] [data-testid="submit-short"]{outline:4px solid #d4af37!important;outline-offset:3px!important}`;
  function panel(cls, title, rows, todo, buttons, note) {
    let b = document.getElementById("vh-box");
    if (!b) {
      const s = document.createElement("style");
      s.textContent = CSS;
      document.head.appendChild(s);
      b = document.createElement("div");
      b.id = "vh-box";
      document.body.appendChild(b);
    }
    b.className = cls;
    b.textContent = "";
    const add = (tag, text, c) => {
      const e = document.createElement(tag);
      e.textContent = text;
      if (c) e.className = c;
      b.appendChild(e);
      return e;
    };
    add("h1", title);
    for (const [label, ok] of rows) {
      const r = add("div", "", "row");
      const m = document.createElement("span");
      m.className = ok ? "ok" : "no";
      m.textContent = ok ? "OK" : "CHECK";
      r.appendChild(m);
      r.appendChild(document.createTextNode(label));
    }
    if (todo) add("div", todo, "do");
    for (const [label, fn, main] of buttons) {
      const e = add("button", label, main ? "main" : "");
      e.addEventListener("click", fn);
    }
    if (note) add("small", note);
    add("small", "Helper " + (true ? "1.4.3" : "test"));
  }
  var guard = (v) => {
    if (v) document.body.setAttribute("data-vh", v);
    else document.body.removeAttribute("data-vh");
  };
  var close = () => {
    guard(null);
    sessionStorage.removeItem(KEY);
    const b = document.getElementById("vh-box");
    if (b) b.remove();
  };
  var side = (d) => d > 0 ? "LONG" : "SHORT";
  var btn = (d) => d > 0 ? "Buy/Long" : "Sell/Short";
  var save = (T, step) => sessionStorage.setItem(KEY, JSON.stringify({ T, step }));
  var loggedOut = () => [...document.querySelectorAll("button")].some((x) => x.innerText.trim() === "Log In");
  async function stepOne(T) {
    const head = `${T.test ? "TEST: " : ""}${linkName(T)} ${side(T.d)}${T.h > 0 ? ", step 1 of 2" : ""}`;
    if (!T.test && !isFresh(T, Date.now()) && !localStorage.getItem(doneKey(T))) {
      guard("X");
      return panel("bad", "This alert is too old", [], `It was sent ${linkAge(T, Date.now())} minutes ago. Skip this trade.`, [["Close", close]]);
    }
    if (needWide(T, 1)) return;
    if (!location.pathname.endsWith("/" + T.m)) return panel("bad", head, [], `This isn't the ${T.m} page. Click the link in Telegram again.`, [["Close", close]]);
    if (!T.test && localStorage.getItem(doneKey(T))) return stepOneDone(T);
    if (T.turn && !T.closed) {
      guard("X");
      return panel("", head, [], `First, close your QQQ ${side(-T.d).toLowerCase()} at market and cancel its stop.`, [["It's closed, or I wasn't in. Fill the ticket", () => stepOne({ ...T, closed: true }), true], ["Close", close]], "Filling before that would only shrink the old trade.");
    }
    panel("", head, [], "Filling the ticket...", []);
    let rows;
    try {
      rows = await fillEntry(T);
    } catch (e) {
      guard("X");
      return panel("bad", head, [], `I couldn't fill the ticket (${e.message}). Type it in from Telegram, or skip it.`, [["Close", close]]);
    }
    const good = rows.every((r) => r[1]), out = loggedOut();
    if (T.test) {
      guard("X");
      return panel(good ? "good" : "bad", head, rows, good ? "This is a test. Both order buttons are blocked. Nothing to press." : "Something didn't fill. Tell Claude which line says CHECK.", [["Close", close]], "A real alert looks the same, with one button lit up.");
    }
    guard(good && !out ? T.d > 0 ? "L" : "S" : "X");
    save(T, 1);
    panel(good && !out ? "good" : "bad", head, rows, out ? "Log in to Vest, then click the link in Telegram again." : good ? `Check the account at the top, then press ${btn(T.d)}.` : "A line says CHECK. Fix it by hand from Telegram, or skip this trade.", good && !out ? T.h > 0 ? [["I pressed it. Next: third-off order", () => stepOneDone(T), true], ["Close", close]] : [["I pressed it. Done", () => {
      localStorage.setItem(doneKey(T), "1");
      close();
    }, true], ["Close", close]] : [["Close", close]], T.h > 0 ? "The stop and the final target go in with this order." : T.tp > 0 ? "The stop and the take profit go in with this order. Nothing else to place." : "The stop goes in with this order. There's no target: hold it until I text you to close.");
  }
  function stepOneDone(T) {
    if (!(T.h > 0)) {
      guard("X");
      return panel("", `${linkName(T)} ${side(T.d)}`, [], "You already marked this order as placed. Check Positions shows your trade. Nothing else to place.", [["Close", close]]);
    }
    localStorage.setItem(doneKey(T), "1");
    save(T, 2);
    guard("X");
    panel("", `${linkName(T)} ${side(T.d)}, step 2 of 2`, [], "First check Positions shows your trade. Then:", [["Fill the third-off order", () => stepTwo(T), true], ["Close", close]], `It will be a limit to ${T.d > 0 ? "sell" : "buy"} ${T.h} at ${money(T.p1)}, reduce only.`);
  }
  async function stepTwo(T) {
    if (needWide(T, 2)) return;
    const head = `${linkName(T)} ${side(T.d)}, step 2 of 2`;
    panel("", head, [], "Filling the third-off order...", []);
    let rows;
    try {
      rows = await fillHalf(T);
    } catch (e) {
      guard("X");
      return panel("bad", head, [], `I couldn't fill it (${e.message}). Place it by hand: limit ${T.d > 0 ? "sell" : "buy"} ${T.h} at ${money(T.p1)}, reduce only.`, [["Close", close]]);
    }
    const good = rows.every((r) => r[1]), ro = q("reduce-only-checkbox"), noPos = !good && ro && ro.disabled;
    guard(good ? T.d > 0 ? "S" : "L" : "X");
    panel(good ? "good" : "bad", head, rows, good ? `Press ${btn(-T.d)} to place it.` : noPos ? "Vest won't let me tick Reduce Only. That usually means it shows no open position yet. Check Positions, then try again." : "A line says CHECK. Fix it by hand before you press anything.", good ? [["Done", close, true]] : [["Try again", () => stepTwo(T), true], ["Close", close]], "After this, the only job left is moving the stop when I text A THIRD IS OFF.");
  }
  document.addEventListener("click", (e) => {
    const b = e.target && e.target.closest && e.target.closest('[data-testid^="submit-"]');
    if (!b) return;
    try {
      const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (s && s.step === 1 && !s.T.test) setTimeout(() => stepOneDone(s.T), 1500);
    } catch {
    }
  }, true);
  (async function start() {
    const T = parseLink(location.hash);
    if (location.hash.startsWith("#vh=")) history.replaceState(null, "", location.pathname + location.search);
    let s = null;
    try {
      s = JSON.parse(sessionStorage.getItem(KEY) || "null");
    } catch {
    }
    if (!T && !s) return;
    await waitFor(() => document.body && document.head);
    if (T) return stepOne(T);
    if (s.step === 2) return stepOneDone(s.T);
    return stepOne(s.T);
  })();
})();
