const request = async (path, { method = 'GET', body } = {}) => {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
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

  getDocs: (collection) => request(`/collections/${collection}`),

  // Replaces every doc in the collection that matches `where` (all docs when omitted).
  replaceDocs: (collection, docs, where) =>
    request(`/collections/${collection}/replace`, { method: 'POST', body: { docs, where } }),

  // Earlier project backlogs, newest first, without their projects: [{ id, takenAt, count }].
  getProjectHistory: () => request('/projects/history'),
  // One earlier backlog: { id, takenAt, count, projects: { [projectId]: fields } }.
  getSnapshot: (id) => request(`/projects/history/${encodeURIComponent(id)}`),
  // One project across earlier backlogs, newest first: [{ takenAt, ...fields }].
  getProjectTimeline: (projectId) => request(`/projects/${encodeURIComponent(projectId)}/history`),

  askAssistant: (messages, context) => request('/assistant', { method: 'POST', body: { messages, context } }),
};
