#!/usr/bin/env bash
# FTMO bot: installs or updates it. It starts OFF and sends no order until `ftmo on` is typed.
# Its own system user and folders. It can read the two NASDAQ signal files and nothing else of the trade managers.
set -euo pipefail
umask 077
U="https://jacobetwotwo-ai.github.io/onetap/bot"
id ftmo >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin ftmo
install -d -m 755 -o root -g root /opt/ftmo
install -d -m 700 -o ftmo -g ftmo /var/lib/ftmo
if curl -fsSL "$U/ftmo.mjs?v=$(date +%s)" -o /opt/ftmo/new.mjs && grep -q "FTMO bot" /opt/ftmo/new.mjs && /usr/bin/node --check /opt/ftmo/new.mjs; then chmod 644 /opt/ftmo/new.mjs; mv /opt/ftmo/new.mjs /opt/ftmo/ftmo.mjs
else rm -f /opt/ftmo/new.mjs; echo "New FTMO code NOT installed (download failed or the file is broken)."; [ -f /opt/ftmo/ftmo.mjs ] || exit 1; fi
# The Telegram lines only. No trading key is read or copied.
t=$(sed -n 's/^TELEGRAM_TOKEN=//p' /opt/manager/.env | head -1 | tr -d "\"'\r "); c=$(sed -n 's/^TELEGRAM_CHAT=//p' /opt/manager/.env | head -1 | tr -d "\"'\r ")
if [ -n "$t" ] && [ -n "$c" ]; then printf '{"token":"%s","chat":"%s"}' "$t" "$c" > /var/lib/ftmo/telegram.json; chown ftmo:ftmo /var/lib/ftmo/telegram.json; else echo "No Telegram details found. The bot can't text."; fi
unset t c
cat > /etc/systemd/system/ftmo.service <<'EOF'
[Unit]
Description=FTMO bot: NASDAQ pair on one cTrader account
[Service]
Type=oneshot
User=ftmo
Group=ftmo
WorkingDirectory=/var/lib/ftmo
ExecStart=/usr/bin/node /opt/ftmo/ftmo.mjs run
ExecStartPost=/usr/bin/touch /var/lib/ftmo/beat
TimeoutStartSec=55
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/lib/ftmo
InaccessiblePaths=-/opt/manager/.env -/opt/manager-gf
EOF
cat > /etc/systemd/system/ftmo.timer <<'EOF'
[Unit]
Description=FTMO bot, every minute on weekdays, 9 am to 5 pm New York
[Timer]
OnCalendar=Mon..Fri *-*-* 09..16:*:20 America/New_York
AccuracySec=1s
[Install]
WantedBy=timers.target
EOF
cat > /usr/local/bin/ftmo.new <<'EOF'
#!/usr/bin/env bash
# ftmo status | check | log | keys | account LOGIN SIZE trial|1|2|funded | practice | on | off | risk 1 | daily 5 | test | update
cd /var/lib/ftmo || exit 1
run() { runuser -u ftmo -- /usr/bin/node /opt/ftmo/ftmo.mjs "$@"; }
case "${1:-status}" in
  keys)
    echo "Paste each one and press Enter. Nothing shows while you paste."
    read -rsp "Client ID: " a; echo; read -rsp "Client secret: " b; echo; read -rsp "Access token: " c; echo; read -rsp "Refresh token: " d; echo
    printf '%s\n%s\n%s\n%s\n' "$a" "$b" "$c" "$d" | run keys; unset a b c d ;;
  on|off|practice) run mode "$1" ;;
  account) shift; run account "$@" ;;
  risk|daily) run "$1" "${2:-}" ;;
  status|check|test) run "$1" ;;
  log) journalctl -u ftmo.service -o cat --no-pager -n 400 | grep -E '^[0-9]{2}-[0-9]{2} ' | tail -n "${2:-25}" || true ;;
  update) curl -fsSL "https://jacobetwotwo-ai.github.io/onetap/bot/ftmo-setup.sh?v=$(date +%s)" -o /tmp/ftmo-setup.$$ && bash /tmp/ftmo-setup.$$; rm -f /tmp/ftmo-setup.$$ ;;
  *) sed -n 2p "$0" ;;
esac
EOF
chmod 755 /usr/local/bin/ftmo.new; mv /usr/local/bin/ftmo.new /usr/local/bin/ftmo; chmod 644 /etc/systemd/system/ftmo.service /etc/systemd/system/ftmo.timer
touch /var/lib/ftmo/beat; chown ftmo:ftmo /var/lib/ftmo/beat
systemctl daemon-reload
systemctl enable --now ftmo.timer >/dev/null 2>&1
echo "FTMO bot installed."; ftmo status
