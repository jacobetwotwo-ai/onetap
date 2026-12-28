#!/usr/bin/env bash
# NASDAQ level alerts on Telegram: installs or updates them. Reads public prices only; no trading key.
#   nq test   send today's picture now     nq log   what it did     nq off / nq on   pause or resume     nq update
#   nq board  print the latest scorecard and its link (paper results only; sends nothing)
#   nq mom    print the paper momentum tally (paper only; sends nothing)
#   nq trend on | practice | off   live trend texts (he places the orders), texts marked practice, or only the paper log and its one quiet text
#   nq break  print the breakout tally and today's levels     nq break on | off | test
#   nq fade live | paper   the fade sends texts only when live (paper since Dec 28)
#   nq mentors [on | off | test | run]   mentor stock and index alerts for Vest (texts only). Plain "nq mentors" prints what is open and the paper score
#   nq two    print the last days' signals on both price feeds (sends nothing)
#   nq entry simple   15m, 1H and 4H levels, market entry, a third off at 1.5R, stop to entry there, the rest at 8R (since Dec 26)
#   nq entry half     4H levels, limit at half the wick     nq entry market   4H levels, market order at the close
set -euo pipefail
cd /opt/manager
curl -fsSL "https://jacobetwotwo-ai.github.io/onetap/bot/nqalert.mjs?v=$(date +%s)" -o nqalert.new && node --check nqalert.new 2>/dev/null || true
grep -q "NASDAQ" nqalert.new && mv nqalert.new nqalert.mjs
[ -f .nq-simple ] || { echo simple > nq-entry; touch .nq-simple; }  # one-time switch to the simple rules; nq entry half goes back
cat > /etc/systemd/system/nq-alert.service <<'EOF'
[Unit]
Description=NASDAQ level alerts (Telegram only, never trades)
[Service]
Type=oneshot
WorkingDirectory=/opt/manager
ExecStart=/usr/bin/node /opt/manager/nqalert.mjs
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
  fade) case "${2:-}" in live) touch nq-fade-live; echo "Fade texts: live from the next morning." ;; paper) rm -f nq-fade-live; echo "Fade: paper only." ;; *) [ -f nq-fade-live ] && echo "Fade texts: live" || echo "Fade: paper only" ;; esac ;;
  mentors) case "${2:-}" in off) touch nq-mentors-off; echo "Mentor alerts off." ;; on) rm -f nq-mentors-off; echo "Mentor alerts on." ;; test) /usr/bin/node nqalert.mjs mentors-test ;; run) /usr/bin/node nqalert.mjs mentors ;; *) [ -f nq-mentors-off ] && echo "Mentor alerts: off" || echo "Mentor alerts: on"; /usr/bin/node nqalert.mjs mentors-show ;; esac ;;
  two) /usr/bin/node nqalert.mjs two ;;
  entry) case "${2:-}" in simple|half|market) echo "$2" > nq-entry; echo "Entry is now: $2" ;; *) echo "Entry: $(cat nq-entry 2>/dev/null || echo simple). Change it with: nq entry simple, nq entry half, or nq entry market" ;; esac ;;
  off) systemctl disable --now nq-alert.timer; echo "NASDAQ alerts off." ;;
  on) systemctl enable --now nq-alert.timer; echo "NASDAQ alerts on." ;;
  update) curl -fsSL "https://jacobetwotwo-ai.github.io/onetap/bot/nq-setup.sh?v=$(date +%s)" | bash; exit ;;  # exit: this file was just rewritten under the running shell
  *) echo "nq test | log | board | break | fade | mom | two | mentors | trend on | trend practice | trend off | entry simple | entry half | entry market | off | on | update" ;;
esac
EOF
chmod +x /usr/local/bin/nq
systemctl daemon-reload; systemctl enable --now nq-alert.timer nq-mentors.timer >/dev/null 2>&1
echo "NASDAQ alerts installed."; systemctl list-timers nq-alert.timer --no-pager | head -2
