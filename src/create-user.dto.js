/**
 * CreateUserDTO — binary view over a fixed-size Buffer.
 *
 * Layout (167 bytes total):
 *   [0]       firstName: string (1+32 bytes)
 *   [33]      lastName:  string (1+32 bytes)
 *   [66]      age:       uint8  (1 byte)
 *   [67]      email:     string (1+32 bytes)
 *   [100]     sex:       string (1+32 bytes)
 *   [133]     password:  string (1+32 bytes)
 *   [166]     active:    uint8  (1 byte)
 *
 * String encoding: 1 byte length prefix + up to 32 bytes UTF-8 content.
 * Reads are lazy — strings are only decoded when the getter is accessed.
 */

const SIZE = 167;

// Field offsets
const OFF_FIRSTNAME = 0;
const OFF_LASTNAME  = OFF_FIRSTNAME  + 33; // 33
const OFF_AGE       = OFF_LASTNAME   + 33; // 66
const OFF_EMAIL     = OFF_AGE        + 1;  // 67
const OFF_SEX       = OFF_EMAIL      + 33; // 100
const OFF_PASSWORD  = OFF_SEX        + 33; // 133
const OFF_ACTIVE    = OFF_PASSWORD   + 33; // 166

const MAX_STRING_LENGTH = 32;

// ── Internal helpers ──────────────────────────────────────────

function readString(buf, offset) {
  const len = buf.readUInt8(offset);
  return buf.toString('utf8', offset + 1, offset + 1 + len);
}

function writeString(buf, offset, value) {
  const str = String(value);
  const len = Buffer.byteLength(str, 'utf8');
  if (len > MAX_STRING_LENGTH) {
    throw new RangeError(
      `String exceeds max length of ${MAX_STRING_LENGTH} bytes`
    );
  }
  buf.writeUInt8(len, offset);
  buf.fill(0, offset + 1, offset + 1 + MAX_STRING_LENGTH);
  buf.write(str, offset + 1, len, 'utf8');
}

// ── Public accessors ──────────────────────────────────────────

function readFirstName(buf)  { return readString(buf, OFF_FIRSTNAME); }
function writeFirstName(buf, val) { writeString(buf, OFF_FIRSTNAME, val); }

function readLastName(buf)   { return readString(buf, OFF_LASTNAME); }
function writeLastName(buf, val)  { writeString(buf, OFF_LASTNAME, val); }

function readAge(buf)        { return buf.readUInt8(OFF_AGE); }
function writeAge(buf, val)  { buf.writeUInt8(val, OFF_AGE); }

function readEmail(buf)      { return readString(buf, OFF_EMAIL); }
function writeEmail(buf, val)     { writeString(buf, OFF_EMAIL, val); }

function readSex(buf)        { return readString(buf, OFF_SEX); }
function writeSex(buf, val)       { writeString(buf, OFF_SEX, val); }

function readPassword(buf)   { return readString(buf, OFF_PASSWORD); }
function writePassword(buf, val)  { writeString(buf, OFF_PASSWORD, val); }

function readActive(buf)     { return buf.readUInt8(OFF_ACTIVE) !== 0; }
function writeActive(buf, val)    { buf.writeUInt8(val ? 1 : 0, OFF_ACTIVE); }

// ── Public API ────────────────────────────────────────────────

/**
 * Create a lazy view-object over an existing buffer.
 * No allocations — only getters that read on demand.
 */
function createDTO(buf) {
  return {
    get firstName() { return readFirstName(buf); },
    set firstName(v) { writeFirstName(buf, v); },
    get lastName()  { return readLastName(buf); },
    set lastName(v)  { writeLastName(buf, v); },
    get age()       { return readAge(buf); },
    set age(v)       { writeAge(buf, v); },
    get email()     { return readEmail(buf); },
    set email(v)     { writeEmail(buf, v); },
    get sex()       { return readSex(buf); },
    set sex(v)       { writeSex(buf, v); },
    get password()  { return readPassword(buf); },
    set password(v)  { writePassword(buf, v); },
    get active()    { return readActive(buf); },
    set active(v)    { writeActive(buf, v); },
  };
}

/**
 * Write all fields into a buffer at once.
 * @returns {Buffer} the same buffer (for chaining).
 */
function writeToBuffer(
  buf, firstName, lastName, age, email, sex, password, active
) {
  writeFirstName(buf, firstName);
  writeLastName(buf, lastName);
  writeAge(buf, age);
  writeEmail(buf, email);
  writeSex(buf, sex);
  writePassword(buf, password);
  writeActive(buf, active);
  return buf;
}

module.exports = {
  SIZE,
  createDTO,
  writeToBuffer,
  // Also export low-level accessors for advanced use
  readFirstName,
  readLastName,
  readAge,
  readEmail,
  readSex,
  readPassword,
  readActive,
};
