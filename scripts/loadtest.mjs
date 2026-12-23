// JAGO SIMANTA — simple local load test.
// Boots the server on a temp DB/port, registers one user, then fires N
// requests (half /api/health, half authenticated /api/feed) with bounded
// concurrency and reports throughput + latency. Local machine numbers only —
// not a production capacity claim.
//
// Usage: node scripts/loadtest.mjs [--requests 300] [--concurrency 20] [--port 3217]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const argVal = (name, fb) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : fb;
};
const N = Math.max(10, argVal('--requests', 300));
const CONCURRENCY = Math.max(1, argVal('--concurrency', 20));
const PORT = argVal('--port', 3217);
const BASE = `http://localhost:${PORT}/api`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jago-load-'));
const server = spawn(process.execPath, ['server/index.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), DB_PATH: path.join(tmp, 'load.db') },
  stdio: ['ignore', 'pipe', 'pipe'],
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE + '/health'); if (r.ok) break; } catch {}
    await wait(200);
  }
  const reg = await fetch(BASE + '/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Load Test', email: 'load@test.local', password: 'secret-load' }),
  }).then((r) => r.json());
  const token = reg.token;
  // a few posts so /feed does real work
  for (let i = 0; i < 5; i++) {
    await fetch(BASE + '/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ type: 'text', body: 'load test post ' + i + ' #loadtest' }),
    });
  }

  const latencies = [];
  let errors = 0, done = 0;
  const started = Date.now();
  async function worker() {
    while (done < N) {
      const idx = done++;
      if (idx >= N) break;
      const t0 = Date.now();
      try {
        const res = idx % 2 === 0
          ? await fetch(BASE + '/health')
          : await fetch(BASE + '/feed', { headers: { Authorization: 'Bearer ' + token } });
        await res.arrayBuffer();
        if (!res.ok) errors++;
      } catch { errors++; }
      latencies.push(Date.now() - t0);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const elapsedMs = Date.now() - started;
  latencies.sort((a, b) => a - b);
  const pct = (p) => latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * p))];
  const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
  console.log(`Load test: ${N} requests (health+feed), concurrency ${CONCURRENCY}, port ${PORT} (temp DB)`);
  console.log(`সময়: ${elapsedMs} ms | throughput: ${(N / (elapsedMs / 1000)).toFixed(1)} req/s`);
  console.log(`latency avg: ${avg.toFixed(1)} ms | p50: ${pct(0.5)} ms | p95: ${pct(0.95)} ms | max: ${latencies[latencies.length - 1]} ms`);
  console.log(`errors: ${errors}/${N}`);
  if (errors) process.exitCode = 1;
} finally {
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
