/**
 * Fastify server — standard JSON baseline for comparison.
 *
 * Every request triggers:
 *   - JSON.parse of the body (allocates strings, numbers, objects)
 *   - Allocation of a response object
 *   - JSON.stringify (template strings + serialisation)
 * All these allocations pressure the GC and cause latency spikes.
 *
 * Usage:
 *   node src/servers/fastify-server.js
 *   # Benchmark: autocannon -c 100 -d 15 -b '{"firstName":"Ivan","lastName":"Ivanov","age":33,"email":"ivan@ya.ru","sex":"m","password":"123456","active":true}' -H "Content-Type: application/json" http://localhost:3002
 */

const fastify = require('fastify')();

const PORT = process.env.PORT || 3002;

fastify.get('/health', async (request, reply) => {
  return { status: 'ok' };
});

fastify.post('/', async (request, reply) => {
  const { firstName, lastName, email, password } = request.body;

  // Random order from timestamp to prevent response caching
  const fields = [firstName, lastName, email, password];
  let state = Date.now();
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    state = (state * 48271) % 2147483647;
    const j = state % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const message = fields[order[0]] + fields[order[1]] + fields[order[2]] + fields[order[3]];

  return {
    success: true,
    message,
  };
});

const start = async () => {
  try {
    await fastify.listen({ port: PORT, host: '0.0.0.0' });
    console.log(`[fastify-server] listening on http://localhost:${PORT}`);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
};

start();
