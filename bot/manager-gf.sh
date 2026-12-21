#!/bin/bash
# manager-gf: a second trade manager for another account, on the same server (Dec 21, 2026).
# Same code as the main manager (it follows /opt/manager/manager.mjs, so "manager update" updates both), its own settings,
# state, timer and Telegram chat. Install once:  curl -fsSL "https://jacobetwotwo-ai.github.io/onetap/bot/manager-gf.sh?v=$(date +%s)" -o /usr/local/bin/manager-gf && chmod +x /usr/local/bin/manager-gf
#
#   manager-gf setup       she types her account and API wallet key here (hidden); starts in DRY RUN
#   manager-gf live | dry  send orders or not
#   manager-gf auto on|off also enter new system tickets and copies, or manage only
#   manager-gf now | log | stop | start | reset | status
D=/opt/manager-gf; U=trade-manager-gf
cd "$D" 2>/dev/null || { [ "${1:-}" = "setup" ] || { echo "Not set up yet. Run: manager-gf setup"; exit 1; }; }
case "${1:-}" in
setup)
  mkdir -p "$D"; chmod 700 "$D"; cd "$D"
  echo "Second trade manager setup. Nothing is sent to anyone but Hyperliquid and her Telegram."
  read -r -p "Her Hyperliquid account address (main wallet, 0x...): " ADDR
  [[ "$ADDR" =~ ^0x[0-9a-fA-F]{40}$ ]] || { echo "That is not an address. Nothing saved."; exit 1; }
  read -r -s -p "Her API wallet private key (hidden, paste is fine): " KEY; echo
  # clean what a paste can carry: bracketed-paste markers, spaces, line ends, quotes, the 0x prefix
  KEY="${KEY//$'\e[200~'/}"; KEY="${KEY//$'\e[201~'/}"; KEY=$(printf '%s' "$KEY" | tr -d '[:space:]"'"'"); KEY="${KEY#0x}"; KEY="${KEY#0X}"
  if ! [[ "$KEY" =~ ^[0-9a-fA-F]{64}$ ]]; then
    N=${#KEY}; KEY=""
    if [ "$N" -eq 40 ]; then echo "That looks like a wallet address, not the private key. Copy the private key Hyperliquid showed when the API wallet was made (64 characters after 0x). Nothing saved."
    elif [ "$N" -eq 0 ]; then echo "Nothing came through. Paste the key, then press Enter. Nothing saved."
    else echo "That was $N characters; a private key is 64 after the 0x. Nothing saved."; fi
    exit 1
  fi
  TOKEN=$(grep '^TELEGRAM_TOKEN=' /opt/manager/.env | cut -d= -f2-); MAIN=$(grep '^TELEGRAM_CHAT=' /opt/manager/.env | cut -d= -f2-)
  echo "Telegram: she opens the Trade Alerts bot, presses Start and sends any message. Press Enter here when she has."; read -r _
  CHAT=$(TOKEN="$TOKEN" MAIN="$MAIN" /usr/bin/node -e 'fetch(`https://api.telegram.org/bot${process.env.TOKEN}/getUpdates`).then(r=>r.json()).then(u=>{const c=(u.result||[]).map(x=>(x.message||{}).chat).filter(c=>c&&c.type==="private"&&String(c.id)!==String(process.env.MAIN));console.log(c.length?String(c[c.length-1].id):"")}).catch(()=>console.log(""))')
  [ -n "$CHAT" ] || echo "No Telegram chat found yet. Alerts stay off until you run: manager-gf telegram"
  KEY="0x${KEY#0x}"; umask 077
  printf 'HL_ACCOUNT=%s\nHL_AGENT_KEY=%s\nLIVE=0\nAUTO_ENTRY=0\nKILL_DD=35\nTELEGRAM_TOKEN=%s\nTELEGRAM_CHAT=%s\n' "$ADDR" "$KEY" "$TOKEN" "$CHAT" > .env
  KEY=""; chmod 600 .env
  ln -sf /opt/manager/manager.mjs "$D/manager.mjs"
  printf '[Unit]\nDescription=Trade manager, second account (reduce-only)\n[Service]\nType=oneshot\nWorkingDirectory=%s\nExecStart=/usr/bin/node %s/manager.mjs\n' "$D" "$D" > /etc/systemd/system/$U.service
  printf '[Unit]\nDescription=Run the second trade manager every minute\n[Timer]\nOnBootSec=2min\nOnUnitActiveSec=1min\n[Install]\nWantedBy=timers.target\n' > /etc/systemd/system/$U.timer
  systemctl daemon-reload; systemctl enable --now $U.timer >/dev/null 2>&1
  echo "Running in DRY RUN (decides, sends nothing). First check:"; /usr/bin/node manager.mjs >/dev/null 2>&1; tail -1 manager-state-log.jsonl 2>/dev/null | head -c 400; echo
  [ -f manager-error.json ] && { echo "It reported a problem:"; head -c 300 manager-error.json; echo; }
  [ -n "$CHAT" ] && TOKEN="$TOKEN" CHAT="$CHAT" /usr/bin/node -e 'fetch(`https://api.telegram.org/bot${process.env.TOKEN}/sendMessage`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:process.env.CHAT,text:"Your trade manager is set up, in dry run. It manages your open trades and, once auto is on, takes the system tickets and mentor copies at 3% risk."})})'
  echo "Done. When she is ready: manager-gf live, then manager-gf auto on." ;;
telegram)
  TOKEN=$(grep '^TELEGRAM_TOKEN=' .env | cut -d= -f2-); MAIN=$(grep '^TELEGRAM_CHAT=' /opt/manager/.env | cut -d= -f2-)
  CHAT=$(TOKEN="$TOKEN" MAIN="$MAIN" /usr/bin/node -e 'fetch(`https://api.telegram.org/bot${process.env.TOKEN}/getUpdates`).then(r=>r.json()).then(u=>{const c=(u.result||[]).map(x=>(x.message||{}).chat).filter(c=>c&&c.type==="private"&&String(c.id)!==String(process.env.MAIN));console.log(c.length?String(c[c.length-1].id):"")})')
  [ -n "$CHAT" ] && { sed -i "s/^TELEGRAM_CHAT=.*/TELEGRAM_CHAT=$CHAT/" .env; echo "Telegram set."; } || echo "Still no chat. She sends the bot a message first." ;;
live) sed -i 's/^LIVE=.*/LIVE=1/' .env; echo "LIVE: her manager sends orders from the next run." ;;
dry) sed -i 's/^LIVE=.*/LIVE=0/' .env; echo "DRY RUN: it decides but sends nothing." ;;
auto) if [ "${2:-}" = "on" ]; then sed -i 's/^AUTO_ENTRY=.*/AUTO_ENTRY=1/' .env; echo "Auto-entry ON (sends only when live)."; else sed -i 's/^AUTO_ENTRY=.*/AUTO_ENTRY=0/' .env; echo "Auto-entry OFF."; fi ;;
stop) systemctl disable --now $U.timer; echo "Stopped." ;;
start) systemctl enable --now $U.timer; echo "Running every minute." ;;
now) /usr/bin/node manager.mjs ;;
reset) /usr/bin/node manager.mjs reset ;;
log) journalctl -u $U --no-pager -n 40 -o cat | grep -E "DRY RUN|LIVE|error" | tail -20 ;;
status) grep -E '^(LIVE|AUTO_ENTRY)=' .env; tail -1 manager-state-log.jsonl | head -c 600; echo ;;
*) sed -n '6,10p' /usr/local/bin/manager-gf ;;
esac
