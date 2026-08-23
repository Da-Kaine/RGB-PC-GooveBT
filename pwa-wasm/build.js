const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const watPath = path.join(__dirname, 'govee.wat');
const wasmPath = path.join(__dirname, 'govee.wasm');

console.log('Compiling govee.wat to govee.wasm...');
execSync(`npx -p wabt wat2wasm "${watPath}" -o "${wasmPath}"`, { stdio: 'inherit' });

console.log('Verifying compiled WASM module...');
const wasmBuffer = fs.readFileSync(wasmPath);
WebAssembly.instantiate(wasmBuffer).then(({ instance }) => {
  const { calculate_checksum, build_power_cmd, build_color_cmd } = instance.exports;
  const memory = new Uint8Array(instance.exports.memory.buffer);

  // Test build_power_cmd ON (state=1)
  const len = build_power_cmd(0, 1);
  const packet = Array.from(memory.slice(0, len)).map(b => b.toString(16).padStart(2, '0')).join('');
  console.log('Power ON packet:', packet);

  // Check expected power packet: 3301010000000000000000000000000000000033
  if (packet === '3301010000000000000000000000000000000033') {
    console.log('WASM Verification successful!');
  } else {
    console.error('WASM Verification failed! Got:', packet);
    process.exit(1);
  }
}).catch(err => {
  console.error('WASM instantiation error:', err);
  process.exit(1);
});
