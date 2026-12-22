#!/bin/bash
# manager-gf: a second trade manager for another account, on the same server (Dec 21, 2026).
# Same code as the main manager (it follows /opt/manager/manager.mjs, so "manager update" updates both), its own settings,
# state, timer and Telegram chat. Install once:  curl -fsSL "https://jacobetwotwo-ai.github.io/onetap/bot/manager-gf.sh?v=$(date +%s)" -o /usr/local/bin/manager-gf && chmod +x /usr/local/bin/manager-gf
#
#   manager-gf setup       the server makes her API wallet; she approves its address in Hyperliquid; starts in DRY RUN
#   manager-gf live | dry  send orders or not
#   manager-gf auto on|off also enter new system tickets and copies, or manage only
#   manager-gf now | log | stop | start | reset | status
D=/opt/manager-gf; U=trade-manager-gf
cd "$D" 2>/dev/null || { [ "${1:-}" = "setup" ] || { echo "Not set up yet. Run: manager-gf setup"; exit 1; }; }
case "${1:-}" in
setup)
  mkdir -p "$D"; chmod 700 "$D"; cd "$D"; umask 077
  echo "Second trade manager setup. Nothing to paste: the server makes her API wallet, she approves it in Hyperliquid."
  if [ -s agent-key ] && [ -s agent-addr ]; then AG=$(cat agent-addr); echo "Using the API wallet made last time."
  else AG=$(KEY_OUT="$D/agent-key" /usr/bin/node /opt/manager/manager.mjs newkey 2>/dev/null)
    [[ "$AG" =~ ^0x[0-9a-f]{40}$ ]] || { rm -f agent-key; echo "Could not make the API wallet. Run: manager update, then manager-gf setup again."; exit 1; }
    echo "$AG" > agent-addr; fi
  command -v qrencode >/dev/null || apt-get install -y -qq qrencode >/dev/null 2>&1
  echo
  echo "On her phone: Hyperliquid > More > API. Name it Trade manager. In the API wallet address box put the address below"
  echo "(do not tap Generate). Set days valid to MAX, tap Authorize API Wallet and sign."
  command -v qrencode >/dev/null && qrencode -t ANSIUTF8 -m 1 "$AG"
  echo; echo "   $AG"; echo
  echo "Scan the code with her phone camera to copy it, or type it. Waiting for her to authorize (up to 15 minutes)..."
  ADDR=""
  for i in $(seq 1 180); do
    ADDR=$(AG="$AG" /usr/bin/node -e 'fetch("https://api.hyperliquid.xyz/info",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type:"userRole",user:process.env.AG})}).then(r=>r.json()).then(j=>console.log(j.role==="agent"&&j.data&&j.data.user||"")).catch(()=>console.log(""))')
    [[ "$ADDR" =~ ^0x[0-9a-fA-F]{40}$ ]] && break; ADDR=""; sleep 5
  done
  [ -n "$ADDR" ] || { echo "Not authorized yet. Nothing lost: run manager-gf setup again once she has, it reuses the same address."; exit 1; }
  echo "Authorized. Her account is linked."
  KEY=$(cat agent-key)
  TOKEN=$(grep '^TELEGRAM_TOKEN=' /opt/manager/.env | cut -d= -f2-); MAIN=$(grep '^TELEGRAM_CHAT=' /opt/manager/.env | cut -d= -f2-)
  CHAT=$(TOKEN="$TOKEN" MAIN="$MAIN" /usr/bin/node -e 'fetch(`https://api.telegram.org/bot${process.env.TOKEN}/getUpdates`).then(r=>r.json()).then(u=>{const c=(u.result||[]).map(x=>(x.message||{}).chat).filter(c=>c&&c.type==="private"&&String(c.id)!==String(process.env.MAIN));console.log(c.length?String(c[c.length-1].id):"")}).catch(()=>console.log(""))')
  [ -n "$CHAT" ] || echo "Alerts are off (no Telegram). Turn them on any time with: manager-gf telegram"
  KEY="0x${KEY#0x}"; umask 077
  printf 'HL_ACCOUNT=%s\nHL_AGENT_KEY=%s\nLIVE=0\nAUTO_ENTRY=0\nKILL_DD=35\nTELEGRAM_TOKEN=%s\nTELEGRAM_CHAT=%s\n' "$ADDR" "$KEY" "$TOKEN" "$CHAT" > .env
  KEY=""; rm -f agent-key agent-addr; chmod 600 .env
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
