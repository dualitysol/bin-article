/**
 * Unit tests for BufferPool.
 *
 * Run: node tests/buffer-pool.test.js
 */

const BufferPool = require('../src/buffer-pool');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    passed++;
    process.stdout.write('  ✅ ');
  } else {
    failed++;
    process.stdout.write('  ❌ ');
  }
  console.log(message);
}

function assertEqual(actual, expected, label) {
  const ok = actual === expected;
  if (ok) {
    passed++;
    process.stdout.write('  ✅ ');
  } else {
    failed++;
    process.stdout.write('  ❌ ');
  }
  console.log(`${label}: expected ${expected}, got ${actual}`);
}

// ── Tests ─────────────────────────────────────────────────────

console.log('\n📦 BufferPool Tests\n');

// Test 1: Create pool and acquire
{
  const pool = new BufferPool(100, 10);
  assertEqual(pool.available(), 10, 'Pool starts with 10 slots');
  assert(!pool.isExhausted(), 'Pool is not exhausted');
}

// Test 2: Acquire and release cycle
{
  const pool = new BufferPool(100, 3);
  const item = pool.acquire();
  assert(item !== null, 'Acquire returns an item');
  assert(item.buffer instanceof Buffer, 'Item has a buffer');
  assertEqual(item.buffer.length, 100, 'Buffer has correct size');
  assertEqual(typeof item.index, 'number', 'Item has an index');
  assertEqual(pool.available(), 2, 'Available decreased after acquire');

  pool.release(item);
  assertEqual(pool.available(), 3, 'Available restored after release');
}

// Test 3: Pool exhaustion
{
  const pool = new BufferPool(10, 2);
  const a = pool.acquire();
  const b = pool.acquire();
  const c = pool.acquire();
  assert(a !== null, 'First acquire succeeds');
  assert(b !== null, 'Second acquire succeeds');
  assert(c === null, 'Third acquire returns null (exhausted)');
  assert(pool.isExhausted(), 'Pool reports exhausted');
}

// Test 4: Buffers are independent (no cross-contamination)
{
  const pool = new BufferPool(10, 2);
  const a = pool.acquire();
  const b = pool.acquire();

  a.buffer.write('HELLO');
  b.buffer.write('WORLD');

  assertEqual(a.buffer.toString(), 'HELLO', 'Buffer A has its own data');
  assertEqual(b.buffer.toString(), 'WORLD', 'Buffer B has its own data');
}

// Test 5: Release null/undefined is safe
{
  const pool = new BufferPool(10, 2);
  pool.release(null);
  pool.release(undefined);
  pool.release({});
  assertEqual(pool.available(), 2, 'Releasing invalid items does nothing');
}

// Test 6: Huge pool
{
  const pool = new BufferPool(1024, 100000);
  assertEqual(pool.available(), 100000, '100k slots pre-allocated');
  const item = pool.acquire();
  assert(item !== null, 'Acquire from large pool works');
  assertEqual(item.buffer.length, 1024, 'Buffer size is correct');
}

// Test 7: Invalid constructor args
{
  let threw = false;
  try { new BufferPool(-1, 10); } catch { threw = true; }
  assert(threw, 'Negative slotSize throws');

  threw = false;
  try { new BufferPool(10, 0); } catch { threw = true; }
  assert(threw, 'Zero poolSize throws');
}

// ── Summary ───────────────────────────────────────────────────

console.log(`\n${'─'.repeat(40)}`);
console.log(`Results: ${passed} passed, ${failed} failed out of ${passed + failed} tests`);
console.log(`${'─'.repeat(40)}\n`);

process.exit(failed > 0 ? 1 : 0);
