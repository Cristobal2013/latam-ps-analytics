import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createPgStore } from './store.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { DATABASE_URL, APP_PASSWORD, SESSION_SECRET, GEMINI_API_KEY, PORT = 3000, NODE_ENV } = process.env;

if (!DATABASE_URL) { console.error('Missing DATABASE_URL (create a PostgreSQL database in Replit).'); process.exit(1); }
if (!APP_PASSWORD) { console.error('Missing APP_PASSWORD (add it in Replit Secrets).'); process.exit(1); }
if (!SESSION_SECRET || SESSION_SECRET.length < 16) { console.error('Missing SESSION_SECRET of at least 16 characters (add it in Replit Secrets).'); process.exit(1); }
if (!GEMINI_API_KEY) console.warn('GEMINI_API_KEY is not set: the AI Assistant will be disabled.');

const store = createPgStore(DATABASE_URL);
await store.init();

const app = createApp({
  store,
  password: APP_PASSWORD,
  sessionSecret: SESSION_SECRET,
  geminiKey: GEMINI_API_KEY,
  staticDir: path.join(root, 'dist'),
  secureCookie: NODE_ENV === 'production',
});

app.listen(PORT, '0.0.0.0', () => console.log(`PS Analytics listening on http://localhost:${PORT}`));
