// Decrypt eloshapes.com .glb 3D model files
// Usage: node decrypt_glb.js <url or path to encrypted .glb>
//
// The WASM module generates a static 32-byte AES-256-GCM key.
// The .glb file format is:
//   bytes 0-11:  12-byte IV/nonce
//   bytes 12-27: 16-byte authentication tag
//   bytes 28+:    encrypted data

const fs = require('fs');
const crypto = require('crypto');

// Base64-encoded WebAssembly from the JS (constant "Tw")
const WASM_BASE64 = "AGFzbQEAAAABBQFgAX8AAwIBAAUDAQABBw4CBm1lbW9yeQIAAWQAAAozATEBAX8DQCAAIAFqIAEtAIAIIAEtAKAIcyABLQDACHM6AAAgAUEBaiEBIAFBIEkNAAsLC3MDAEGACAsgDGhg1xDK+BTsbQtosqGoVnhLqe8UHFaJv8bQdd6Tdu4AQaAICyDU7b22nc3ioLwx2+BuekxLjd8gifaOsnRKHriZfifdUABBwAgLIEQWjW4GF7+fIbHdfS4bnH/PDenrN+kSxT15ERckeBRk";

async function getAesKey() {
  const wasmBytes = Buffer.from(WASM_BASE64, 'base64');
  const wasmModule = await WebAssembly.instantiate(wasmBytes);
  const { memory, d } = wasmModule.instance.exports;
  d(0); // Generate key at memory offset 0
  const keyBytes = new Uint8Array(memory.buffer, 0, 32);
  return crypto.subtle.importKey('raw', keyBytes.slice(), { name: 'AES-GCM' }, false, ['decrypt']);
}

async function decryptGlb(inputPath, outputPath) {
  const data = await fs.promises.readFile(inputPath);
  
  const iv = data.subarray(0, 12);
  const authTag = data.subarray(12, 28);
  const encrypted = data.subarray(28);
  
  // AES-GCM expects tag appended to ciphertext
  const combined = Buffer.concat([encrypted, authTag]);
  
  const key = await getAesKey();
  
  try {
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv, tagLength: 128 },
      key,
      combined
    );
    await fs.promises.writeFile(outputPath, Buffer.from(decrypted));
    console.log(`Decrypted: ${outputPath} (${decrypted.byteLength} bytes)`);
  } catch (err) {
    console.error('Decryption failed:', err.message);
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.log('Usage: node decrypt_glb.js <path-to-encrypted.glb> [output.glb]');
    console.log('Example: node decrypt_glb.js wlmouse-beast-x-pro.glb beast-x-pro-decrypted.glb');
    process.exit(1);
  }
  
  const inputPath = args[0];
  const outputPath = args[1] || inputPath.replace(/\.glb$/, '-decrypted.glb');
  
  if (!fs.existsSync(inputPath)) {
    // Try fetching from URL
    if (inputPath.startsWith('http')) {
      console.log(`Fetching: ${inputPath}`);
      const response = await fetch(inputPath);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const buffer = Buffer.from(await response.arrayBuffer());
      const tmpPath = '/tmp/encrypted.glb';
      await fs.promises.writeFile(tmpPath, buffer);
      return decryptGlb(tmpPath, outputPath);
    }
    console.error(`File not found: ${inputPath}`);
    process.exit(1);
  }
  
  await decryptGlb(inputPath, outputPath);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
