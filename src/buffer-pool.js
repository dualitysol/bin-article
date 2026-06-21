/**
 * BufferPool — zero-allocation object pool for fixed-size buffers.
 *
 * Pre-allocates a single large Buffer and splits it into fixed-size slots.
 * acquire() and release() are O(1) — no allocations during hot path.
 *
 * When the pool is exhausted, acquire() returns null instead of allocating,
 * allowing the server to respond with HTTP 503 and control backpressure.
 */
class BufferPool {
  /**
   * @param {number} slotSize  - Size of each buffer slot in bytes
   * @param {number} poolSize  - Number of slots to pre-allocate
   */
  constructor(slotSize, poolSize) {
    if (slotSize <= 0 || !Number.isInteger(slotSize)) {
      throw new TypeError('slotSize must be a positive integer');
    }
    if (poolSize <= 0 || !Number.isInteger(poolSize)) {
      throw new TypeError('poolSize must be a positive integer');
    }

    this.slotSize = slotSize;
    this.poolSize = poolSize;

    // Single contiguous allocation — one GC object instead of N
    this.buffer = Buffer.allocUnsafe(slotSize * poolSize);

    // Free-list as an array of slot indices (LIFO stack)
    this.freeList = new Array(poolSize);
    for (let i = 0; i < poolSize; i++) {
      this.freeList[i] = i;
    }
  }

  /**
   * Acquire a buffer slot from the pool.
   * @returns {{ buffer: Buffer, index: number } | null}
   */
  acquire() {
    if (this.freeList.length === 0) return null;

    const index = this.freeList.pop();
    const offset = index * this.slotSize;
    const buffer = this.buffer.subarray(offset, offset + this.slotSize);

    return { buffer, index };
  }

  /**
   * Return a buffer slot back to the pool.
   * @param {{ buffer: Buffer, index: number } | null} item
   */
  release(item) {
    if (item && typeof item.index === 'number') {
      this.freeList.push(item.index);
    }
  }

  /** Number of available slots */
  available() {
    return this.freeList.length;
  }

  /** True if the pool is exhausted */
  isExhausted() {
    return this.freeList.length === 0;
  }
}

module.exports = BufferPool;
