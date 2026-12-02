import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { buildDataContext, askGemini } from './assistant.js';
import { snapshotProjects, listSnapshots, getSnapshot, projectHistory } from './history.js';
import { buildBackup, backupError, restoreBackup, getBackupStatus, recordBackup } from './backup.js';

export const COLLECTIONS = ['ps_entries_v2', 'ps_projects_v1'];
const COOKIE = 'ps_session';
const ONE_WEEK_S = 7 * 24 * 60 * 60;

const readCookie = (req, name) => {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
};

const sameSecret = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};

// Logins fallidos permitidos por IP dentro de la ventana antes de responder 429.
const MAX_FAILED_LOGINS = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

// Roles: "viewer" (APP_PASSWORD) solo lee; "admin" (ADMIN_PASSWORD) además puede cargar datos.
const ROLES = ['viewer', 'admin'];

export const createApp = ({ store, password, adminPassword, sessionSecret, geminiKey, staticDir, secureCookie = false, fetchImpl, now = Date.now }) => {
  if (!password) throw new Error('APP_PASSWORD is required');
  if (!sessionSecret || sessionSecret.length < 16) throw new Error('SESSION_SECRET is required (at least 16 characters)');
  if (adminPassword && adminPassword === password) throw new Error('ADMIN_PASSWORD must be different from APP_PASSWORD');

  // La llave mezcla ambas contraseñas: si se cambia cualquiera, se cierran todas las sesiones.
  const signingKey = crypto.createHash('sha256').update(`${sessionSecret}\0${password}\0${adminPassword || ''}`).digest();
  const sign = (payload) => crypto.createHmac('sha256', signingKey).update(payload).digest('hex');

  // Token: "<issuedAt>.<nonce>.<role>.<signature>", válido por una semana.
  const newSessionToken = (role) => {
    const payload = `${now()}.${crypto.randomBytes(16).toString('hex')}.${role}`;
    return `${payload}.${sign(payload)}`;
  };
  // Devuelve el rol de la sesión, o null si no hay una sesión válida.
  const sessionRole = (req) => {
    const token = readCookie(req, COOKIE);
    if (!token) return null;
    const [issuedAt, nonce, role, signature, ...rest] = token.split('.');
    if (!issuedAt || !nonce || !ROLES.includes(role) || !signature || rest.length) return null;
    if (!sameSecret(signature, sign(`${issuedAt}.${nonce}.${role}`))) return null;
    const age = now() - Number(issuedAt);
    return age >= 0 && age < ONE_WEEK_S * 1000 ? role : null;
  };
  const roleForPassword = (pw) => {
    if (adminPassword && sameSecret(pw, adminPassword)) return 'admin';
    if (sameSecret(pw, password)) return 'viewer';
    return null;
  };

  const failedLogins = new Map();
  const tooManyAttempts = (ip) => {
    const entry = failedLogins.get(ip);
    if (!entry) return false;
    if (now() - entry.since > LOGIN_WINDOW_MS) { failedLogins.delete(ip); return false; }
    return entry.count >= MAX_FAILED_LOGINS;
  };
  const recordFailure = (ip) => {
    const entry = failedLogins.get(ip);
    if (!entry || now() - entry.since > LOGIN_WINDOW_MS) failedLogins.set(ip, { count: 1, since: now() });
    else entry.count++;
  };

  const app = express();
  app.disable('x-powered-by');
  // Replit pone un proxy delante de la app; con esto req.ip es la dirección real del cliente.
  app.set('trust proxy', 1);
  // La restauración de un respaldo trae toda la base (con el historial de proyectos), así que
  // usa su propio límite, más alto; el resto de la API se queda en 25 MB.
  const RESTORE_PATH = '/api/backup/restore';
  const smallJson = express.json({ limit: '25mb' });
  app.use((req, res, next) => (req.path === RESTORE_PATH ? next() : smallJson(req, res, next)));

  const cookieFlags = `Path=/; HttpOnly; SameSite=Strict${secureCookie ? '; Secure' : ''}`;

  app.get('/api/session', (req, res) => {
    const role = sessionRole(req);
    res.json(role ? { authenticated: true, role } : { authenticated: false });
  });

  app.post('/api/login', (req, res) => {
    if (tooManyAttempts(req.ip)) return res.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos.' });
    const role = roleForPassword(req.body?.password ?? '');
    if (!role) {
      recordFailure(req.ip);
      return res.status(401).json({ error: 'Invalid password' });
    }
    failedLogins.delete(req.ip);
    res.setHeader('Set-Cookie', `${COOKIE}=${newSessionToken(role)}; Max-Age=${ONE_WEEK_S}; ${cookieFlags}`);
    res.json({ authenticated: true, role });
  });

  app.post('/api/logout', (req, res) => {
    res.setHeader('Set-Cookie', `${COOKIE}=; Max-Age=0; ${cookieFlags}`);
    res.json({ authenticated: false });
  });

  app.use('/api', (req, res, next) => {
    req.role = sessionRole(req);
    return req.role ? next() : res.status(401).json({ error: 'Not authenticated' });
  });
  const adminOnly = (req, res, next) =>
    (req.role === 'admin' ? next() : res.status(403).json({ error: 'Solo el administrador puede cargar o respaldar datos.' }));

  const checkCollection = (req, res, next) =>
    COLLECTIONS.includes(req.params.name) ? next() : res.status(404).json({ error: 'Unknown collection' });

  // `?without=weeks` deja fuera el detalle semanal, que solo usa la vista Weekly y es lo
  // que más pesa de cada mes de utilización.
  const OMITTABLE = ['weeks'];
  app.get('/api/collections/:name', checkCollection, async (req, res, next) => {
    const { without } = req.query;
    if (without !== undefined && !OMITTABLE.includes(without)) return res.status(400).json({ error: `without only supports: ${OMITTABLE.join(', ')}` });
    try {
      res.json(without ? await store.getDocsWithout(req.params.name, without) : await store.getDocs(req.params.name));
    } catch (err) { next(err); }
  });

  app.post('/api/collections/:name/replace', adminOnly, checkCollection, async (req, res, next) => {
    const { docs, where } = req.body || {};
    if (!Array.isArray(docs) || docs.some(d => typeof d?.id !== 'string' || !d.id || typeof d.data !== 'object' || d.data === null)) {
      return res.status(400).json({ error: 'docs must be a list of { id, data }' });
    }
    if (where && (Object.keys(where).some(k => k !== 'month') || typeof where.month !== 'string' || !/^\d{4}-\d{2}$/.test(where.month))) {
      return res.status(400).json({ error: 'where only supports { month: "YYYY-MM" }' });
    }
    try {
      if (req.params.name === 'ps_projects_v1') {
        // El historial es un extra: si falla la foto, la carga igual debe seguir.
        await snapshotProjects(store, now()).catch(err => console.error('Project snapshot failed:', err));
      }
      await store.replaceDocs(req.params.name, docs, where);
      res.json({ replaced: docs.length });
    } catch (err) { next(err); }
  });

  // Respaldo: descarga de toda la base en un JSON (y se anota la fecha) y restauración desde uno.
  app.get('/api/backup/status', adminOnly, async (req, res, next) => {
    try { res.json(await getBackupStatus(store)); } catch (err) { next(err); }
  });

  app.get('/api/backup', adminOnly, async (req, res, next) => {
    try {
      const backup = await buildBackup(store, COLLECTIONS, now());
      await recordBackup(store, backup);
      res.setHeader('Content-Disposition', `attachment; filename="ps-analytics-backup-${backup.createdAt.slice(0, 10)}.json"`);
      res.json(backup);
    } catch (err) { next(err); }
  });

  app.post(RESTORE_PATH, adminOnly, express.json({ limit: '200mb' }), async (req, res, next) => {
    const error = backupError(req.body, COLLECTIONS);
    if (error) return res.status(400).json({ error });
    try {
      res.json({ restored: await restoreBackup(store, req.body) });
    } catch (err) { next(err); }
  });

  app.get('/api/projects/history', async (req, res, next) => {
    try { res.json(await listSnapshots(store)); } catch (err) { next(err); }
  });

  app.get('/api/projects/history/:id', async (req, res, next) => {
    try {
      const snap = await getSnapshot(store, req.params.id);
      return snap ? res.json(snap) : res.status(404).json({ error: 'Snapshot not found' });
    } catch (err) { next(err); }
  });

  app.get('/api/projects/:projectId/history', async (req, res, next) => {
    try { res.json(await projectHistory(store, req.params.projectId)); } catch (err) { next(err); }
  });

  app.post('/api/assistant', async (req, res) => {
    if (!geminiKey) return res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server' });
    const { messages, context = 'all' } = req.body || {};
    if (!Array.isArray(messages) || !messages.length || messages.some(m => typeof m?.content !== 'string')) {
      return res.status(400).json({ error: 'messages is required' });
    }
    if (!['all', 'utilization', 'projects'].includes(context)) return res.status(400).json({ error: 'Unknown context' });
    try {
      const [hours, projects] = await Promise.all([store.getDocs('ps_entries_v2'), store.getDocs('ps_projects_v1')]);
      const dataContext = buildDataContext(context, hours, projects);
      const answer = await askGemini({ apiKey: geminiKey, messages, dataContext, fetchImpl });
      res.json({ answer });
    } catch (err) {
      res.status(502).json({ error: err.message });
    }
  });

  if (staticDir && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(staticDir, 'index.html')));
  }

  // Express solo trata como manejador de errores a una función de 4 argumentos.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
};
