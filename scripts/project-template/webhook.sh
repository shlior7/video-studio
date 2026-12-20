#!/usr/bin/env bash
# One hookserver + one cloudflared quick tunnel per project, tracked by pid files in out/.webhook/.
#   ./webhook.sh up [port]   start both (or reuse them if already up); prints the tunnel URL
#   ./webhook.sh status      what is running, and the URL
#   ./webhook.sh down        stop both — run when the clips are in, and always before delivering
set -uo pipefail
cd "$(dirname "$0")"
D=out/.webhook; mkdir -p "$D"
PORT="${2:-8765}"

alive() { [[ -f "$D/$1.pid" ]] && kill -0 "$(cat "$D/$1.pid")" 2>/dev/null; }
stop() { # cloudflared takes a few seconds to shut down cleanly; wait, then force
  local n p
  for n in tunnel server; do
    alive "$n" || { rm -f "$D/$n.pid"; continue; }
    p=$(cat "$D/$n.pid"); kill "$p"
    for _ in $(seq 20); do kill -0 "$p" 2>/dev/null || break; sleep 0.5; done
    kill -9 "$p" 2>/dev/null; rm -f "$D/$n.pid"
  done
  rm -f "$D/url"
}

case "${1:-status}" in
  up)
    if alive server && alive tunnel && [[ -s "$D/url" ]]; then cat "$D/url"; exit 0; fi
    stop # a half-dead pair is replaced, never stacked: an old tunnel left running is a public URL nobody watches
    : >"$D/empty.yml" # empty config: a named-tunnel config in ~/.cloudflared breaks quick tunnels
    nohup node hookserver.mjs "$PORT" >"$D/server.log" 2>&1 </dev/null & echo $! >"$D/server.pid"
    nohup cloudflared tunnel --config "$D/empty.yml" --url "http://127.0.0.1:$PORT" --no-autoupdate \
      >"$D/tunnel.log" 2>&1 </dev/null & echo $! >"$D/tunnel.pid"
    URL=""
    for _ in $(seq 30); do
      URL=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$D/tunnel.log" | head -1)
      [[ -n "$URL" ]] && break; sleep 1
    done
    [[ -n "$URL" ]] || { echo "no tunnel URL after 30s, see $D/tunnel.log" >&2; stop; exit 1; }
    echo "$URL" | tee "$D/url" ;;
  down) stop; echo "webhook stopped" ;;
  status)
    for n in server tunnel; do alive "$n" && echo "$n up (pid $(cat "$D/$n.pid"))" || echo "$n down"; done
    cat "$D/url" 2>/dev/null || true ;;
  *) echo "usage: $0 up [port] | status | down" >&2; exit 2 ;;
esac
