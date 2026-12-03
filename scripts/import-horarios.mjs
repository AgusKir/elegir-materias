/**
 * Updates src/data/horarios.json from a JSON file copied from the browser
 * DevTools console on the "Oferta de Materias" page.
 *
 * Usage:
 *   node scripts/import-horarios.mjs path/to/horarios-raw.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = path.resolve(__dirname, '../src/data/horarios.json');
const RECURSANTES_PATH = path.resolve(__dirname, '../src/data/recursantes.json');

const inputPath = process.argv[2];
if (!inputPath) {
  console.error('Usage: node scripts/import-horarios.mjs <input.json>');
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(path.resolve(inputPath), 'utf8'));

const normalized = {};
const recursantes = [];
for (const [codigo, value] of Object.entries(raw)) {
  const key = String(codigo).trim().padStart(4, '0');
  const comisiones = Array.isArray(value) ? value : value?.comisiones ?? [];
  const isRecursantes = !Array.isArray(value) && Boolean(value?.recursantes);
  const uniqueSorted = [...new Set(comisiones.map((c) => String(c).trim()).filter(Boolean))].sort();
  if (uniqueSorted.length > 0) {
    normalized[key] = uniqueSorted;
  }
  if (isRecursantes) {
    recursantes.push(key);
  }
}

fs.writeFileSync(OUTPUT_PATH, JSON.stringify(normalized, null, 2) + '\n', 'utf8');
fs.writeFileSync(RECURSANTES_PATH, JSON.stringify(recursantes.sort(), null, 2) + '\n', 'utf8');
console.log(`Updated ${OUTPUT_PATH} with ${Object.keys(normalized).length} materias (${recursantes.length} recursantes).`);
