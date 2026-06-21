/**
 * Generate a binary payload file for benchmarking the binary server.
 *
 * Usage:
 *   node benchmarks/generate-payload.js
 *   # Creates create-user-body.bin in the project root
 */

const path = require('path');
const fs = require('fs');
const CreateUserDTO = require('../src/create-user.dto');

const buf = Buffer.alloc(CreateUserDTO.SIZE);
CreateUserDTO.writeToBuffer(
  buf,
  'John',          // firstName
  'Doe',        // lastName
  33,              // age
  'john@doe.com',    // email
  'm',             // sex
  '123456',        // password
  true             // active
);

const outputPath = path.join(__dirname, '..', 'create-user-body.bin');
fs.writeFileSync(outputPath, buf);

console.log(`✅ Payload written: ${outputPath}`);
console.log(`   Size: ${buf.length} bytes`);
console.log(`   Fields: firstName="John", lastName="Doe", age=33, email="john@doe.com", password="123456"`);
