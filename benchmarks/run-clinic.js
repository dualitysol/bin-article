/**
 * Clinic.js benchmark — profiles both servers and generates HTML visualisations.
 *
 * Prerequisites:
 *   npm install -g clinic autocannon
 *   or: npx clinic ...
 *
 * Usage:
 *   # Profile the binary server:
 *   node benchmarks/run-clinic.js --binary
 *
 *   # Profile the Fastify server:
 *   node benchmarks/run-clinic.js --fastify
 *
 *   # Profile both (default):
 *   node benchmarks/run-clinic.js
 *
 * Output:
 *   Creates .clinic/ folder with HTML flamegraphs and doctor reports.
 *   Open the .html files in a browser to visually compare GC pressure,
 *   event-loop latency, and CPU hot spots.
 */

const { execSync, spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const PORT_BINARY = 3001;
const PORT_FASTIFY = 3002;
const DURATION = 10;
const CONNECTIONS = 50;

const PAYLOAD_BIN = path.join(__dirname, '..', 'create-user-body.bin');
const PAYLOAD_JSON = JSON.stringify({
  firstName: 'John', lastName: 'Doe', age: 33,
  email: 'john@doe.com', sex: 'm', password: '123456', active: true,
});

const RESULTS_DIR = path.join(__dirname, '..', 'results', 'clinic');
const SERVER_DIR = path.join(__dirname, '..', 'src', 'servers');

// ── Helpers ───────────────────────────────────────────────────

function log(msg) {
  console.log(`  ${msg}`);
}

function checkTool(name) {
  try {
    execSync(`${name} --version`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function waitForPort(port, timeoutMs = 15000) {
  const http = require('http');
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      await new Promise((resolve, reject) => {
        const req = http.get(`http://localhost:${port}/health`, (res) => {
          resolve(res.statusCode);
        });
        req.on('error', reject);
        req.setTimeout(1000, () => { req.destroy(); reject(new Error('timeout')); });
      });
      return true;
    } catch {
      await new Promise(r => setTimeout(r, 300));
    }
  }
  return false;
}

function runClinicDoctor(label, serverFile, port, body, contentType) {
  return new Promise((resolve, reject) => {
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const outputDir = path.join(RESULTS_DIR, `${label}_${ts}`);
    fs.mkdirSync(outputDir, { recursive: true });

    log(`Starting clinic doctor for "${label}"...`);

    // 1. Launch server under clinic
    const serverPath = path.join(SERVER_DIR, serverFile);
    const clinic = spawn('npx', [
      'clinic', 'doctor',
      '--on-port', `autocannon -c ${CONNECTIONS} -d ${DURATION} -b '${body}' -H 'Content-Type: ${contentType}' http://localhost:${port}`,
      '--', 'node', serverPath
    ], {
      cwd: path.join(__dirname, '..'),
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PORT: String(port) },
    });

    let output = '';
    clinic.stdout.on('data', (d) => { output += d.toString(); });
    clinic.stderr.on('data', (d) => { output += d.toString(); });

    clinic.on('close', (code) => {
      log(`Clinic doctor finished (exit code: ${code})`);

      // Find the generated HTML file
      const htmlMatch = output.match(/(file:\/\/\/[^\s]+\.html)/);
      if (htmlMatch) {
        const htmlPath = htmlMatch[1].replace('file://', '');
        const destPath = path.join(outputDir, `${label}_doctor.html`);
        try {
          fs.copyFileSync(htmlPath, destPath);
          log(`HTML report saved: results/clinic/${label}_${ts}/${label}_doctor.html`);
        } catch (e) {
          log(`Could not copy HTML: ${e.message}`);
        }
      }

      // Save raw output
      fs.writeFileSync(path.join(outputDir, `${label}_output.txt`), output);
      log(`Raw output saved`);

      // Print summary
      const lines = output.split('\n').filter(l => l.includes('%') || l.includes('ms') || l.includes('GC') || l.includes('gc') || l.includes('latency'));
      if (lines.length > 0) {
        log('\n  Key findings from clinic doctor:');
        lines.slice(0, 10).forEach(l => log(`    ${l.trim()}`));
      }

      resolve({ code, output, outputDir });
    });

    clinic.on('error', reject);
  });
}

// ── Main ──────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);
  const mode = args.includes('--binary') ? 'binary'
    : args.includes('--fastify') ? 'fastify'
    : 'both';

  console.log('');
  console.log('═══════════════════════════════════════════════');
  console.log('  🔬 Clinic.js Performance Profiler');
  console.log('═══════════════════════════════════════════════');
  console.log('');
  console.log('  This will:');
  console.log('  1. Start each server wrapped in clinic doctor');
  console.log('  2. Run autocannon against it');
  console.log('  3. Generate interactive HTML flamegraphs');
  console.log('  4. Show GC & event-loop diagnostics');
  console.log('');

  if (!checkTool('npx')) {
    console.error('❌ npx not found. Install Node.js first.');
    process.exit(1);
  }

  fs.mkdirSync(RESULTS_DIR, { recursive: true });

  // Generate payload if needed
  if (!fs.existsSync(PAYLOAD_BIN)) {
    log('Generating binary payload...');
    require('./generate-payload');
  }

  const binBody = fs.readFileSync(PAYLOAD_BIN).toString('binary');
  // autocannon needs the raw body as a string or buffer for -b flag
  // We'll use the file path instead
  const binBodyPath = PAYLOAD_BIN;

  if (mode === 'binary' || mode === 'both') {
    console.log('\n📊 Profiling: Binary Server');
    console.log('───────────────────────────────────────────────');
    await runClinicDoctor(
      'binary',
      'binary-server.js',
      PORT_BINARY,
      `@${binBodyPath}`,  // autocannon -b @file reads from file
      'application/octet-stream'
    );
  }

  if (mode === 'fastify' || mode === 'both') {
    console.log('\n📊 Profiling: Fastify Server');
    console.log('───────────────────────────────────────────────');
    await runClinicDoctor(
      'fastify',
      'fastify-server.js',
      PORT_FASTIFY,
      PAYLOAD_JSON,
      'application/json'
    );
  }

  console.log('\n═══════════════════════════════════════════════');
  console.log('  ✅ Done!');
  console.log('');
  console.log('  📁 Open these HTML files in your browser:');
  const dirs = fs.readdirSync(RESULTS_DIR);
  for (const d of dirs.sort()) {
    const htmlFiles = fs.readdirSync(path.join(RESULTS_DIR, d)).filter(f => f.endsWith('.html'));
    for (const h of htmlFiles) {
      console.log(`     file://${path.join(RESULTS_DIR, d, h)}`);
    }
  }
  console.log('');
  console.log('  🔍 Look for:');
  console.log('     - GC pauses (purple/red bars)');
  console.log('     - Event loop latency');
  console.log('     - CPU hot spots in binary vs string parsing');
  console.log('     - Memory allocation patterns');
  console.log('');
}

main().catch(console.error);
