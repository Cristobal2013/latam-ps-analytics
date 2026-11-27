// Copies the utilization and project data into the PostgreSQL database.
//
//   npm run import:firestore            -> reads the old Firebase database (read-only)
//   npm run import:firestore -- <dir>   -> reads ps_entries_v2.json / ps_projects_v1.json from a backup folder
//
// Each collection is replaced as a whole, so the script can be re-run safely.
import fs from 'node:fs';
import path from 'node:path';
import { createPgStore } from '../server/store.js';
import { COLLECTIONS } from '../server/app.js';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCmaHhPh_rM-1oOn0Fb8Dw8Yha3VTZYJks',
  authDomain: 'latamproyect-51db8.firebaseapp.com',
  projectId: 'latamproyect-51db8',
  appId: '1:353505022805:web:79de48f2a2a3e7746955dc',
};
const FIRESTORE_PATH = ['artifacts', 'ps-utilization-v2', 'public', 'data'];

const fromFirestore = async () => {
  const { initializeApp } = await import('firebase/app');
  const { getFirestore, collection, getDocs } = await import('firebase/firestore');
  const db = getFirestore(initializeApp(FIREBASE_CONFIG));
  const out = {};
  for (const name of COLLECTIONS) {
    const snap = await getDocs(collection(db, ...FIRESTORE_PATH, name));
    out[name] = snap.docs.map(d => ({ id: d.id, data: d.data() }));
  }
  return out;
};

const fromDir = (dir) => {
  const out = {};
  for (const name of COLLECTIONS) {
    const rows = JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));
    out[name] = rows.map(({ id, ...data }) => ({ id, data }));
  }
  return out;
};

const dir = process.argv[2];
if (!process.env.DATABASE_URL) { console.error('Missing DATABASE_URL'); process.exit(1); }

const source = dir ? fromDir(dir) : await fromFirestore();
const store = createPgStore(process.env.DATABASE_URL);
await store.init();
for (const name of COLLECTIONS) {
  await store.replaceDocs(name, source[name]);
  const check = await store.getDocs(name);
  console.log(`${name}: ${source[name].length} read, ${check.length} now in PostgreSQL`);
}
await store.close();
process.exit(0);
