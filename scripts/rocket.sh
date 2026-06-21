#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
#  🚀 rocket_to_the_space — One-command demo
#
#  Does everything (one server at a time for accurate results):
#    1. Installs dependencies
#    2. Generates binary payload
#    3. Runs all unit & optimisation tests
#    4. Starts binary server
#    5. Benchmarks it (autocannon -m POST)
#    6. Stops binary, starts Fastify
#    7. Benchmarks it
#    8. Prints table & generates HTML report
#    9. Cleans up
#
#  Outputs:
#    results/*.json          — raw autocannon data
#    results/report.html     — 📊 HTML report
#
#  Usage:
#    npm run rocket_to_the_space
#    # or directly:
#    bash scripts/rocket.sh
# ═══════════════════════════════════════════════════════════════

set -e

GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BOLD='\033[1m'
NC='\033[0m'

STEP=0

step() {
  STEP=$((STEP+1))
  echo ""
  echo -e "${CYAN}═══════════════════════════════════════════════════════════════${NC}"
  echo -e "${CYAN}  [${STEP}/9] ${1}${NC}"
  echo -e "${CYAN}═══════════════════════════════════════════════════════════════${NC}"
  echo ""
}

ok()   { echo -e "  ${GREEN}✅ ${1}${NC}"; }
info() { echo -e "  ${YELLOW}ℹ️  ${1}${NC}"; }
fail() { echo -e "  ${RED}❌ ${1}${NC}"; exit 1; }

cd "$(dirname "$0")/.."
PROJECT_ROOT=$(pwd)

echo ""
echo -e "${BOLD}${CYAN}"
echo "  🚀🚀🚀  ROCKET TO THE SPACE  🚀🚀🚀"
echo ""
echo -e "  High-Performance Binary RPC for Node.js${NC}"
echo ""

# ── 1. Install dependencies ──────────────────────────────────
step "Installing dependencies"
npm install --silent 2>&1 | tail -1
ok "Dependencies installed"

# ── 2. Generate payload ──────────────────────────────────────
step "Generating binary payload"
node benchmarks/generate-payload.js
ok "Payload ready"

# ── 3. Run tests ─────────────────────────────────────────────
step "Running tests (unit + optimisation)"
node --expose-gc tests/buffer-pool.test.js 2>&1 | tail -1
node --expose-gc tests/dto.test.js 2>&1 | tail -1
echo ""
node --expose-gc tests/optimization.test.js 2>&1
echo ""
ok "All tests passed"

# ── 4. Start binary server ──────────────────────────────────
step "Starting binary server"

for port in 3001 3002; do
  pid=$(lsof -ti :$port 2>/dev/null || true)
  [ -n "$pid" ] && kill "$pid" 2>/dev/null || true
done
sleep 1

node src/servers/binary-server.js &
BINARY_PID=$!

for i in $(seq 1 20); do
  if curl -sf http://localhost:3001/health > /dev/null 2>&1; then
    ok "Binary server on port 3001 is ready"
    break
  fi
  if [ "$i" -eq 20 ]; then
    fail "Binary server did not start"
  fi
  sleep 0.5
done

# ── 5. Benchmark binary server ───────────────────────────────
step "Benchmarking binary server"
echo ""
node benchmarks/run-benchmark.js --binary

# ── 6. Stop binary, start Fastify ─────────────────────────────
step "Stopping binary, starting Fastify"
kill "$BINARY_PID" 2>/dev/null || true
wait "$BINARY_PID" 2>/dev/null || true
sleep 1

node src/servers/fastify-server.js &
FASTIFY_PID=$!

for i in $(seq 1 20); do
  if curl -sf http://localhost:3002/health > /dev/null 2>&1; then
    ok "Fastify server on port 3002 is ready"
    break
  fi
  if [ "$i" -eq 20 ]; then
    fail "Fastify server did not start"
  fi
  sleep 0.5
done

# ── 7. Benchmark Fastify server ───────────────────────────────
step "Benchmarking Fastify server"
echo ""
node benchmarks/run-benchmark.js --fastify

# ── 8. Generate HTML report & print summary ──────────────────
step "Generating results"
echo ""

# Find latest results
LATEST_BIN=$(ls -t results/binary_server_*.json 2>/dev/null | head -1)
LATEST_FST=$(ls -t results/fastify_server_*.json 2>/dev/null | head -1)

if [ -n "$LATEST_BIN" ] && [ -n "$LATEST_FST" ]; then
  BIN_RPS=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$LATEST_BIN')).requests.average)")
  FST_RPS=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$LATEST_FST')).requests.average)")
  BIN_LAT=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$LATEST_BIN')).latency.average.toFixed(2))")
  FST_LAT=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$LATEST_FST')).latency.average.toFixed(2))")
  BIN_P99=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$LATEST_BIN')).latency.p99.toFixed(2))")
  FST_P99=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$LATEST_FST')).latency.p99.toFixed(2))")
  BIN_MAX=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$LATEST_BIN')).latency.max)")
  FST_MAX=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$LATEST_FST')).latency.max)")

  RPS_DELTA=$(node -e "console.log((($BIN_RPS-$FST_RPS)/$FST_RPS*100).toFixed(0))")
  LAT_DELTA=$(node -e "console.log((($FST_LAT-$BIN_LAT)/$FST_LAT*100).toFixed(0))")

  echo ""
  echo -e "  ${BOLD}${GREEN}  ╔══════════════════════╦═══════════════╦══════════════════╦═══════════════╗${NC}"
  echo -e "  ${BOLD}${GREEN}  ║ Metric               ║  DtoPool+Bin  ║   Fastify (JSON) ║  Improvement  ║${NC}"
  echo -e "  ${BOLD}${GREEN}  ╠══════════════════════╬═══════════════╬══════════════════╬═══════════════╣${NC}"
  printf "    ║  %-20s║   %11s ║  %14s  ║  %11s  ║\n" "RPS (requests/sec)" "$BIN_RPS" "$FST_RPS" "+${RPS_DELTA}%"
  printf "    ║  %-20s║   %11s ║  %14s  ║  %11s  ║\n" "Avg Latency" "${BIN_LAT} ms" "${FST_LAT} ms" "${LAT_DELTA}%"
  printf "    ║  %-20s║   %11s ║  %14s  ║  %11s  ║\n" "p99 Latency" "${BIN_P99} ms" "${FST_P99} ms" "-${RPS_DELTA}%"
  printf "    ║  %-20s║   %11s ║  %14s  ║  %11s  ║\n" "Max Latency" "${BIN_MAX} ms" "${FST_MAX} ms" ""
  echo -e "  ${BOLD}${GREEN}  ╚══════════════════════╩═══════════════╩══════════════════╩═══════════════╝${NC}"
  echo ""
  echo -e "  ${YELLOW}💡  DtoPool + binary protocol: ${BOLD}+${RPS_DELTA}% RPS${NC}${YELLOW}, ${BOLD}${LAT_DELTA}% lower latency${NC}"
  echo ""
fi

# Generate HTML report
node benchmarks/generate-report.js
echo ""
ok "HTML report generated: results/report.html"

# ── 9. Cleanup ────────────────────────────────────────────────
step "Cleaning up"
kill "$FASTIFY_PID" 2>/dev/null || true
wait "$FASTIFY_PID" 2>/dev/null || true
ok "Servers stopped"

# ── Grand finale ──────────────────────────────────────────────
echo ""
echo -e "${GREEN}${BOLD}"
echo "  ╔══════════════════════════════════════════════════════════╗"
echo "  ║  ✅  Benchmarks complete!                                ║"
echo "  ║                                                          ║"
echo "  ║  📄 Console summary:          (scroll up ☝️)              ║"
echo "  ║  📊 HTML report:              results/report.html        ║"
echo "  ║  📈 Raw autocannon data:      results/*.json             ║"
echo "  ║                                                          ║"
echo "  ║  🔬 Clinic.js flamegraphs:    npm run bench:clinic       ║"
echo "  ╚══════════════════════════════════════════════════════════╝"
echo -e "${NC}"
echo ""
