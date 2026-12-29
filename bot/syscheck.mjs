// Weekly systems check (Dec 28, 2026). Read-only: it downloads public files from the app's repo and compares them
// with the rules written in the Trading coach project. No keys, no orders, no wallet addresses printed.
// usage: node syscheck.mjs rules.json        prints "PROBLEM: ..." and "ok: ..." lines, exit code 1 when a problem was found
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

var RAW = process.env.SYSCHECK_RAW || "https://raw.githubusercontent.com/jacobetwotwo-ai/onetap/main/";
var bad = [], ok = [];
var get = async (f) => {
  if (process.env.SYSCHECK_DIR) return readFileSync(join(process.env.SYSCHECK_DIR, f), "utf8");
  const r = await fetch(RAW + f + "?x=" + Date.now(), { signal: AbortSignal.timeout(3e4) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return await r.text();
};
// pull "name = { ... }" out of the bundle and read its numbers
function obj(src, name) {
  const i = src.indexOf(`var ${name} = {`);
  if (i < 0) return null;
  let d = 0, j = src.indexOf("{", i);
  for (let k = j; k < src.length; k++) {
    if (src[k] === "{") d++;
    else if (src[k] === "}" && --d === 0) {
      try {
        return Function(`"use strict"; return (${src.slice(j, k + 1)});`)();
      } catch {
        return null;
      }
    }
  }
  return null;
}
var same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
var pick = (o, keys) => o ? Object.fromEntries(keys.map((k) => [k, o[k]])) : null;
function syntax(name, text, dir) {
  const f = join(dir, name.replace(/\//g, "_"));
  writeFileSync(f, text);
  try {
    execFileSync(process.execPath, ["--check", f], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}
function checkCode(rules, files, dir) {
  const a = files["bot/nqalert.mjs"];
  if (!a) return bad.push("the alert code could not be read from the repo");
  for (const f of ["bot/nqalert.mjs", "bot/auditrun.mjs", "bot/ideadesk.mjs", "bot/syscheck.mjs"]) {
    if (!files[f]) bad.push(`${f} is missing from the repo`);
    else if (!syntax(f, files[f], dir)) bad.push(`${f} in the repo does not parse (a broken upload)`);
  }
  const BRK = obj(a, "BRK"), TREND2 = obj(a, "TREND2"), MG = obj(a, "MG"), RET = obj(a, "RET");
  const pairs = [
    ["breakout size", rules.breakout, BRK && pick(BRK.two, ["small", "big", "from"])],
    ["breakout rule", rules.breakoutRule, pick(BRK, Object.keys(rules.breakoutRule || {}))],
    ["retest size", rules.retest, RET && pick(RET.two, ["small", "big", "from"])],
    ["retest rule", rules.retestRule, pick(RET, Object.keys(rules.retestRule || {}))],
    ["Trend size", rules.trend, pick(TREND2, ["small", "big", "from"])],
    ["mentor size at half", rules.mentor && rules.mentor.half, MG && pick(MG.half, ["small", "big", "from"])],
    ["mentor size at full", rules.mentor && rules.mentor.full, MG && pick(MG.full, ["small", "big", "from"])],
    ["mentor size gate", rules.mentor && rules.mentor.gate, pick(MG, ["n", "up", "cap"])]
  ];
  let agree = 0;
  for (const [what, want, got] of pairs) {
    if (!want) continue;
    if (!got) bad.push(`${what}: not found in the alert code`);
    else if (!same(want, got)) bad.push(`${what}: the plan says ${JSON.stringify(want)}, the alert code says ${JSON.stringify(got)}`);
    else agree++;
  }
  if (agree) ok.push(`Sizes and rules in the alert code match the plan (${agree} checks)`);
  const s = files["bot/nq-setup.sh"] || "";
  (s.includes("nq-watch.timer") && s.includes("nq-beat") ? ok : bad).push(s.includes("nq-watch.timer") && s.includes("nq-beat") ? "The server setup still installs the watchdog" : "the server setup no longer installs the watchdog");
  const au = files["bot/auditrun.mjs"] || "", FWD = obj(au, "FWD"), BAR = obj(au, "BAR");
  if (rules.audit) {
    const got = FWD && BAR ? { ...pick(FWD, ["readyN", "readyAvg", "readyWin", "benchN", "benchAvg", "coldN", "coldSum"]), max: Number((au.match(/var MAX = (\d+)/) || [])[1]) } : null;
    if (!got) bad.push("mentor audit rules: not found in the runner");
    else if (!same(rules.audit, got)) bad.push(`mentor audit rules: the rule book says ${JSON.stringify(rules.audit)}, the runner says ${JSON.stringify(got)}`);
    else ok.push("Mentor audit rules match the rule book");
  }
}
function checkList(text, now) {
  let j;
  try {
    j = JSON.parse(text);
  } catch {
    return bad.push("mentors.json is not valid JSON: the server falls back to its built-in list");
  }
  const M = j.mentors, W = j.watch || [], before = bad.length;
  if (!Array.isArray(M) || !M.length) return bad.push("mentors.json has no mentors");
  const okRow = (m) => m && /^0x[0-9a-fA-F]{40}$/.test(m.addr || "") && /^[A-Z0-9]{2,6}$/.test(m.tag || "") && typeof m.name === "string" && m.name.length <= 32;
  const broken = M.filter((m) => !okRow(m)).length;
  if (broken) bad.push(`${broken} mentor row${broken > 1 ? "s" : ""} the server would drop (bad tag, name or address)`);
  if (new Set(M.map((m) => m.tag)).size !== M.length) bad.push("two mentors share a tag: the server refuses the whole list");
  if (new Set(M.map((m) => String(m.addr).toLowerCase())).size !== M.length) bad.push("the same trader is listed twice as a mentor");
  if (M.length > 8) bad.push(`${M.length} mentors, the cap is 8`);
  if (W.length > 12) bad.push(`${W.length} on watch, the cap is 12`);
  const both = W.filter((w) => M.some((m) => String(m.addr).toLowerCase() === String(w.addr).toLowerCase())).length;
  if (both) bad.push(`${both} trader${both > 1 ? "s are" : " is"} both copied and on watch`);
  const age = (now - Date.parse(j.updated)) / 864e5;
  if (!(age <= 8)) bad.push(`the mentor list was last audited ${Number.isFinite(age) ? Math.round(age) + " days ago" : "at an unknown time"}: the Sunday audit did not land`);
  const leaving = M.filter((m) => m.leaving).map((m) => m.name), warned = M.filter((m) => m.fails).map((m) => m.name);
  const fw = M.filter((m) => m.fwd && m.fwd.n).map((m) => `${m.name} ${m.fwd.n} at ${m.fwd.avg >= 0 ? "+" : ""}${m.fwd.avg}R`);
  if (bad.length === before) ok.push(`Mentor list: ${M.length} copied, ${W.length} on watch, audited ${Math.max(0, Math.round(age))} days ago${j.rules ? `, rules v${j.rules}` : ", still on the old rules (v1)"}`);
  if (leaving.length) ok.push(`Leaving after one more week: ${leaving.join(", ")}`);
  if (warned.length) ok.push(`On a first warning: ${warned.join(", ")}`);
  if (fw.length) ok.push(`Forward records: ${fw.join(", ")}`);
}

var rules = JSON.parse(readFileSync(process.argv[2], "utf8")), files = {}, dir = mkdtempSync(join(tmpdir(), "syscheck-"));
for (const f of ["bot/nqalert.mjs", "bot/auditrun.mjs", "bot/ideadesk.mjs", "bot/syscheck.mjs", "bot/nq-setup.sh", "mentors.json"]) {
  try {
    files[f] = await get(f);
  } catch (e) {
    if (f === "mentors.json") bad.push("mentors.json could not be read from the repo");
  }
}
checkCode(rules, files, dir);
if (files["mentors.json"]) checkList(files["mentors.json"], Number(process.env.SYSCHECK_NOW) || Date.now());
console.log([...bad.map((x) => "PROBLEM: " + x), ...ok.map((x) => "ok: " + x)].join("\n"));
process.exitCode = bad.length ? 1 : 0;
