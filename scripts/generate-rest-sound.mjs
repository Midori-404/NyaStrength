/**
 * Generates assets/sounds/rest-complete.wav: two short beeps and a higher final beep.
 * 22.05 kHz, 16-bit mono PCM, with short fades to avoid clicks. Run: node scripts/generate-rest-sound.mjs
 */
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';

const RATE = 22050;
const tones = [
  { freq: 880, ms: 110 },
  { freq: 0, ms: 90 },
  { freq: 880, ms: 110 },
  { freq: 0, ms: 90 },
  { freq: 1320, ms: 220 },
];
const samples = [];
for (const { freq, ms } of tones) {
  const n = Math.round((RATE * ms) / 1000);
  const fade = Math.min(Math.round(RATE * 0.008), Math.floor(n / 2));
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / fade, (n - i) / fade);
    samples.push(freq === 0 ? 0 : Math.sin((2 * Math.PI * freq * i) / RATE) * 0.6 * env);
  }
}
const data = Buffer.alloc(samples.length * 2);
samples.forEach((s, i) => data.writeInt16LE(Math.round(s * 32767), i * 2));
const header = Buffer.alloc(44);
header.write('RIFF', 0);
header.writeUInt32LE(36 + data.length, 4);
header.write('WAVE', 8);
header.write('fmt ', 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(1, 22); // mono
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write('data', 36);
header.writeUInt32LE(data.length, 40);
writeFileSync(
  new URL('../assets/sounds/rest-complete.wav', import.meta.url),
  Buffer.concat([header, data]),
);
console.log(`wrote ${samples.length} samples`);
