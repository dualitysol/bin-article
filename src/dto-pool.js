/**
 * DtoPool — zero-allocation pool of pre-created DTO objects.
 *
 * Pre-allocates a single large Buffer, splits it into fixed-size slots,
 * and creates one DTO view-object per slot. All DTOs are created ONCE
 * during construction and reused across requests.
 *
 * acquire() returns a pre-made { dto, buf } pair — zero heap allocations.
 * The DTO's getters read directly from `buf` (a subarray of the pool's
 * underlying Buffer). When request data is written into `buf`, the DTO
 * transparently reflects the new data.
 *
 * Usage:
 *   const pool = new DtoPool(CreateUserDTO.createDTO, CreateUserDTO.SIZE, 50000);
 *   const { dto, buf } = pool.acquire();
 *   // write request body into buf
 *   const email = dto.email;      // ← getter reads from buf, zero alloc
 *   pool.release({ dto, buf });
 */

class DtoPool {
  /**
   * @param {Function} createDtoFn  - Function that creates a DTO view over a Buffer
   *                                   (e.g. CreateUserDTO.createDTO or UserCreatedDTO.createDTO)
   * @param {number}   slotSize     - Size of each buffer slot in bytes
   * @param {number}   poolSize     - Number of DTO+Buffer pairs to pre-allocate
   */
  constructor(createDtoFn, slotSize, poolSize) {
    if (typeof createDtoFn !== 'function') {
      throw new TypeError('createDtoFn must be a function');
    }
    if (slotSize <= 0 || !Number.isInteger(slotSize)) {
      throw new TypeError('slotSize must be a positive integer');
    }
    if (poolSize <= 0 || !Number.isInteger(poolSize)) {
      throw new TypeError('poolSize must be a positive integer');
    }

    this.slotSize = slotSize;
    this.poolSize = poolSize;

    // Single contiguous allocation — one large Buffer
    this.buffer = Buffer.allocUnsafe(slotSize * poolSize);

    // Pre-create all DTOs — each permanently bound to its buffer slot
    this.freeList = new Array(poolSize);
    for (let i = 0; i < poolSize; i++) {
      const offset = i * slotSize;
      const buf = this.buffer.subarray(offset, offset + slotSize);
      const dto = createDtoFn(buf);
      this.freeList[i] = { dto, buf, index: i };
    }
  }

  /**
   * Acquire a pre-created DTO+Buffer pair from the pool.
   * @returns {{ dto: Object, buf: Buffer, index: number } | null}
   */
  acquire() {
    if (this.freeList.length === 0) return null;
    return this.freeList.pop();
  }

  /**
   * Return a DTO+Buffer pair back to the pool.
   * @param {{ dto: Object, buf: Buffer, index: number } | null} item
   */
  release(item) {
    if (item && typeof item.index === 'number') {
      this.freeList.push(item);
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

module.exports = DtoPool;
