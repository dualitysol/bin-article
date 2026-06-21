/**
 * Unit tests for binary DTOs.
 *
 * Run: node tests/dto.test.js
 */

const CreateUserDTO = require('../src/create-user.dto');
const UserCreatedDTO = require('../src/user-created.dto');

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
  if (ok) { passed++; process.stdout.write('  ✅ '); }
  else { failed++; process.stdout.write('  ❌ '); }
  console.log(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

function assertThrows(fn, label) {
  let threw = false;
  try { fn(); } catch { threw = true; }
  if (threw) { passed++; process.stdout.write('  ✅ '); }
  else { failed++; process.stdout.write('  ❌ '); }
  console.log(`${label} — should throw`);
}

// ── Tests ─────────────────────────────────────────────────────

console.log('\n📋 DTO Tests\n');
console.log('─ CreateUserDTO ─\n');

// Test 1: CreateUserDTO layout
assertEqual(CreateUserDTO.SIZE, 167, 'CreateUserDTO.SIZE = 167');

// Test 2: Write and read via writeToBuffer + accessors
{
  const buf = Buffer.alloc(CreateUserDTO.SIZE);
  CreateUserDTO.writeToBuffer(buf, 'Alice', 'Smith', 28, 'alice@test.com', 'f', 'secret!', true);

  assertEqual(CreateUserDTO.readFirstName(buf), 'Alice', 'firstName = Alice');
  assertEqual(CreateUserDTO.readLastName(buf), 'Smith', 'lastName = Smith');
  assertEqual(CreateUserDTO.readAge(buf), 28, 'age = 28');
  assertEqual(CreateUserDTO.readEmail(buf), 'alice@test.com', 'email = alice@test.com');
  assertEqual(CreateUserDTO.readSex(buf), 'f', 'sex = f');
  assertEqual(CreateUserDTO.readPassword(buf), 'secret!', 'password = secret!');
  assertEqual(CreateUserDTO.readActive(buf), true, 'active = true');
}

// Test 3: createDTO view-object (lazy getters)
{
  const buf = Buffer.alloc(CreateUserDTO.SIZE);
  CreateUserDTO.writeToBuffer(buf, 'Bob', 'Brown', 35, 'bob@test.com', 'm', 'pass123', false);
  const dto = CreateUserDTO.createDTO(buf);

  assertEqual(dto.firstName, 'Bob', 'DTO getter firstName');
  assertEqual(dto.lastName, 'Brown', 'DTO getter lastName');
  assertEqual(dto.age, 35, 'DTO getter age');
  assertEqual(dto.email, 'bob@test.com', 'DTO getter email');
  assertEqual(dto.sex, 'm', 'DTO getter sex');
  assertEqual(dto.password, 'pass123', 'DTO getter password');
  assertEqual(dto.active, false, 'DTO getter active');
}

// Test 4: Max string length enforcement
{
  const buf = Buffer.alloc(CreateUserDTO.SIZE);
  const longStr = 'A'.repeat(40);
  assertThrows(() => {
    CreateUserDTO.writeToBuffer(buf, longStr, 'X', 1, 'x@x.com', 'm', 'p', true);
  }, 'Writing string > 32 bytes');
}

// Test 5: UserCreatedDTO
{
  const buf = Buffer.alloc(UserCreatedDTO.SIZE);
  UserCreatedDTO.writeToBuffer(buf, true, 'Operation completed');

  const dto = UserCreatedDTO.createDTO(buf);
  assertEqual(dto.success, true, 'UserCreated success = true');
  assertEqual(dto.message, 'Operation completed', 'UserCreated message');
}

// Test 6: UserCreated DTO serialization round-trip
{
  const buf = Buffer.alloc(UserCreatedDTO.SIZE);
  UserCreatedDTO.writeToBuffer(buf, false, 'Error: something went wrong');
  const dto = UserCreatedDTO.createDTO(buf);

  assertEqual(dto.success, false, 'UserCreated success = false');
  assertEqual(dto.message, 'Error: something went wrong', 'UserCreated error message');
}

// Test 7: Buffer reuse — write twice, read after each write
{
  const buf = Buffer.alloc(CreateUserDTO.SIZE);

  CreateUserDTO.writeToBuffer(buf, 'First', 'User', 10, 'a@a.com', 'm', 'one', true);
  assertEqual(CreateUserDTO.readFirstName(buf), 'First', 'First write, firstName');

  CreateUserDTO.writeToBuffer(buf, 'Second', 'User', 20, 'b@b.com', 'f', 'two', false);
  assertEqual(CreateUserDTO.readFirstName(buf), 'Second', 'After reuse, firstName updated');
  assertEqual(CreateUserDTO.readAge(buf), 20, 'After reuse, age updated');
  assertEqual(CreateUserDTO.readActive(buf), false, 'After reuse, active updated');
}

console.log(`\n${'─'.repeat(40)}`);
console.log(`Results: ${passed} passed, ${failed} failed out of ${passed + failed} tests`);
console.log(`${'─'.repeat(40)}\n`);

process.exit(failed > 0 ? 1 : 0);
