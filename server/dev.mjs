// Dev: run API (port 3000) + Vite dev server (5173, proxies /api)
import { spawn } from 'node:child_process';
const api = spawn(process.execPath, ['server/index.mjs'], { stdio: 'inherit' });
const vite = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite'], { stdio: 'inherit' });
const stop = () => { api.kill(); vite.kill(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
console.log('Dev UI: http://localhost:5173  API: http://localhost:3000');
