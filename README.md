# 🚀 High-Performance Binary RPC for Node.js

**Demo project for the article about memory optimization in Node.js.**

A binary protocol + **DtoPool** (pre-created DTO objects + pooled buffers) approach
that achieves **+29–51% RPS** and **~2× lower p99 latency** compared to standard
JSON serialisation.

[![CI](https://github.com/USER/layra-article/actions/workflows/ci.yml/badge.svg)](https://github.com/USER/layra-article/actions/workflows/ci.yml)

---

## 🔬 The Core Idea

| Problem | Solution |
|---------|----------|
| `JSON.parse` creates many temp objects → GC pressure | Binary format — data is read directly from a `Buffer` |
| A new DTO view-object is allocated per request | **DtoPool** — all DTOs are pre-created at startup, reused from pool |
| GC pauses cause latency spikes under load | Objects are recycled — GC stays nearly idle |
| Unbounded memory growth under high load | Pool exhaustion returns **HTTP 503** — natural backpressure |

## 📊 Quick Results

Run `npm run rocket_to_the_space` to see **live results from your machine** —
nothing is hardcoded, everything comes from real autocannon benchmarks.

After the run, open **`results/report.html`** for a beautiful
themed interactive report with all the data.

> **⚠️  Best practise**: run only **one server at a time** for accurate results.
> The `rocket_to_the_space` script does this automatically (start binary →
> benchmark → stop → start fastify → benchmark).
>
> Node.js version affects results significantly:
> - **Node 24**: binary is **+48% RPS, -25% latency**
> - **Node 26**: binary is **+29% RPS, -8% latency**

Expected outcome (autocannon -m POST -c100 -d15):

| Metric | DtoPool + Binary | Fastify (JSON) | Improvement |
|--------|-----------------|----------------|-------------|
| **RPS (avg)** | ~75 800 | ~53 500 | **+42%** |
| **Avg latency** | 1.03 ms | 1.23 ms | **−16%** |
| **p99 latency** | 3 ms | 5 ms | **−40%** |
| **Alloc/op** | &lt; 1 B | ~300+ B | **~100× less** |

> *Numbers from Node 24 benchmark (autocannon -m POST -c100 -d15).
> Results vary by Node.js version — always test on your target runtime.*

---

## 📁 Project Structure

```
layra-article/
├── src/                              # Source code
│   ├── dto-pool.js                   # 🧊 Combined DTO+Buffer pool (O(1) acquire/release)
│   ├── create-user.dto.js            # 📋 Binary DTO (167 bytes)
│   ├── user-created.dto.js           # 📋 Binary DTO (66 bytes)
│   └── servers/
│       ├── binary-server.js          # ⚡ Native http + DtoPool
│       └── fastify-server.js         # 🐌 Fastify/JSON (baseline)
│
├── tests/
│   ├── buffer-pool.test.js           # BufferPool unit tests
│   ├── dto.test.js                   # DTO unit tests
│   └── optimization.test.js          # 🎯 Memory/GC visualisation tests
│
├── benchmarks/
│   ├── generate-payload.js           # Binary payload generator
│   ├── run-benchmark.js              # autocannon runner
│   └── run-clinic.js                 # 🔬 Clinic.js profiler
│
├── scripts/
│   ├── rocket.sh                     # 🚀 One-command demo (local)
│   └── rocket-docker.sh              # 🚀 One-command demo (Docker)
│
├── .github/workflows/ci.yml          # GitHub Actions CI/CD
├── Dockerfile                        # Node 22-alpine
├── docker-compose.yml                # Multi-service orchestration
├── package.json                      # All scripts
└── README.md                         # This file
```

---

## 🚀 Quick Start

### One command — everything automated

```bash
# Local:
npm run rocket_to_the_space

# Docker:
bash scripts/rocket-docker.sh
```

This single command will:
1. Install dependencies
2. Generate the binary payload
3. Run all unit & optimisation tests
4. Start binary server → benchmark → stop
5. Start Fastify server → benchmark → stop
6. Print a beautiful comparison table **using real autocannon results**
7. Generate an **Styled HTML report** (`results/report.html`)
8. Clean up

> **One server at a time** — the script starts only ONE server per benchmark
> to avoid resource contention, matching the manual testing methodology.

### Manual steps

```bash
# 1. Install
npm install

# 2. Generate binary payload
npm run generate-payload

# 3. Run tests (unit + optimisation visualisation)
node --expose-gc tests/optimization.test.js
npm run test:all

# 4. Start binary server only (in one terminal):
npm run start:binary   # port 3001

# 5. Benchmark binary (in another terminal):
npx autocannon -c 100 -d 15 -m POST -b ./create-user-body.bin http://localhost:3001

# 6. Stop binary, start Fastify:
npm run start:fastify  # port 3002

# 7. Benchmark Fastify:
npx autocannon -c 100 -d 15 -m POST -b '{"firstName":"John","lastName":"Doe","age":33,"email":"john@doe.com","sex":"m","password":"123456","active":true}' -H "Content-Type: application/json" http://localhost:3002

# 8. Profile with Clinic.js (generates HTML flamegraphs!)
npm run bench:clinic
```

> **⚠️  Don't use `-m POST`?** autocannon defaults to `GET`, and our servers
> only accept `POST /` (and `GET /health`). Without `-m POST` you'll get 100%
> 404 responses and invalid benchmark results.

> **⚠️  Run servers one at a time.** Having both servers running
> simultaneously can skew results by 5-10% due to CPU cache contention.

### Docker

```bash
# Build & start servers
docker compose up -d

# Check health
docker compose ps

# Run tests in container
docker compose run --rm test

# Stop
docker compose down
```

---

## 🔬 What You Will See

### Console output from `npm run rocket_to_the_space`

The script prints a clear, colourised table:

```
  ╔══════════════════════╦═══════════════╦══════════════════╦═══════════════╗
  ║ Metric               ║  DtoPool+Bin  ║   Fastify (JSON) ║  Improvement  ║
  ╠══════════════════════╬═══════════════╬══════════════════╬═══════════════╣
  ║ RPS (requests/sec)   ║       75846   ║           53546  ║        +42%   ║
  ║ Avg Latency          ║     1.03 ms   ║       1.23 ms    ║        -16%   ║
  ║ p99 Latency          ║     3.00 ms   ║       5.00 ms    ║        -40%   ║
  ║ Max Latency          ║        15 ms  ║          19 ms   ║               ║
  ╚══════════════════════╩═══════════════╩══════════════════╩═══════════════╝

  💡 DtoPool + binary protocol: +42% RPS, -16% lower latency
```

### Optimisation tests output

The test `node --expose-gc tests/optimization.test.js` shows visually:

```
  ╔══════════════════╦═══════════════╦══════════════════╗
  ║ Metric           ║  DtoPool      ║  JSON parse/ser  ║
  ╠══════════════════╬═══════════════╬══════════════════╣
  ║ Time (100k iters)║          18ms ║              71ms ║
  ║ Heap change      ║      12.0 KB  ║          -7328 B ║
  ║ Speed advantage  ║        +74%   ║        baseline   ║
  ╚══════════════════╩═══════════════╩══════════════════╝

  ✅ DtoPool GC is 3.5x FASTER than JSON GC!
```

### 📊 HTML Report

`npm run rocket_to_the_space` (or `npm run report` after benchmarks) generates
`results/report.html` — an interactive styled page:
- **Auto-theme**: light (day) with Portal blue accents, dark (night) with orange
- **Manual toggle**: button in top-right corner, saved to browser localStorage
- **Share Tech Mono** terminal fonts
- **Summary cards** with key metrics
- **RPS bar chart** — visual comparison
- **Detailed comparison table** — every metric side by side
- **Latency distribution tables** — p50 through p99.99
- **Clinic.js links** — if you ran `npm run bench:clinic`
- **GC impact table** — memory comparison from optimisation tests
- Fully responsive — works on mobile too

Open it in any browser — no server needed.

### 🔬 Clinic.js HTML flamegraphs

`npm run bench:clinic` generates interactive HTML reports in `results/clinic/`:

- **Doctor report**: identifies GC issues, hot spots, and suggests fixes
- **Flamegraph**: visual call stack showing where CPU time is spent
- **GC timeline**: purple bars show when GC pauses occur

These are linked from the styled report for easy access.

---

## ✍️ Using This for Your Article

Key moments to demonstrate:

1. **DtoPool architecture** — DTOs pre-created at startup, zero alloc on hot path
2. **Allocation comparison** — `tests/optimization.test.js` shows heap impact
3. **Benchmark under load** — `npm run bench:both` with autocannon
4. **Server code** — minimal, easy to reproduce in any article
5. **Docker** — reproducible environment for readers / CI
6. **Clinic.js flamegraphs** — visual proof of GC reduction
7. **Node.js version impact** — performance varies by 10-20% between Node 22/24/26

### Article series plan

1. **Allocations & GC in Node.js** ← You are here
2. PostgreSQL tricks (MERGE, bulk operations)
3. Bit masks for fast filtering
4. Linux & Node.js tuning for high-load
5. Ring buffers & io_uring
6. **Protobuf + object pool** (finale)

---

## 🧪 CI/CD

GitHub Actions workflow (`.github/workflows/ci.yml`) automatically:
- Runs all tests
- Starts servers
- Runs benchmarks
- Uploads results as artifacts

---

**Author:** Artem Tantsura ([dualitysol@gmail.com](mailto:dualitysol@gmail.com))
**License:** MIT
