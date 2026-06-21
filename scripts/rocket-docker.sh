#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
#  🚀 rocket_to_the_space (Docker version)
#
#  Does everything in Docker:
#    1. Builds the images
#    2. Runs unit + optimisation tests
#    3. Starts both servers
#    4. Runs benchmarks (binary + fastify)
#    5. Prints a beautiful comparison table
#    6. Stops everything
#
#  Usage:
#    bash scripts/rocket-docker.sh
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
  echo -e "${CYAN}  [${STEP}/5] ${1}${NC}"
  echo -e "${CYAN}═══════════════════════════════════════════════════════════════${NC}"
  echo ""
}

ok()   { echo -e "  ${GREEN}✅ ${1}${NC}"; }
info() { echo -e "  ${YELLOW}ℹ️  ${1}${NC}"; }
fail() { echo -e "  ${RED}❌ ${1}${NC}"; exit 1; }

cd "$(dirname "$0")/.."

echo ""
echo -e "${BOLD}${CYAN}"
echo "  🚀🚀🚀  ROCKET TO THE SPACE (via Docker)  🚀🚀🚀"
echo ""
echo -e "  High-Performance Binary RPC for Node.js${NC}"
echo ""

# ── 1. Build ──────────────────────────────────────────────────
step "Building Docker images"
docker compose build 2>&1 | tail -3
ok "Images built"

# ── 2. Tests ─────────────────────────────────────────────────
step "Running tests (unit + optimisation)"
docker compose run --rm test 2>&1
ok "All tests passed"

# ── 3. Start binary server ────────────────────────────────────
step "Starting binary server"
docker compose up -d binary-server 2>&1 | tail -3

info "Waiting for port 3001..."
for i in $(seq 1 30); do
  if curl -sf http://localhost:3001/health > /dev/null 2>&1; then
    ok "Binary server is healthy"
    break
  fi
  if [ "$i" -eq 30 ]; then
    fail "Binary server did not become healthy"
  fi
  sleep 1
done

# ── 4. Benchmark binary ──────────────────────────────────────
step "Benchmarking binary server"
echo ""

if command -v autocannon &> /dev/null; then
  node benchmarks/run-benchmark.js --binary
elif command -v npx &> /dev/null; then
  npx autocannon -c 100 -d 15 -m POST -b "$(cat create-user-body.bin)" -H "Content-Type: application/octet-stream" http://localhost:3001 2>&1
else
  info "autocannon not found on host. Install it: npm install -g autocannon"
fi

# ── 5. Stop binary, start Fastify ────────────────────────────
step "Stopping binary, starting Fastify"
docker compose stop binary-server 2>&1 | tail -1
docker compose up -d fastify-server 2>&1 | tail -3

info "Waiting for port 3002..."
for i in $(seq 1 30); do
  if curl -sf http://localhost:3002/health > /dev/null 2>&1; then
    ok "Fastify server is healthy"
    break
  fi
  if [ "$i" -eq 30 ]; then
    fail "Fastify server did not become healthy"
  fi
  sleep 1
done

# ── 6. Benchmark Fastify ─────────────────────────────────────
step "Benchmarking Fastify server"
echo ""

if command -v autocannon &> /dev/null; then
  node benchmarks/run-benchmark.js --fastify
elif command -v npx &> /dev/null; then
  npx autocannon -c 100 -d 15 -m POST -b '{"firstName":"John","lastName":"Doe","age":33,"email":"john@doe.com","sex":"m","password":"123456","active":true}' -H "Content-Type: application/json" http://localhost:3002 2>&1
fi

# ── 7. Summary & cleanup ─────────────────────────────────────
step "Results & cleanup"

LATEST_BIN=$(ls -t results/binary_server_*.json 2>/dev/null | head -1)
LATEST_FST=$(ls -t results/fastify_server_*.json 2>/dev/null | head -1)

if [ -n "$LATEST_BIN" ] && [ -n "$LATEST_FST" ]; then
  BIN_RPS=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$LATEST_BIN')).requests.average)")
  FST_RPS=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$LATEST_FST')).requests.average)")
  RPS_DELTA=$(node -e "console.log((($BIN_RPS-$FST_RPS)/$FST_RPS*100).toFixed(0))")

  echo ""
  echo -e "  ${BOLD}${GREEN}  ╔══════════════════════╦═══════════════╦══════════════════╦═══════════════╗${NC}"
  echo -e "  ${BOLD}${GREEN}  ║ Metric               ║  DtoPool+Bin  ║   Fastify (JSON) ║  Improvement  ║${NC}"
  echo -e "  ${BOLD}${GREEN}  ╠══════════════════════╬═══════════════╬══════════════════╬═══════════════╣${NC}"
  printf "     ║  %-20s ║  %11s ║  %14s ║  +%s%%%8s ║\n" "RPS (requests/sec)" "$BIN_RPS" "$FST_RPS" "$RPS_DELTA" ""
  echo -e "  ${BOLD}${GREEN}  ╚══════════════════════╩═══════════════╩══════════════════╩═══════════════╝${NC}"
  echo ""
  echo -e "  ${YELLOW}💡  DtoPool + binary protocol: ${BOLD}+${RPS_DELTA}% faster${NC}${YELLOW} than Fastify/JSON!${NC}"
  echo ""
fi

echo ""
docker compose down 2>&1 | tail -1
ok "Containers stopped and cleaned up"

echo ""
echo -e "${GREEN}${BOLD}"
echo "  ╔══════════════════════════════════════════════════════════╗"
echo "  ║  ✅  Benchmarks complete! (via Docker)                   ║"
echo "  ║                                                          ║"
echo "  ║  📊 HTML report:              results/report.html        ║"
echo "  ║  📈 Results:                   results/*.json            ║"
echo "  ╚══════════════════════════════════════════════════════════╝"
echo -e "${NC}"
echo ""
