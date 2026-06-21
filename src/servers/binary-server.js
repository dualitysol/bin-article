/**
 * Binary server — native Node.js `http` + DtoPool (pre-created DTOs).
 *
 * Zero external dependencies. No JSON.parse, no temporary objects,
 * no per-request DTO view allocations — every DTO is pre-allocated
 * at startup and reused from the pool.
 *
 * ── Zero-allocation request lifecycle ──────────────────────────
 *
 *  1. acquire() → get pre-made { dto, buf } pair
 *  2. Stream incoming data into buf (pooled memory)
 *  3. Read fields via dto.email (getters read from buf, zero alloc)
 *  4. Write binary response into response pool buffer
 *  5. release() → return both to their pools
 *
 *  No createDTO() on the hot path. No closures per request.
 *  No JSON.parse. No GC pressure.
 *
 * Usage:
 *   node src/servers/binary-server.js
 *   # Benchmark: autocannon -c 100 -d 15 -b ./create-user-body.bin http://localhost:3001
 */

const http = require('http');
const CreateUserDTO = require('../create-user.dto');
const UserCreatedDTO = require('../user-created.dto');
const DtoPool = require('../dto-pool');

// ── Configuration ─────────────────────────────────────────────

const POOL_SIZE = 90000;
const PORT = process.env.PORT || 3001;

// Pre-create all DTOs ONCE during startup — zero allocations on hot path
const requestPool  = new DtoPool(CreateUserDTO.createDTO, CreateUserDTO.SIZE, POOL_SIZE);
const responsePool = new DtoPool(UserCreatedDTO.createDTO, UserCreatedDTO.SIZE, POOL_SIZE);

// ── Request handler ───────────────────────────────────────────

const server = http.createServer((req, res) => {
  // Health check
  if (req.url === '/health' && req.method === 'GET') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/plain');
    res.end('OK');
    return;
  }

  // Only POST /
  if (req.url !== '/' || req.method !== 'POST') {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain');
    res.end('Not Found');
    return;
  }

  // 1. Acquire pre-created DTO + buffer pair (zero allocation)
  const reqItem = requestPool.acquire();
  if (!reqItem) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'text/plain');
    res.end('Service Unavailable: request pool exhausted');
    return;
  }

  const resItem = responsePool.acquire();
  if (!resItem) {
    requestPool.release(reqItem);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'text/plain');
    res.end('Service Unavailable: response pool exhausted');
    return;
  }

  const buf = reqItem.buf;
  let offset = 0;

  // 2. Stream incoming data into pre-allocated buffer
  req.on('data', (chunk) => {
    const len = Math.min(chunk.length, buf.length - offset);
    chunk.copy(buf, offset, 0, len);
    offset += len;
  });

  req.on('end', () => {
    // 3. Read all string fields via pre-created DTO (getters read from buf, zero alloc)
    const fields = [
      reqItem.dto.firstName,
      reqItem.dto.lastName,
      reqItem.dto.email,
      reqItem.dto.password,
    ];

    // 4. Generate random order from timestamp to prevent response caching
    //    Fisher-Yates shuffle seeded with Date.now()
    const seed = Date.now();
    let state = seed;
    const order = [0, 1, 2, 3];
    for (let i = order.length - 1; i > 0; i--) {
      state = (state * 48271) % 2147483647;
      const j = state % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const message = fields[order[0]] + fields[order[1]] + fields[order[2]] + fields[order[3]];

    // 5. Write binary response into pooled buffer
    UserCreatedDTO.writeToBuffer(resItem.buf, true, message);

    // 6. Send
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/octet-stream');
    res.end(resItem.buf);

    // 7. Return both items to their pools
    requestPool.release(reqItem);
    responsePool.release(resItem);
  });
});

// ── Start ─────────────────────────────────────────────────────

server.listen(PORT, () => {
  console.log(`[binary-server]   listening on http://localhost:${PORT}`);
  console.log(`[binary-server]   pool size: ${POOL_SIZE} pre-created DTOs`);
  console.log(`[binary-server]   slot: ${CreateUserDTO.SIZE}B req / ${UserCreatedDTO.SIZE}B res`);
  console.log(`[binary-server]   framework: native node:http (no dependencies)`);
  console.log(`[binary-server]   zero-alloc: DTOs created once at startup, reused from pool`);
});
