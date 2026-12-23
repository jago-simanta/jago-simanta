// JAGO SIMANTA — database backup.
// Copies the SQLite DB (consistent snapshot via VACUUM INTO, safe with WAL)
// to a timestamped file, then verifies integrity of the copy.
//
// Usage:
//   node scripts/backup.mjs [--db path/to.db] [--out backup-dir]
// Defaults: DB_PATH env or data/jago-simanta.db ; out dir: backups/
//
// Restore: stop the server, copy the backup file over the DB path
// (e.g. cp backups/jago-simanta-YYYYMMDD-HHMMSS.db data/jago-simanta.db),
// delete any stale data/jago-simanta.db-wal / -shm files, restart server.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const argVal = (name, fb) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fb;
};
const dbPath = path.resolve(argVal('--db', process.env.DB_PATH || path.join(ROOT, 'data', 'jago-simanta.db')));
const outDir = path.resolve(argVal('--out', path.join(ROOT, 'backups')));

if (!fs.existsSync(dbPath)) {
  console.error(`DB পাওয়া যায়নি: ${dbPath}`);
  console.error('সার্ভার একবার চালালে DB তৈরি হবে, অথবা --db দিয়ে সঠিক পথ দিন।');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
const dest = path.join(outDir, `jago-simanta-${stamp}.db`);

const src = new DatabaseSync(dbPath, { readOnly: true });
try {
  src.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`);
} finally {
  src.close();
}

// Verify the copy: integrity check + table count.
const copy = new DatabaseSync(dest, { readOnly: true });
let integrity = 'unknown', tables = 0, users = 0;
try {
  integrity = copy.prepare('PRAGMA integrity_check').get().integrity_check;
  tables = copy.prepare("SELECT COUNT(*) c FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get().c;
  try { users = copy.prepare('SELECT COUNT(*) c FROM users').get().c; } catch {}
} finally {
  copy.close();
}
const size = fs.statSync(dest).size;
console.log(`Backup তৈরি: ${dest}`);
console.log(`আকার: ${size} bytes | tables: ${tables} | users: ${users} | integrity_check: ${integrity}`);
console.log('');
console.log('Restore করতে:');
console.log('  1. সার্ভার বন্ধ করুন');
console.log(`  2. cp "${dest}" "${dbPath}"`);
console.log(`  3. পুরনো ${dbPath}-wal ও ${dbPath}-shm থাকলে মুছে দিন`);
console.log('  4. সার্ভার আবার চালু করুন (npm start)');
if (integrity !== 'ok') { console.error('সতর্কতা: integrity_check ঠিক নেই!'); process.exit(1); }
