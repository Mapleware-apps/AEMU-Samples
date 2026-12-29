#!/usr/bin/env bash
set -u
out="${1:?Give the file to write the report to}"
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if command -v node > /dev/null 2>&1; then
  major="$(node -p 'process.versions.node.split(".")[0]' 2> /dev/null || echo 0)"
  if [ "$major" -ge 22 ]; then
    exec node "$here/probe.mjs" run --fixtures --out "$out"
  fi
fi
safe() { printf '%s' "${1:-}" | grep -Eq '^[a-zA-Z0-9._+-]{1,90}$' && printf '"%s"' "$1" || printf 'null'; }
case "$(uname -s 2> /dev/null)" in
  Linux*) os=linux ;;
  Darwin*) os=darwin ;;
  *) os=win32 ;;
esac
case "$(uname -m 2> /dev/null)" in
  arm64 | aarch64) arch=arm64 ;;
  *) arch=x64 ;;
esac
if command -v node > /dev/null 2>&1; then node_state='"unknown"'; else node_state='"not_on_path"'; fi
cat > "$out" <<JSON
{
  "schema": 1,
  "observedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "label": $(safe "${RADAR_LABEL:-local}"),
  "os": "$os",
  "arch": "$arch",
  "image": $(safe "${ImageVersion:-}"),
  "imageOs": $(safe "${ImageOS:-}"),
  "run": $(safe "${GITHUB_RUN_ID:-local}"),
  "attempt": $(safe "${GITHUB_RUN_ATTEMPT:-1}"),
  "cycle": $(safe "${RADAR_CYCLE:-}"),
  "probe": "bootstrap-v1",
  "collector": "bootstrap-v1",
  "tools": { "node": { "status": $node_state } },
  "tests": [{ "fixture": "dotnet-hello", "recipe": "default-v1", "result": "skipped", "category": "no-usable-node" }]
}
JSON
echo "Node 22 or later is not available by default here, so only that fact was recorded."
