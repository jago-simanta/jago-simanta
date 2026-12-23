// Generate server/books-seed.json from the owner's bookhouse source
// (read-only): ~/workspace/your_files/jago-simanto-app/firebase-hosting/public/books.js
// Usage: node scripts/gen-books-seed.mjs [path-to-books.js]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const src = process.argv[2]
  || path.join(process.env.HOME, 'workspace/your_files/jago-simanto-app/firebase-hosting/public/books.js');
const text = fs.readFileSync(src, 'utf8');
const start = text.indexOf('[');
const end = text.lastIndexOf(']');
if (start < 0 || end <= start) throw new Error('JAGO_BOOKS array not found in ' + src);
const books = JSON.parse(text.slice(start, end + 1));
if (!Array.isArray(books) || !books.length) throw new Error('no books parsed');
let chapters = 0;
for (const b of books) {
  if (!b.id || !b.title || !Array.isArray(b.chapters)) throw new Error('bad book entry: ' + JSON.stringify(b).slice(0, 120));
  chapters += b.chapters.length;
  for (const ch of b.chapters)
    if (!Array.isArray(ch) || ch.length < 2) throw new Error('bad chapter in ' + b.id);
}
const out = path.join(ROOT, 'server', 'books-seed.json');
fs.writeFileSync(out, JSON.stringify(books));
console.log(`books-seed.json written: ${books.length} books, ${chapters} chapters, ${fs.statSync(out).size} bytes`);
