// Carga los datos de utilización y de proyectos desde una carpeta de respaldo a PostgreSQL.
//
//   npm run import:data -- <folder>
//
// La carpeta debe tener ps_entries_v2.json y ps_projects_v1.json (listas de { id, ...campos }).
// Cada colección se reemplaza completa, así que el script se puede volver a correr sin problema.
import fs from 'node:fs';
import path from 'node:path';
import { createPgStore } from '../server/store.js';
import { COLLECTIONS } from '../server/app.js';

const dir = process.argv[2];
if (!dir) { console.error('Usage: npm run import:data -- <backup folder>'); process.exit(1); }
if (!process.env.DATABASE_URL) { console.error('Missing DATABASE_URL'); process.exit(1); }

const source = {};
for (const name of COLLECTIONS) {
  const rows = JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
  source[name] = rows.map(({ id, ...data }) => ({ id, data }));
}

const store = createPgStore(process.env.DATABASE_URL);
await store.init();
for (const name of COLLECTIONS) {
  await store.replaceDocs(name, source[name]);
  const check = await store.getDocs(name);
  console.log(`${name}: ${source[name].length} read, ${check.length} now in PostgreSQL`);
}
await store.close();
