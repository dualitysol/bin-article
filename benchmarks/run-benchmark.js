/**
 * Run autocannon benchmarks against binary and/or Fastify servers.
 *
 * Usage:
 *   node benchmarks/run-benchmark.js              # binary only (default)
 *   node benchmarks/run-benchmark.js --both       # both servers (sequential)
 *   node benchmarks/run-benchmark.js --fastify    # fastify only
 *   node benchmarks/run-benchmark.js --ci         # short burst for CI
 *
 * ⚠️  For accurate results, run only ONE server at a time:
 *   Binary:  http://localhost:3001
 *   Fastify: http://localhost:3002
 */

const autocannon = require('autocannon');
const fs = require('fs');
const path = require('path');

const PAYLOAD_BIN = path.join(__dirname, '..', 'create-user-body.bin');
const PAYLOAD_JSON = JSON.stringify({
  firstName: 'John',
  lastName: 'Doe',
  age: 33,
  email: 'john@doe.com',
  sex: 'm',
  password: '123456',
  active: true,
});

const args = process.argv.slice(2);
const isCI = args.includes('--ci');
const CONNECTIONS = isCI ? 50 : 100;
const DURATION = isCI ? 5 : 15;

// ── Helpers ───────────────────────────────────────────────────

function runBenchmark(opts) {
  return new Promise((resolve, reject) => {
    const instance = autocannon({
      url: opts.url,
      connections: CONNECTIONS,
      duration: DURATION,
      method: 'POST',
      body: opts.body,
      headers: opts.headers || {},
    }, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
    autocannon.track(instance, { renderProgressBar: true, renderResultsTable: false });
  });
}

function formatResults(name, result) {
  console.log('');
  console.log('═══════════════════════════════════════════════');
  console.log(`  ${name}`);
  console.log('═══════════════════════════════════════════════');
  console.log(`  Requests:       ${result.requests.total.toLocaleString()} in ${result.duration.toFixed(1)}s`);
  console.log(`  RPS (avg):      ${result.requests.average.toLocaleString()}`);
  console.log(`  RPS (max):      ${result.requests.max.toLocaleString()}`);
  console.log(`  Latency (avg):  ${result.latency.average.toFixed(2)} ms`);
  console.log(`  Latency (p99):  ${(result.latency.p99).toFixed(2)} ms`);
  console.log(`  Latency (max):  ${result.latency.max} ms`);
  console.log(`  Throughput:     ${(result.throughput.average / 1024 / 1024).toFixed(2)} MB/s`);
  console.log(`  2xx:            ${result['2xx'] || 0}`);
  console.log(`  Non-2xx:        ${result['non2xx'] || 0}`);
  console.log('───────────────────────────────────────────────');
  console.log(`  Latency percentiles:`);
  for (const [p, v] of Object.entries(result.latency?.percentiles || {})) {
    console.log(`    p${p.padStart(2)}: ${v.toFixed(2)} ms`);
  }
  console.log('');
}

const RESULTS_DIR = path.join(__dirname, '..', 'results');

function saveResults(name, result) {
  if (!fs.existsSync(RESULTS_DIR)) {
    fs.mkdirSync(RESULTS_DIR, { recursive: true });
  }
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const f = `${name.replace(/[^a-z0-9]/gi, '_')}_${ts}.json`;
  fs.writeFileSync(path.join(RESULTS_DIR, f), JSON.stringify(result, null, 2));
  console.log(`  Results saved: results/${f}`);
}

// ── Main ──────────────────────────────────────────────────────

async function main() {
  const mode = args.includes('--both') ? 'both'
    : args.includes('--fastify') ? 'fastify'
    : 'binary';

  if (!fs.existsSync(PAYLOAD_BIN)) {
    console.log('Generating binary payload...');
    require('./generate-payload');
  }

  const binaryBody = fs.readFileSync(PAYLOAD_BIN);

  if (mode === 'binary' || mode === 'both') {
    console.log(`\n🔥 Benchmark: Binary Server (native http + DtoPool)`);
    console.log(`   ${CONNECTIONS} connections, ${DURATION}s duration`);
    try {
      const r = await runBenchmark({
        url: 'http://localhost:3001',
        body: binaryBody,
        headers: { 'Content-Type': 'application/octet-stream' },
      });
      formatResults('BINARY SERVER', r);
      saveResults('binary_server', r);
    } catch (err) {
      console.error('❌ Binary benchmark failed:', err.message);
      console.error('   Make sure binary-server is running on port 3001');
      console.error('   Start it with: npm run start:binary');
    }
  }

  if (mode === 'fastify' || mode === 'both') {
    console.log(`\n🔥 Benchmark: Fastify Server (JSON)`);
    console.log(`   ${CONNECTIONS} connections, ${DURATION}s duration`);
    try {
      const r = await runBenchmark({
        url: 'http://localhost:3002',
        body: PAYLOAD_JSON,
        headers: { 'Content-Type': 'application/json' },
      });
      formatResults('FASTIFY SERVER', r);
      saveResults('fastify_server', r);
    } catch (err) {
      console.error('❌ Fastify benchmark failed:', err.message);
      console.error('   Make sure fastify-server is running on port 3002');
      console.error('   Start it with: npm run start:fastify');
    }
  }

  if (mode === 'both') {
    console.log('\n═══════════════════════════════════════════════');
    console.log('  📊 COMPARISON SUMMARY');
    console.log('═══════════════════════════════════════════════');
    console.log('  Binary & Fastify results saved in results/');
    console.log('  Copy the tables into your article!');
  }
}

main().catch(console.error);
