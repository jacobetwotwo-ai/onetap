#!/usr/bin/env bash
# Trade manager setup for a fresh Ubuntu server. Run as root:
#   curl -fsSL https://jacobetwotwo-ai.github.io/onetap/bot/setup.sh | bash
# It installs Node, downloads the manager, asks for your account address and API wallet key (typed here, never sent anywhere
# but Hyperliquid), and runs the manager every 5 minutes in DRY RUN. Turn it live later with:  manager live
set -euo pipefail
BASE=https://jacobetwotwo-ai.github.io/onetap/bot
DIR=/opt/manager

if ! command -v node >/dev/null 2>&1 || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  echo "Installing Node 22..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y nodejs >/dev/null
fi

mkdir -p "$DIR"; cd "$DIR"
curl -fsSL "$BASE/manager.mjs?v=$(date +%s)" -o manager.mjs

if [ ! -f .env ]; then
  read -rp "Hyperliquid main account address (0x...): " ACCT </dev/tty
  read -rsp "API wallet private key (hidden; it can trade, it cannot withdraw): " KEY </dev/tty; echo
  TOPIC="tm-$(head -c 12 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  umask 077
  printf 'HL_ACCOUNT=%s\nHL_AGENT_KEY=%s\nLIVE=0\nAUTO_ENTRY=0\nKILL_DD=35\nNTFY_TOPIC=%s\n' "$ACCT" "$KEY" "$TOPIC" > .env
fi
chmod 600 .env

cat > /etc/systemd/system/trade-manager.service <<'EOF'
[Unit]
Description=Trade manager (reduce-only)
[Service]
Type=oneshot
WorkingDirectory=/opt/manager
ExecStart=/usr/bin/node /opt/manager/manager.mjs
EOF
cat > /etc/systemd/system/trade-manager.timer <<'EOF'
[Unit]
Description=Run the trade manager every 5 minutes
[Timer]
OnBootSec=1min
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
EOF

cat > /usr/local/bin/manager <<'EOF'
#!/usr/bin/env bash
# manager live   send real orders        manager dry    decide only, send nothing
# manager stop   pause it completely     manager start  run every 5 minutes again
# manager now    run once and show it    manager log    last 20 runs
# manager update download the newest manager
# manager auto on   also enter new system tickets      manager auto off   manage only
# manager reset     reset the drawdown peak after a deposit or withdrawal
cd /opt/manager
case "${1:-}" in
  live)   sed -i 's/^LIVE=.*/LIVE=1/' .env; echo "LIVE: it will send orders from the next run." ;;
  dry)    sed -i 's/^LIVE=.*/LIVE=0/' .env; echo "DRY RUN: it decides but sends nothing." ;;
  stop)   systemctl disable --now trade-manager.timer; echo "Stopped." ;;
  start)  systemctl enable --now trade-manager.timer; echo "Running every 5 minutes." ;;
  now)    /usr/bin/node manager.mjs ;;
  log)    journalctl -u trade-manager --no-pager -n 40 -o cat | grep -E "DRY RUN|LIVE|error" | tail -20 ;;
  auto)   grep -q '^AUTO_ENTRY=' .env || echo AUTO_ENTRY=0 >> .env
          if [ "${2:-}" = "on" ]; then sed -i 's/^AUTO_ENTRY=.*/AUTO_ENTRY=1/' .env; echo "Auto-entry ON (sends only when live)."; else sed -i 's/^AUTO_ENTRY=.*/AUTO_ENTRY=0/' .env; echo "Auto-entry OFF."; fi ;;
  reset)  /usr/bin/node manager.mjs reset ;;
  update) curl -fsSL "https://jacobetwotwo-ai.github.io/onetap/bot/manager.mjs?v=$(date +%s)" -o manager.mjs; echo "Updated." ;;
  *)      sed -n '2,8p' /usr/local/bin/manager ;;
esac
EOF
chmod +x /usr/local/bin/manager

systemctl daemon-reload
systemctl enable --now trade-manager.timer >/dev/null
echo; echo "First run (dry):"; /usr/bin/node manager.mjs || true
echo
echo "Done. It runs every 5 minutes in DRY RUN."
echo "Push alerts: install the ntfy app on your phone and subscribe to this topic:"
echo "   $(grep NTFY_TOPIC .env | cut -d= -f2)"
echo "When you're happy with what it would do, type:  manager live"
