#!/usr/bin/env bash
# Propr bot: installs or updates it. It starts OFF and sends no order until `propr on` is typed.
# Its own system user and folders. It can read the two NASDAQ signal files and nothing else of the trade managers.
set -euo pipefail
umask 077
U="https://jacobetwotwo-ai.github.io/onetap/bot"
id propr >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin propr
install -d -m 755 -o root -g root /opt/propr
install -d -m 700 -o propr -g propr /var/lib/propr
ok=1
for f in propr ftmo; do curl -fsSL "$U/$f.mjs?v=$(date +%s)" -o /opt/propr/$f.new.mjs && grep -q "New York" /opt/propr/$f.new.mjs && /usr/bin/node --check /opt/propr/$f.new.mjs || ok=0; done
if [ "$ok" = 1 ]; then for f in propr ftmo; do chmod 644 /opt/propr/$f.new.mjs; mv /opt/propr/$f.new.mjs /opt/propr/$f.mjs; done
else rm -f /opt/propr/*.new.mjs; echo "New Propr code NOT installed (download failed or a file is broken)."; [ -f /opt/propr/propr.mjs ] || exit 1; fi
# The Telegram lines only. No trading key is read or copied.
t=$(sed -n 's/^TELEGRAM_TOKEN=//p' /opt/manager/.env | head -1 | tr -d "\"'\r "); c=$(sed -n 's/^TELEGRAM_CHAT=//p' /opt/manager/.env | head -1 | tr -d "\"'\r ")
if [ -n "$t" ] && [ -n "$c" ]; then printf '{"token":"%s","chat":"%s"}' "$t" "$c" > /var/lib/propr/telegram.json; chown propr:propr /var/lib/propr/telegram.json; else echo "No Telegram details found. The bot can't text."; fi
unset t c
cat > /etc/systemd/system/propr.service <<'EOF'
[Unit]
Description=Propr bot: NASDAQ pair on one Propr account
[Service]
Type=oneshot
User=propr
Group=propr
WorkingDirectory=/var/lib/propr
ExecStart=/usr/bin/node /opt/propr/propr.mjs run
ExecStartPost=/usr/bin/touch /var/lib/propr/beat
TimeoutStartSec=55
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/lib/propr
InaccessiblePaths=-/opt/manager/.env -/opt/manager-gf -/var/lib/ftmo
EOF
cat > /etc/systemd/system/propr.timer <<'EOF'
[Unit]
Description=Propr bot, every minute on weekdays, 9 am to 5 pm New York
[Timer]
OnCalendar=Mon..Fri *-*-* 09..16:*:30 America/New_York
AccuracySec=1s
[Install]
WantedBy=timers.target
EOF
cat > /usr/local/bin/propr.new <<'EOF'
#!/usr/bin/env bash
# propr status | check | log | keys [beta] | account SIZE | practice | on | off | risk 0.75 | test | update
cd /var/lib/propr || exit 1
run() { runuser -u propr -- /usr/bin/node /opt/propr/propr.mjs "$@"; }
case "${1:-status}" in
  keys) read -rsp "Paste the Propr key and press Enter (nothing shows): " a; echo; printf '%s\n' "$a" | run keys "${2:-}"; unset a ;;
  on|off|practice) run mode "$1" ;;
  account) shift; run account "$@" ;;
  risk) run risk "${2:-}" ;;
  status|check|test) run "$1" ;;
  log) journalctl -u propr.service -o cat --no-pager -n 400 | grep -E '^[0-9]{2}-[0-9]{2} ' | tail -n "${2:-25}" || true ;;
  update) curl -fsSL "https://jacobetwotwo-ai.github.io/onetap/bot/propr-setup.sh?v=$(date +%s)" -o /tmp/propr-setup.$$ && bash /tmp/propr-setup.$$; rm -f /tmp/propr-setup.$$ ;;
  *) sed -n 2p "$0" ;;
esac
EOF
chmod 755 /usr/local/bin/propr.new; mv /usr/local/bin/propr.new /usr/local/bin/propr; chmod 644 /etc/systemd/system/propr.service /etc/systemd/system/propr.timer
touch /var/lib/propr/beat; chown propr:propr /var/lib/propr/beat
systemctl daemon-reload
systemctl enable --now propr.timer >/dev/null 2>&1
echo "Propr bot installed."; propr status
