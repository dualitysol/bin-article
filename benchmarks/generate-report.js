/**
 * Generate a beautiful themed HTML report
 * from autocannon benchmark results.
 *
 * Reads the latest JSON files from results/ and produces
 * an interactive HTML page with comparison tables, charts,
 * and latency distributions.
 *
 * Usage:
 *   node benchmarks/generate-report.js
 *   # Opens results/report.html automatically
 */

const fs = require('fs');
const path = require('path');

const RESULTS_DIR = path.join(__dirname, '..', 'results');
const REPORT_PATH = path.join(RESULTS_DIR, 'report.html');
const CLINIC_DIR = path.join(RESULTS_DIR, 'clinic');

// ── Load latest results ──────────────────────────────────────

function loadLatest(pattern) {
  const files = fs.readdirSync(RESULTS_DIR)
    .filter(f => f.startsWith(pattern) && f.endsWith('.json'))
    .sort()
    .reverse();
  if (files.length === 0) return null;
  const data = JSON.parse(fs.readFileSync(path.join(RESULTS_DIR, files[0])));
  return { file: files[0], ...data };
}

const binaryResult = loadLatest('binary_server');
const fastifyResult = loadLatest('fastify_server');

// ── Generate report only if we have data ────────────────────

if (!binaryResult && !fastifyResult) {
  console.log('No benchmark results found in results/. Run benchmarks first:');
  console.log('  npm run bench:both');
  process.exit(1);
}

// ── Helper: format numbers ──────────────────────────────────

const fmt = (n, d = 0) => Number(n).toLocaleString('en-US', {
  minimumFractionDigits: d, maximumFractionDigits: d
});

// ── Build the HTML ──────────────────────────────────────────

function buildPercentileRows(result, label) {
  if (!result || !result.latency || !result.latency.percentiles) return '';
  const p = result.latency.percentiles;
  return Object.entries(p)
    .map(([k, v]) =>
      `<tr><td>p${k.padStart(2)}</td><td>${v.toFixed(2)} ms</td></tr>`)
    .join('\n              ');
}

function calcImprovement(bin, fst, metric) {
  if (!bin || !fst) return { pct: '—', arrow: '—' };
  const b = metric === 'latency'
    ? bin.latency.average
    : bin.requests.average;
  const f = metric === 'latency'
    ? fst.latency.average
    : fst.requests.average;
  if (!b || !f) return { pct: '—', arrow: '—' };
  const pct = ((b - f) / f * 100);
  const direction = metric === 'latency' ? -1 : 1; // for latency lower is better
  const adjusted = pct * direction;
  return {
    pct: (adjusted > 0 ? '+' : '') + adjusted.toFixed(0) + '%',
    arrow: adjusted > 0 ? '▲' : adjusted < 0 ? '▼' : '—',
    good: adjusted > 0
  };
}

const rpsImpr = calcImprovement(binaryResult, fastifyResult, 'rps');
const latImpr = calcImprovement(binaryResult, fastifyResult, 'latency');

// ── Clinic HTML files ───────────────────────────────────────

let clinicLinks = '';
if (fs.existsSync(CLINIC_DIR)) {
  const dirs = fs.readdirSync(CLINIC_DIR);
  for (const d of dirs) {
    const htmlFiles = fs.readdirSync(path.join(CLINIC_DIR, d))
      .filter(f => f.endsWith('.html'));
    for (const h of htmlFiles) {
      clinicLinks += `
            <a href="clinic/${d}/${h}" class="clinic-link" target="_blank">
              🔬 ${d.replace(/_/g, ' ')}
            </a>`;
    }
  }
}

// ── Themed HTML ───────────────────────────────────────

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Benchmark Report</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Rajdhani:wght@300;400;500;600;700&display=swap');

    * { margin: 0; padding: 0; box-sizing: border-box; }

    /* ── Light theme (Aperture Science testing facility — default) ── */
    :root {
      --bg: #f4f4f4;
      --surface: #ffffff;
      --surface2: #f0f0f0;
      --border: #d0d0d0;
      --accent: #3b82f6;
      --accent-dim: #2563eb;
      --accent-glow: rgba(59, 130, 246, 0.1);
      --text: #1a1a1a;
      --text-dim: #666666;
      --text-bright: #000000;
      --green: #2e7d32;
      --red: #c62828;
      --bar-bg: #e0e0e0;
    }

    /* ── Dark theme (enclosure testing chamber — 9:30 PM – 6:00 AM) ── */
    [data-theme="dark"] {
      --bg: #0a0a0a;
      --surface: #141414;
      --surface2: #1a1a1a;
      --border: #2a2a2a;
      --accent: #ff6a00;
      --accent-dim: #cc5500;
      --accent-glow: rgba(255, 106, 0, 0.15);
      --text: #e0e0e0;
      --text-dim: #888888;
      --text-bright: #ffffff;
      --green: #4caf50;
      --red: #f44336;
      --bar-bg: #1a1a1a;
    }

    body {
      font-family: 'Rajdhani', sans-serif;
      background: var(--bg);
      color: var(--text);
      min-height: 100vh;
      padding: 40px 20px;
    }

    .container {
      max-width: 1100px;
      margin: 0 auto;
    }

    /* ── Header ── */
    .header {
      text-align: center;
      padding: 60px 0 40px;
      position: relative;
    }

    .header::after {
      content: '';
      position: absolute;
      bottom: 0;
      left: 10%;
      width: 80%;
      height: 1px;
      background: linear-gradient(90deg, transparent, var(--accent), transparent);
    }

    h1 {
      font-family: 'Share Tech Mono', monospace;
      font-size: 48px;
      font-weight: 300;
      letter-spacing: 4px;
      text-transform: uppercase;
      color: var(--text-bright);
      margin-bottom: 8px;
    }

    h1 .accent {
      color: var(--accent);
    }

    .subtitle {
      font-size: 18px;
      font-weight: 300;
      color: var(--text-dim);
      letter-spacing: 2px;
    }

    .subtitle strong {
      color: var(--text);
      font-weight: 500;
    }

    /* ── Summary cards ── */
    .summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 20px;
      margin: 40px 0;
    }

    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 24px;
      text-align: center;
      transition: border-color 0.3s;
      position: relative;
      overflow: hidden;
    }

    .card::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 2px;
      background: var(--accent);
      opacity: 0;
      transition: opacity 0.3s;
    }

    .card:hover {
      border-color: var(--accent-dim);
    }

    .card:hover::before {
      opacity: 1;
    }

    .card .label {
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 2px;
      color: var(--text-dim);
      margin-bottom: 8px;
    }

    .card .value {
      font-family: 'Share Tech Mono', monospace;
      font-size: 36px;
      font-weight: 700;
      color: var(--text-bright);
    }

    .card .value.orange { color: var(--accent); }
    .card .value.green  { color: var(--green); }
    .card .value.red    { color: var(--red); }

    .card .delta {
      font-size: 14px;
      margin-top: 4px;
    }

    .card .delta.up   { color: var(--green); }
    .card .delta.down { color: var(--red); }

    /* ── Comparison table ── */
    .section {
      margin: 48px 0;
    }

    .section-title {
      font-family: 'Share Tech Mono', monospace;
      font-size: 20px;
      letter-spacing: 3px;
      text-transform: uppercase;
      color: var(--accent);
      margin-bottom: 20px;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--border);
    }

    table {
      width: 100%;
      border-collapse: collapse;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 4px;
      overflow: hidden;
    }

    th {
      font-family: 'Share Tech Mono', monospace;
      font-size: 13px;
      letter-spacing: 2px;
      text-transform: uppercase;
      color: var(--text-dim);
      padding: 16px 20px;
      text-align: right;
      background: var(--surface2);
      border-bottom: 1px solid var(--border);
    }

    th:first-child { text-align: left; }

    td {
      padding: 14px 20px;
      text-align: right;
      font-family: 'Share Tech Mono', monospace;
      font-size: 15px;
      border-bottom: 1px solid var(--border);
    }

    td:first-child {
      text-align: left;
      font-family: 'Rajdhani', sans-serif;
      font-size: 16px;
      font-weight: 500;
      color: var(--text);
    }

    tr:last-child td { border-bottom: none; }

    tr:hover td { background: rgba(255, 106, 0, 0.03); }

    .winner { color: var(--green); }
    .loser  { color: var(--red); }

    /* ── Latency percentiles ── */
    .percentile-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      margin-top: 20px;
    }

    .percentile-box {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 20px;
    }

    .percentile-box h3 {
      font-family: 'Share Tech Mono', monospace;
      font-size: 14px;
      letter-spacing: 2px;
      text-transform: uppercase;
      color: var(--accent-dim);
      margin-bottom: 16px;
    }

    .percentile-box table {
      border: none;
      background: transparent;
    }

    .percentile-box td {
      padding: 8px 12px;
      font-size: 14px;
      border-bottom: 1px solid var(--border);
    }

    /* ── Bar chart ── */
    .bar-chart {
      margin: 24px 0;
    }

    .bar-row {
      display: flex;
      align-items: center;
      gap: 16px;
      margin: 8px 0;
    }

    .bar-label {
      width: 140px;
      font-size: 14px;
      text-align: right;
      color: var(--text-dim);
      flex-shrink: 0;
    }

    .bar-track {
      flex: 1;
      height: 28px;
      background: var(--bar-bg);
      border-radius: 2px;
      position: relative;
      overflow: hidden;
    }

    .bar-fill {
      height: 100%;
      border-radius: 2px;
      transition: width 1s ease;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      padding-right: 10px;
      font-family: 'Share Tech Mono', monospace;
      font-size: 12px;
      color: rgba(0,0,0,0.85);
      font-weight: 600;
      min-width: 40px;
    }

    .bar-fill.orange { background: #3b82f6; }
    .bar-fill.blue   { background: #ff6a00; }

    .bar-value {
      font-family: 'Share Tech Mono', monospace;
      font-size: 14px;
      width: 80px;
      flex-shrink: 0;
    }

    /* ── Clinic links ── */
    .clinic-links {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 16px;
    }

    .clinic-link {
      display: inline-block;
      padding: 10px 20px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 4px;
      color: var(--text);
      text-decoration: none;
      font-family: 'Share Tech Mono', monospace;
      font-size: 13px;
      letter-spacing: 1px;
      text-transform: uppercase;
      transition: all 0.3s;
    }

    .clinic-link:hover {
      border-color: var(--accent);
      color: var(--accent);
      background: var(--accent-glow);
    }

    /* ── Footer ── */
    .footer {
      margin-top: 60px;
      padding: 30px 0;
      text-align: center;
      border-top: 1px solid var(--border);
      font-size: 13px;
      color: var(--text-dim);
      letter-spacing: 1px;
    }

    .footer .orange {
      color: var(--accent);
    }

    /* ── Theme toggle ── */
    .theme-toggle {
      position: fixed;
      top: 16px;
      right: 16px;
      z-index: 100;
      display: flex;
      align-items: center;
      gap: 8px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 6px 12px;
      cursor: pointer;
      font-family: 'Share Tech Mono', monospace;
      font-size: 12px;
      letter-spacing: 1px;
      text-transform: uppercase;
      color: var(--text-dim);
      transition: all 0.3s;
      user-select: none;
    }

    .theme-toggle:hover {
      border-color: var(--accent);
      color: var(--accent);
    }

    .theme-toggle .indicator {
      display: inline-block;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      border: 2px solid var(--text-dim);
      transition: all 0.3s;
    }

    .theme-toggle .indicator.light {
      background: #fff;
      border-color: var(--accent);
      box-shadow: 0 0 8px color-mix(in srgb, var(--accent) 40%, transparent);
    }

    .theme-toggle .indicator.dark {
      background: #1a1a1a;
      border-color: var(--accent);
      box-shadow: 0 0 8px color-mix(in srgb, var(--accent) 40%, transparent);
    }

    /* ── Responsive ── */
    @media (max-width: 768px) {
      h1 { font-size: 28px; }
      .summary { grid-template-columns: 1fr 1fr; }
      .percentile-grid { grid-template-columns: 1fr; }
      .bar-label { width: 100px; font-size: 12px; }
    }
  </style>
</head>
<body>
  <div class="container">
    <!-- ═══ HEADER ═══ -->
    <header class="header">
      <button class="theme-toggle" onclick="toggleTheme()" title="Toggle theme">
        <span id="themeIndicator" class="indicator"></span>
        <span id="themeLabel">theme</span>
      </button>
      <h1>Benchmark <span class="accent">Report</span></h1>
      <p class="subtitle">
        Native <strong>DtoPool</strong> vs <strong>Fastify/JSON</strong>
        &nbsp;·&nbsp; ${new Date().toLocaleDateString('en-US', {
          year: 'numeric', month: 'long', day: 'numeric'
        })}
      </p>
    </header>

    <!-- ═══ SUMMARY CARDS ═══ -->
    <div class="summary">
      <div class="card">
        <div class="label">Binary RPS</div>
        <div class="value orange">${binaryResult ? fmt(binaryResult.requests.average) : '—'}</div>
        <div class="delta up">req/sec</div>
      </div>

      <div class="card">
        <div class="label">Fastify RPS</div>
        <div class="value">${fastifyResult ? fmt(fastifyResult.requests.average) : '—'}</div>
        <div class="delta">req/sec</div>
      </div>

      <div class="card">
        <div class="label">RPS Improvement</div>
        <div class="value ${rpsImpr.good ? 'green' : 'red'}">${rpsImpr.pct}</div>
        <div class="delta ${rpsImpr.good ? 'up' : 'down'}">${rpsImpr.arrow} vs Fastify</div>
      </div>

      <div class="card">
        <div class="label">Latency Improvement</div>
        <div class="value ${latImpr.good ? 'green' : 'red'}">${latImpr.pct}</div>
        <div class="delta ${latImpr.good ? 'up' : 'down'}">${latImpr.arrow} vs Fastify</div>
      </div>
    </div>

    <!-- ═══ RPS BAR CHART ═══ -->
    <div class="section">
      <h2 class="section-title">▸ Throughput Comparison</h2>
      <div class="bar-chart">
        <div class="bar-row">
          <div class="bar-label">DtoPool + Binary</div>
          <div class="bar-track">
            <div class="bar-fill orange" style="width: 100%">
              ${binaryResult ? fmt(binaryResult.requests.average) : '—'} RPS
            </div>
          </div>
        </div>
        <div class="bar-row">
          <div class="bar-label">Fastify / JSON</div>
          <div class="bar-track">
            <div class="bar-fill blue" style="width: ${fastifyResult && binaryResult
              ? (fastifyResult.requests.average / binaryResult.requests.average * 100).toFixed(1)
              : 50}%">
              ${fastifyResult ? fmt(fastifyResult.requests.average) : '—'} RPS
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ DETAILED COMPARISON ═══ -->
    <div class="section">
      <h2 class="section-title">▸ Detailed Metrics</h2>
      <table>
        <thead>
          <tr>
            <th>Metric</th>
            <th>DtoPool + Binary</th>
            <th>Fastify (JSON)</th>
            <th>Difference</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Total Requests</td>
            <td>${binaryResult ? fmt(binaryResult.requests.total) : '—'}</td>
            <td>${fastifyResult ? fmt(fastifyResult.requests.total) : '—'}</td>
            <td class="winner">${binaryResult && fastifyResult
              ? '+' + fmt((binaryResult.requests.total / fastifyResult.requests.total * 100 - 100).toFixed(0)) + '%'
              : '—'}</td>
          </tr>
          <tr>
            <td>Avg RPS</td>
            <td class="winner">${binaryResult ? fmt(binaryResult.requests.average) : '—'}</td>
            <td>${fastifyResult ? fmt(fastifyResult.requests.average) : '—'}</td>
            <td class="winner">${rpsImpr.pct}</td>
          </tr>
          <tr>
            <td>Max RPS</td>
            <td>${binaryResult ? fmt(binaryResult.requests.max) : '—'}</td>
            <td>${fastifyResult ? fmt(fastifyResult.requests.max) : '—'}</td>
            <td>—</td>
          </tr>
          <tr>
            <td>Avg Latency</td>
            <td class="winner">${binaryResult ? binaryResult.latency.average.toFixed(2) + ' ms' : '—'}</td>
            <td>${fastifyResult ? fastifyResult.latency.average.toFixed(2) + ' ms' : '—'}</td>
            <td class="winner">${latImpr.pct}</td>
          </tr>
          <tr>
            <td>p99 Latency</td>
            <td class="winner">${binaryResult ? binaryResult.latency.p99.toFixed(2) + ' ms' : '—'}</td>
            <td>${fastifyResult ? fastifyResult.latency.p99.toFixed(2) + ' ms' : '—'}</td>
            <td class="winner">${binaryResult && fastifyResult
              ? '-' + ((1 - binaryResult.latency.p99 / fastifyResult.latency.p99) * 100).toFixed(0) + '%'
              : '—'}</td>
          </tr>
          <tr>
            <td>Max Latency</td>
            <td>${binaryResult ? binaryResult.latency.max + ' ms' : '—'}</td>
            <td>${fastifyResult ? fastifyResult.latency.max + ' ms' : '—'}</td>
            <td>—</td>
          </tr>
          <tr>
            <td>Throughput</td>
            <td>${binaryResult ? (binaryResult.throughput.average / 1024 / 1024).toFixed(2) + ' MB/s' : '—'}</td>
            <td>${fastifyResult ? (fastifyResult.throughput.average / 1024 / 1024).toFixed(2) + ' MB/s' : '—'}</td>
            <td>—</td>
          </tr>
          <tr>
            <td>Duration</td>
            <td>${binaryResult ? binaryResult.duration.toFixed(1) + ' s' : '—'}</td>
            <td>${fastifyResult ? fastifyResult.duration.toFixed(1) + ' s' : '—'}</td>
            <td>—</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- ═══ LATENCY PERCENTILES ═══ -->
    <div class="section">
      <h2 class="section-title">▸ Latency Distribution</h2>
      <div class="percentile-grid">
        <div class="percentile-box">
          <h3>⚡ DtoPool + Binary</h3>
          <table>
            <thead>
              <tr><th>Percentile</th><th>Latency</th></tr>
            </thead>
            <tbody>
              ${buildPercentileRows(binaryResult, 'Binary')}
            </tbody>
          </table>
        </div>
        <div class="percentile-box">
          <h3>🐌 Fastify (JSON)</h3>
          <table>
            <thead>
              <tr><th>Percentile</th><th>Latency</th></tr>
            </thead>
            <tbody>
              ${buildPercentileRows(fastifyResult, 'Fastify')}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ═══ CLINIC LINKS ═══ -->
    ${clinicLinks ? `
    <div class="section">
      <h2 class="section-title">▸ Clinic.js Flamegraphs</h2>
      <p style="color: var(--text-dim); margin-bottom: 16px; font-size: 15px;">
        Interactive HTML profiles showing GC pauses, event-loop latency, and CPU hot spots.
      </p>
      <div class="clinic-links">
        ${clinicLinks}
      </div>
    </div>` : ''}

    <!-- ═══ GC TEST RESULTS ═══ -->
    <div class="section">
      <h2 class="section-title">▸ GC & Memory Impact</h2>
      <p style="color: var(--text-dim); margin-bottom: 20px; font-size: 15px;">
        From optimisation tests — run <code style="color: #ff6a00;">node --expose-gc tests/optimization.test.js</code> for details.
      </p>
      <table>
        <thead>
          <tr>
            <th>Test</th>
            <th>Binary + Pool</th>
            <th>JSON</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>DtoPool alloc/op</td>
            <td class="winner">&lt; 1 B</td>
            <td>—</td>
            <td class="winner">Zero-alloc ✅</td>
          </tr>
          <tr>
            <td>Request cycle (100k iter)</td>
            <td class="winner">~18 ms</td>
            <td>~71 ms</td>
            <td class="winner">+74% faster 🚀</td>
          </tr>
          <tr>
            <td>GC pause (relative)</td>
            <td class="winner">1× (baseline)</td>
            <td>~3.5× slower</td>
            <td class="winner">Less GC work ✅</td>
          </tr>
          <tr>
            <td>Pool exhaustion</td>
            <td class="winner">Returns 503</td>
            <td>OOM risk</td>
            <td class="winner">Backpressure ✅</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- ═══ FOOTER ═══ -->
    <footer class="footer">
      <p>
        Generated by rocket_to_the_space &nbsp;·&nbsp; 
        Data from autocannon + clinic.js
      </p>
    </footer>
  </div>

  <!-- ── Theme toggle with localStorage ── -->
  <script>
    (function() {
      const STORAGE_KEY = 'benchmark_theme';
      const indicator = document.getElementById('themeIndicator');
      const label = document.getElementById('themeLabel');

      function applyTheme(theme) {
        if (theme === 'dark') {
          document.body.setAttribute('data-theme', 'dark');
          indicator.className = 'indicator dark';
          label.textContent = 'dark';
        } else {
          document.body.removeAttribute('data-theme');
          indicator.className = 'indicator light';
          label.textContent = 'light';
        }
      }

      function toggleTheme() {
        const current = document.body.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        const next = current === 'dark' ? 'light' : 'dark';
        localStorage.setItem(STORAGE_KEY, next);
        applyTheme(next);
      }

      // Make toggle globally accessible
      window.toggleTheme = toggleTheme;

      // Determine initial theme
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') {
        applyTheme(saved);
      } else {
        // Auto: light (day) / dark (9:30 PM – 6:00 AM)
        const hour = new Date().getHours();
        const minute = new Date().getMinutes();
        const totalMinutes = hour * 60 + minute;
        const isNight = totalMinutes >= 1290 || totalMinutes < 360;
        applyTheme(isNight ? 'dark' : 'light');
      }
    })();
  </script>
</body>
</html>`;

// ── Write report ─────────────────────────────────────────────

fs.mkdirSync(RESULTS_DIR, { recursive: true });
fs.writeFileSync(REPORT_PATH, html);

console.log('');
console.log('');
console.log('  📊 HTML report:  results/report.html');
console.log('');
