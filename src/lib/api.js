// Tras un rato sin uso, Replit apaga el servidor y despertarlo puede tardar unos segundos.
const RETRY_DELAYS_MS = [1000, 3000, 6000];

// Avisa a la app que se perdió la conexión: solo recargar la página la recupera (por ejemplo,
// cuando venció la sesión de la protección de Replit y las llamadas reciben su página de acceso).
export const CONNECTION_LOST_EVENT = 'ps:connection-lost';
const connectionLost = () => {
  window.dispatchEvent(new Event(CONNECTION_LOST_EVENT));
  const err = new Error('Could not reach the server. Check your connection and try again.');
  err.network = true;
  return err;
};

const request = async (path, { method = 'GET', body } = {}, attempt = 0) => {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    // Sin respuesta (el servidor se está reiniciando o se cortó la conexión). Las lecturas se
    // pueden repetir sin riesgo; las cargas no se reintentan para que nunca se envíen dos veces.
    if (method === 'GET' && attempt < RETRY_DELAYS_MS.length) {
      await new Promise(r => setTimeout(r, RETRY_DELAYS_MS[attempt]));
      return request(path, { method, body }, attempt + 1);
    }
    throw connectionLost();
  }
  // Una respuesta que no es JSON viene de fuera de la app (la página de acceso de Replit).
  if (!(res.headers.get('content-type') || '').includes('application/json')) throw connectionLost();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
};

export const api = {
  session: () => request('/session'),
  login: (password) => request('/login', { method: 'POST', body: { password } }),
  logout: () => request('/logout', { method: 'POST' }),

  // `without` deja fuera un campo pesado (hoy solo 'weeks', el detalle semanal de utilización).
  getDocs: (collection, without) => request(`/collections/${collection}${without ? `?without=${without}` : ''}`),

  // Reemplaza todos los documentos de la colección que cumplen `where` (todos si se omite).
  replaceDocs: (collection, docs, where) =>
    request(`/collections/${collection}/replace`, { method: 'POST', body: { docs, where } }),

  // Backlogs anteriores, el más nuevo primero, sin sus proyectos: [{ id, takenAt, count }].
  getProjectHistory: () => request('/projects/history'),
  // Un backlog anterior: { id, takenAt, count, projects: { [projectId]: campos } }.
  getSnapshot: (id) => request(`/projects/history/${encodeURIComponent(id)}`),
  // Un proyecto a lo largo de los backlogs anteriores, el más nuevo primero: [{ takenAt, ...campos }].
  getProjectTimeline: (projectId) => request(`/projects/${encodeURIComponent(projectId)}/history`),

  // Respaldo (solo admin): fecha del último, descarga del archivo y restauración desde uno.
  backupStatus: () => request('/backup/status'),
  downloadBackup: async () => {
    const res = await fetch('/api/backup', { credentials: 'same-origin' });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Backup failed (${res.status})`);
    const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'ps-analytics-backup.json';
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return name;
  },
  restoreBackup: (backup) => request('/backup/restore', { method: 'POST', body: backup }),

  askAssistant: (messages, context) => request('/assistant', { method: 'POST', body: { messages, context } }),
};
