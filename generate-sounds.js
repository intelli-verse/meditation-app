// Generates rain.wav, bowl.wav, ocean.wav as 16-bit PCM mono WAV files
const fs = require('fs');
const path = require('path');

const SR = 22050;  // sample rate

function writeWav(filepath, floatSamples) {
  const n = floatSamples.length;
  const buf = Buffer.alloc(44 + n * 2);

  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);         // PCM
  buf.writeUInt16LE(1, 22);         // mono
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(n * 2, 40);

  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, floatSamples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }

  fs.writeFileSync(filepath, buf);
  const kb = (buf.length / 1024).toFixed(0);
  const sec = (n / SR).toFixed(1);
  console.log(`✓ ${path.basename(filepath)}  ${sec}s  ${kb}KB`);
}

// ── Rain: bandpass-filtered white noise ──────────────────────────────────────
function rain(sec) {
  const n = SR * sec;
  const out = new Float32Array(n);

  // Two-pass biquad bandpass 300–2000Hz
  const f0 = 1000 / SR;          // centre
  const Q  = 0.6;
  const w0 = 2 * Math.PI * f0;
  const alpha = Math.sin(w0) / (2 * Q);
  const cosw0 = Math.cos(w0);

  const b0 =  alpha, b1 = 0, b2 = -alpha;
  const a0 =  1 + alpha, a1 = -2 * cosw0, a2 = 1 - alpha;

  let x1=0, x2=0, y1=0, y2=0;

  for (let i = 0; i < n; i++) {
    const x = (Math.random() * 2 - 1);
    const y = (b0/a0)*x + (b1/a0)*x1 + (b2/a0)*x2
                        - (a1/a0)*y1 - (a2/a0)*y2;
    x2=x1; x1=x; y2=y1; y1=y;
    out[i] = y * 1.8;
  }
  return out;
}

// ── Bowl: 432Hz sine with harmonics + tremolo ─────────────────────────────────
function bowl(sec) {
  const n = SR * sec;
  const out = new Float32Array(n);

  const partials = [
    { f: 216,  a: 0.18 },
    { f: 432,  a: 0.55 },
    { f: 864,  a: 0.22 },
    { f: 1296, a: 0.10 },
    { f: 1728, a: 0.05 },
  ];

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    // Slow tremolo 0.12Hz
    const mod = 1 + 0.07 * Math.sin(2 * Math.PI * 0.12 * t);
    // Fade-in 0.8s
    const env = Math.min(1, t / 0.8);

    let s = 0;
    for (const { f, a } of partials) {
      // Tiny LFO per harmonic for warmth
      const detune = f * (1 + 0.0015 * Math.sin(2 * Math.PI * 0.06 * t + f));
      s += a * Math.sin(2 * Math.PI * detune * t);
    }
    out[i] = s * mod * env * 0.55;
  }
  return out;
}

// ── Ocean: brown noise + wave LFO ─────────────────────────────────────────────
function ocean(sec) {
  const n = SR * sec;
  const raw = new Float32Array(n);

  // Brown noise
  let last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.02 * w) / 1.02;
    raw[i] = last;
  }

  // Lowpass IIR ~600Hz
  const fc = 600 / SR;
  const alpha = fc / (fc + 1);
  let prev = 0;
  const lp = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    prev = alpha * raw[i] + (1 - alpha) * prev;
    lp[i] = prev;
  }

  // Normalize
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(lp[i]));

  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    // Wave rhythm: 0.08Hz, asymmetric (slow build, quick drop)
    const wave = Math.max(0, Math.sin(2 * Math.PI * 0.08 * t));
    const amp = 0.35 + 0.65 * wave;
    out[i] = (lp[i] / peak) * amp * 0.75;
  }
  return out;
}

const dir = path.join(__dirname, 'sounds');

writeWav(path.join(dir, 'rain.wav'),  rain(8));
writeWav(path.join(dir, 'bowl.wav'),  bowl(12));
writeWav(path.join(dir, 'ocean.wav'), ocean(12));

console.log('\nDone. Sound files written to sounds/');
