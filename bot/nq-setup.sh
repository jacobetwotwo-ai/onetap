#!/usr/bin/env bash
# NASDAQ level alerts on Telegram: installs or updates them. Reads public prices only; no trading key.
#   nq test   send today's picture now     nq log   what it did     nq off / nq on   pause or resume     nq update
#   nq board  print the latest scorecard and its link (paper results only; sends nothing)
#   nq mom    print the paper momentum tally (paper only; sends nothing)
#   nq trend on | practice | off   live trend texts (he places the orders), texts marked practice, or only the paper log and its one quiet text
#   nq break  print the breakout tally and today's levels     nq break on | off | test
#   nq retest print the retest tally     nq retest on | off | test
#   nq fade live | paper   the fade sends texts only when live (paper since Dec 28)
#   nq mentors [on | off | test | run]   mentor stock and index alerts for Vest (texts only). Plain "nq mentors" prints what is open and the paper score
#   nq two    print the last days' signals on both price feeds (sends nothing)
#   nq score  real Hyperliquid NASDAQ trades against the plan (prints only; a Saturday run texts only on drift)
#   nq doctor   full health check, printed (sends nothing)     nq watch   what the watchdog sees now     nq watch test   send a test text
#   A watchdog runs every 10 minutes and texts when a timer stopped, runs keep failing, a check fails, or this server runs older code than the repo
#   nq entry simple   15m, 1H and 4H levels, market entry, a third off at 1.5R, stop to entry there, the rest at 8R (since Dec 26)
#   nq entry half     4H levels, limit at half the wick     nq entry market   4H levels, market order at the close
set -euo pipefail
cd /opt/manager
curl -fsSL "https://jacobetwotwo-ai.github.io/onetap/bot/nqalert.mjs?v=$(date +%s)" -o nqalert.new.mjs || true
if [ -s nqalert.new.mjs ] && grep -q "NASDAQ" nqalert.new.mjs && /usr/bin/node --check nqalert.new.mjs 2>/dev/null; then mv nqalert.new.mjs nqalert.mjs
else echo "New alert code NOT installed (download failed or the file is broken). The old code keeps running."; rm -f nqalert.new.mjs; fi
rm -f nqalert.new
curl -fsSL "https://jacobetwotwo-ai.github.io/onetap/bot/nqscore.mjs?v=$(date +%s)" -o nqscore.new.mjs || true
if [ -s nqscore.new.mjs ] && grep -q "NASDAQ" nqscore.new.mjs && /usr/bin/node --check nqscore.new.mjs 2>/dev/null; then mv nqscore.new.mjs nqscore.mjs; else rm -f nqscore.new.mjs; echo "Weekly score code NOT installed."; fi
cat > /etc/systemd/system/nq-score.service <<'EOF'
[Unit]
Description=Weekly check of real NASDAQ trades against the plan (reads only, never trades)
[Service]
Type=oneshot
WorkingDirectory=/opt/manager
ExecStart=/usr/bin/node /opt/manager/nqscore.mjs
TimeoutStartSec=600
EOF
cat > /etc/systemd/system/nq-score.timer <<'EOF'
[Unit]
Description=Saturdays
[Timer]
OnCalendar=Sat *-*-* 11:17:00 America/New_York
Persistent=true
[Install]
WantedBy=timers.target
EOF
# The trade managers: a run that hangs is stopped after 5 minutes so the next one can start, and each clean run leaves a time stamp for the watchdog.
for x in trade-manager:/opt/manager trade-manager-gf:/opt/manager-gf; do
  u=${x%%:*}; d=${x#*:}
  if [ -f "/etc/systemd/system/$u.service" ] && [ -d "$d" ]; then
    mkdir -p "/etc/systemd/system/$u.service.d"
    printf '[Service]\nTimeoutStartSec=300\nExecStartPost=/usr/bin/touch %s/tm-beat\n' "$d" > "/etc/systemd/system/$u.service.d/limits.conf"
    touch "$d/tm-beat"
  fi
done
[ -f .nq-simple ] || { echo simple > nq-entry; touch .nq-simple; }  # one-time switch to the simple rules; nq entry half goes back
cat > /etc/systemd/system/nq-alert.service <<'EOF'
[Unit]
Description=NASDAQ level alerts (Telegram only, never trades)
[Service]
Type=oneshot
WorkingDirectory=/opt/manager
ExecStart=/usr/bin/node /opt/manager/nqalert.mjs
ExecStartPost=/usr/bin/touch /opt/manager/nq-beat
TimeoutStartSec=55
EOF
cat > /etc/systemd/system/nq-alert.timer <<'EOF'
[Unit]
Description=Every minute on weekdays, 7 am to 5 pm New York (alerts in the morning or while a trade is open; paper momentum checks every 30 minutes to 4 pm)
[Timer]
OnCalendar=Mon..Fri *-*-* 07..16:*:05 America/New_York
AccuracySec=1s
[Install]
WantedBy=timers.target
EOF
cat > /etc/systemd/system/nq-mentors.service <<'EOF'
[Unit]
Description=Mentor stock and index alerts for Vest (Telegram only, never trades)
[Service]
Type=oneshot
WorkingDirectory=/opt/manager
ExecStart=/usr/bin/node /opt/manager/nqalert.mjs mentors
ExecStartPost=/usr/bin/touch /opt/manager/nq-mentors-beat
TimeoutStartSec=100
EOF
cat > /etc/systemd/system/nq-mentors.timer <<'EOF'
[Unit]
Description=Every 2 minutes, day and night (it stops by itself while Vest is closed for the weekend)
[Timer]
OnCalendar=*-*-* *:0/2:35
AccuracySec=1s
[Install]
WantedBy=timers.target
EOF
cat > /etc/systemd/system/nq-watch.service <<'EOF'
[Unit]
Description=Watchdog for the alert server (Telegram only, never trades)
[Service]
Type=oneshot
ExecStart=/usr/local/bin/nq-watch
TimeoutStartSec=150
EOF
cat > /etc/systemd/system/nq-watch.timer <<'EOF'
[Unit]
Description=Every 10 minutes, day and night
[Timer]
OnCalendar=*-*-* *:3/10:50
AccuracySec=1s
[Install]
WantedBy=timers.target
EOF
cat > /usr/local/bin/nq-watch <<'EOF'
#!/usr/bin/env bash
# Watchdog for the alert server. Looks at timers, file ages, disk and the alert code's own check, and texts on Telegram
# when the same problem shows on two runs in a row (numbers in the wording are ignored when comparing). Texts again after a day if it is still there, and once when it clears.
# It reads no trading key and places nothing.   nq-watch show: print only   nq-watch test: send a test text
D="${NQ_DIR:-/opt/manager}"; cd "$D" || exit 0
now=$(date +%s); P=""; NL=$'\n'
add() { P="${P}${P:+$NL}- $1"; }
age() { if [ -f "$1" ]; then echo $(( (now - $(stat -c %Y "$1")) / 60 )); else echo 99999; fi; }
long() { if [ "$1" -gt 9999 ]; then echo "a long time"; else echo "$1 minutes"; fi; }
say() {
  local tok chat
  tok=$(sed -n 's/^TELEGRAM_TOKEN=//p' .env 2>/dev/null | head -1 | tr -d "\"'\r "); chat=$(sed -n 's/^TELEGRAM_CHAT=//p' .env 2>/dev/null | head -1 | tr -d "\"'\r ")
  [ -n "$tok" ] && [ -n "$chat" ] || return 1
  printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$tok" | curl -fsS -m 20 -K - --data-urlencode "chat_id=${chat}" --data-urlencode "text=$1" >/dev/null 2>&1
}
if [ "${1:-}" = test ]; then if say "SERVER CHECK: test. This is what a watchdog text looks like. Nothing is wrong."; then echo "test sent"; else echo "could not send"; fi; exit 0; fi
ny=$(TZ=America/New_York date +%u%H%M); dow=${ny:0:1}; hm=$((10#${ny:1}))
insession=0; if [ "$dow" -le 5 ] && [ "$hm" -ge 715 ] && [ "$hm" -le 1655 ]; then insession=1; fi
if [ ! -f nq-off ]; then
  systemctl is-active --quiet nq-alert.timer || add "the NASDAQ alert timer is stopped"
  if [ "$insession" = 1 ]; then a=$(age nq-beat); if [ "$a" -gt 12 ]; then add "NASDAQ alerts (retest, breakout, Trend) have not had a clean run for $(long "$a")"; fi; fi
fi
systemctl is-active --quiet nq-mentors.timer || add "the mentor alert timer is stopped"
a=$(age nq-mentors-beat); if [ "$a" -gt 16 ]; then add "mentor alerts have not had a clean run for $(long "$a")"; fi
if systemctl is-enabled --quiet trade-manager.timer 2>/dev/null; then systemctl is-active --quiet trade-manager.timer || add "the trade manager timer is stopped"; a=$(age tm-beat); if [ "$a" -gt 10 ]; then add "the trade manager has not had a clean run for $(long "$a"). Check open trades by hand"; fi; fi
if systemctl is-enabled --quiet trade-manager-gf.timer 2>/dev/null; then systemctl is-active --quiet trade-manager-gf.timer || add "her trade manager timer is stopped"; a=$(age /opt/manager-gf/tm-beat); if [ "$a" -gt 10 ]; then add "her trade manager has not had a clean run for $(long "$a"). Check her open trades by hand"; fi; fi
if systemctl is-enabled --quiet ftmo.timer 2>/dev/null && [ "$insession" = 1 ] && [ "$hm" -ge 920 ]; then a=$(age /var/lib/ftmo/beat); if [ "$a" -gt 12 ]; then add "the FTMO bot has not had a clean run for $(long "$a")"; fi; fi
if systemctl is-enabled --quiet propr.timer 2>/dev/null && [ "$insession" = 1 ] && [ "$hm" -ge 920 ]; then a=$(age /var/lib/propr/beat); if [ "$a" -gt 12 ]; then add "the Propr bot has not had a clean run for $(long "$a")"; fi; fi
use=$(df --output=pcent "$D" 2>/dev/null | tail -1 | tr -dc 0-9); if [ -n "$use" ] && [ "$use" -ge 92 ]; then add "the disk is ${use}% full"; fi
if [ "$insession" = 1 ] && [ -f nqalert.mjs ]; then
  out=$(timeout 90 /usr/bin/node nqalert.mjs doctor 2>/dev/null)
  while IFS= read -r l; do case "$l" in PROBLEM:*) add "${l#PROBLEM: }" ;; esac; done <<< "$out"
fi
if [ "$(( (now / 600) % 6 ))" = 0 ] || [ "${1:-}" = show ]; then
  if curl -fsSL -m 30 "https://raw.githubusercontent.com/jacobetwotwo-ai/onetap/main/bot/nqalert.mjs?x=${now}" -o .nq-repo.tmp 2>/dev/null && grep -q "NASDAQ" .nq-repo.tmp; then
    if [ "$(sha256sum < .nq-repo.tmp)" = "$(sha256sum < nqalert.mjs)" ]; then rm -f nq-drift; elif [ ! -f nq-drift ]; then echo "$now" > nq-drift; fi
  fi
  rm -f .nq-repo.tmp
fi
if [ -f nq-drift ]; then d=$(( (now - $(cat nq-drift 2>/dev/null || echo "$now")) / 60 )); if [ "$d" -ge 90 ]; then add "this server runs older alert code than the repo (for $((d / 60)) hours). Fix: nq update"; fi; fi
if [ "${1:-}" = show ]; then if [ -n "$P" ]; then printf 'Watchdog sees:\n%s\n' "$P"; else echo "Watchdog: all clear."; fi; exit 0; fi
key=$(printf '%s' "$P" | tr -d '0-9'); seen=$(cat nq-watch-seen 2>/dev/null || true); sent=$(sed 1d nq-watch-sent 2>/dev/null || true); at=$(head -1 nq-watch-sent 2>/dev/null || echo 0)
printf '%s' "$key" > nq-watch-seen
if [ -n "$P" ]; then
  if [ "$key" = "$seen" ] && { [ "$key" != "$sent" ] || [ $(( now - ${at:-0} )) -ge 86400 ]; }; then
    if say "SERVER CHECK: needs a look${NL}${P}${NL}Tell your trading coach chat and it will fix it."; then printf '%s\n%s' "$now" "$key" > nq-watch-sent; fi
  fi
elif [ -s nq-watch-sent ] && [ -z "$seen" ]; then
  if say "SERVER CHECK: back to normal."; then rm -f nq-watch-sent; fi
fi
exit 0
EOF
chmod +x /usr/local/bin/nq-watch
touch nq-beat nq-mentors-beat
cat > /usr/local/bin/nq <<'EOF'
#!/usr/bin/env bash
cd /opt/manager
case "${1:-}" in
  test) /usr/bin/node nqalert.mjs test ;;
  log) tail -30 nq-log.txt ;;
  board) /usr/bin/node nqalert.mjs board ;;
  mom) /usr/bin/node nqalert.mjs mom ;;
  trend) case "${2:-}" in off) touch nq-trend-off; echo "Trend texts off." ;; on) rm -f nq-trend-off nq-trend-practice; echo "Trend texts: live." ;; practice) rm -f nq-trend-off; touch nq-trend-practice; echo "Trend texts: practice." ;; *) [ -f nq-trend-off ] && echo "Trend texts: off" || { [ -f nq-trend-practice ] && echo "Trend texts: practice" || echo "Trend texts: live"; } ;; esac ;;
  break) case "${2:-}" in off) touch nq-break-off; echo "Breakout texts off (still tracked)." ;; on) rm -f nq-break-off; echo "Breakout texts: live." ;; test) /usr/bin/node nqalert.mjs break-test ;; *) [ -f nq-break-off ] && echo "Breakout texts: off" || echo "Breakout texts: live"; /usr/bin/node nqalert.mjs break ;; esac ;;
  retest) case "${2:-}" in off) touch nq-retest-off; echo "Retest texts off (still tracked)." ;; on) rm -f nq-retest-off; echo "Retest texts: live." ;; test) /usr/bin/node nqalert.mjs retest-test ;; *) [ -f nq-retest-off ] && echo "Retest texts: off" || echo "Retest texts: live"; /usr/bin/node nqalert.mjs retest ;; esac ;;
  hl) case "${2:-}" in on) touch orb-on; echo "Hyperliquid NASDAQ: ON. Retest and breakout enter by themselves at 1.5% risk each and close at 3:55 pm New York." ;; off) rm -f orb-on; echo "Hyperliquid NASDAQ: OFF. An open trade still closes itself." ;; her) if [ ! -d /opt/manager-gf ]; then echo "Her manager is not set up."; else case "${3:-}" in on) touch /opt/manager-gf/orb-on; echo "Her Hyperliquid NASDAQ: ON. Retest and breakout enter by themselves at 1.5% risk each and close at 3:55 pm New York. Needs her manager live with auto on." ;; off) rm -f /opt/manager-gf/orb-on; echo "Her Hyperliquid NASDAQ: OFF. An open trade still closes itself." ;; *) [ -f /opt/manager-gf/orb-on ] && echo "Her Hyperliquid NASDAQ (retest + breakout): ON" || echo "Her Hyperliquid NASDAQ (retest + breakout): OFF" ;; esac; fi ;; *) [ -f orb-on ] && echo "Hyperliquid NASDAQ (retest + breakout): ON" || echo "Hyperliquid NASDAQ (retest + breakout): OFF" ;; esac ;;
  vest) case "${2:-}" in funded) touch vest-funded; echo 'Retest and breakout texts now show the FUNDED size, $150 a trade.' ;; eval) rm -f vest-funded; echo 'Retest and breakout texts now show the EVAL size, $200 a trade.' ;; *) if [ -f vest-funded ]; then echo 'Texts show the FUNDED size, $150 a trade. Change it with: nq vest eval'; else echo 'Texts show the EVAL size, $200 a trade. Change it with: nq vest funded'; fi ;; esac ;;
  lean) case "${2:-}" in off) touch nq-all; echo 'Quiet mode off: every text is sent again.' ;; on) rm -f nq-all; echo 'Quiet mode on: only texts you must act on are sent.' ;; *) if [ -f nq-all ]; then echo 'Quiet mode is off. Turn it on with: nq lean on'; else echo 'Quiet mode is on. Turn it off with: nq lean off'; fi ;; esac ;;
  fade) case "${2:-}" in live) touch nq-fade-live; echo "Fade texts: live from the next morning." ;; paper) rm -f nq-fade-live; echo "Fade: paper only." ;; *) [ -f nq-fade-live ] && echo "Fade texts: live" || echo "Fade: paper only" ;; esac ;;
  mentors) case "${2:-}" in off) touch nq-mentors-off; echo "Mentor alerts off." ;; on) rm -f nq-mentors-off; echo "Mentor alerts on." ;; test) /usr/bin/node nqalert.mjs mentors-test ;; run) /usr/bin/node nqalert.mjs mentors ;; *) [ -f nq-mentors-off ] && echo "Mentor alerts: off" || echo "Mentor alerts: on"; /usr/bin/node nqalert.mjs mentors-show ;; esac ;;
  two) /usr/bin/node nqalert.mjs two ;;
  score) /usr/bin/node nqscore.mjs show ;;
  doctor) /usr/local/bin/nq-watch show; /usr/bin/node nqalert.mjs doctor; systemctl list-timers 'nq-*' trade-manager.timer --no-pager 2>/dev/null | head -6 ;;
  watch) /usr/local/bin/nq-watch "${2:-show}" ;;
  entry) case "${2:-}" in simple|half|market) echo "$2" > nq-entry; echo "Entry is now: $2" ;; *) echo "Entry: $(cat nq-entry 2>/dev/null || echo simple). Change it with: nq entry simple, nq entry half, or nq entry market" ;; esac ;;
  off) touch nq-off; systemctl disable --now nq-alert.timer; echo "NASDAQ alerts off." ;;
  on) rm -f nq-off; systemctl enable --now nq-alert.timer; echo "NASDAQ alerts on." ;;
  update) curl -fsSL "https://jacobetwotwo-ai.github.io/onetap/bot/nq-setup.sh?v=$(date +%s)" | bash; exit ;;  # exit: this file was just rewritten under the running shell
  *) echo "nq test | log | board | break | retest | hl on | hl off | hl her on | hl her off | vest eval | vest funded | lean on | lean off | fade | mom | two | score | mentors | doctor | watch | trend on | trend practice | trend off | entry simple | entry half | entry market | off | on | update" ;;
esac
EOF
chmod +x /usr/local/bin/nq
systemctl daemon-reload; [ -f nq-off ] || systemctl enable --now nq-alert.timer >/dev/null 2>&1; systemctl enable --now nq-mentors.timer nq-watch.timer nq-score.timer >/dev/null 2>&1
echo "NASDAQ alerts installed."; systemctl list-timers nq-alert.timer --no-pager | head -2
