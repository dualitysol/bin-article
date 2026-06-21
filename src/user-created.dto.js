/**
 * UserCreatedDTO — binary view over a fixed-size Buffer.
 *
 * Layout (130 bytes total):
 *   [0]  success: uint8  (1 byte)
 *   [1]  message: string (1+128 bytes)
 *
 * Note: message size = 128 bytes to accommodate concatenated
 * fields (firstName + lastName + email + password, up to 4×32 bytes).
 */

const SIZE = 130;

const OFF_SUCCESS = 0;
const OFF_MESSAGE = 1;
const MESSAGE_MAX = 128;

// ── Accessors ─────────────────────────────────────────────────

function readSuccess(buf)  { return buf.readUInt8(OFF_SUCCESS) !== 0; }
function writeSuccess(buf, val) { buf.writeUInt8(val ? 1 : 0, OFF_SUCCESS); }

function readMessage(buf) {
  const len = buf.readUInt8(OFF_MESSAGE);
  return buf.toString('utf8', OFF_MESSAGE + 1, OFF_MESSAGE + 1 + len);
}

function writeMessage(buf, value) {
  const str = String(value);
  const len = Buffer.byteLength(str, 'utf8');
  if (len > MESSAGE_MAX) {
    throw new RangeError(`Message exceeds max length of ${MESSAGE_MAX} bytes`);
  }
  buf.writeUInt8(len, OFF_MESSAGE);
  buf.fill(0, OFF_MESSAGE + 1, OFF_MESSAGE + 1 + MESSAGE_MAX);
  buf.write(str, OFF_MESSAGE + 1, len, 'utf8');
}

// ── Public API ────────────────────────────────────────────────

function createDTO(buf) {
  return {
    get success() { return readSuccess(buf); },
    set success(v) { writeSuccess(buf, v); },
    get message() { return readMessage(buf); },
    set message(v) { writeMessage(buf, v); },
  };
}

function writeToBuffer(buf, success, message) {
  writeSuccess(buf, success);
  writeMessage(buf, message);
  return buf;
}

module.exports = {
  SIZE,
  createDTO,
  writeToBuffer,
};
