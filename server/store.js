import pg from 'pg';

// Almacenamiento al estilo Firestore: una fila por documento, con sus campos en JSON.
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS docs (
    collection TEXT  NOT NULL,
    id         TEXT  NOT NULL,
    data       JSONB NOT NULL,
    PRIMARY KEY (collection, id)
  );
  CREATE INDEX IF NOT EXISTS docs_month_idx ON docs (collection, (data->>'month'));
`;

const INSERT_CHUNK = 500;

// El PostgreSQL de Replit cierra las conexiones inactivas y se suspende cuando nadie lo usa.
// pg lo informa como un evento 'error' en el pool; sin un listener, Node lo trata como
// fatal y se reinicia todo el servidor, cortando las peticiones en curso.
export const onIdleClientError = (err) => console.error('PostgreSQL dropped an idle connection (ignored):', err.message);

export const createPgStore = (connectionString) => {
  // Cerramos primero nuestras conexiones inactivas (30 s), así la base casi nunca tiene que hacerlo.
  const pool = new pg.Pool({ connectionString, idleTimeoutMillis: 30_000, keepAlive: true });
  pool.on('error', onIdleClientError);

  return {
    async init() {
      await pool.query(SCHEMA);
    },

    async getDocs(collection) {
      const { rows } = await pool.query('SELECT id, data FROM docs WHERE collection = $1', [collection]);
      return rows.map(r => ({ ...r.data, id: r.id }));
    },

    // Borra los documentos que coinciden e inserta los nuevos en una sola transacción,
    // para que nadie vea un mes reemplazado a medias.
    async replaceDocs(collection, docs, where = {}) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        if (where.month) {
          await client.query("DELETE FROM docs WHERE collection = $1 AND data->>'month' = $2", [collection, where.month]);
        } else {
          await client.query('DELETE FROM docs WHERE collection = $1', [collection]);
        }
        for (let i = 0; i < docs.length; i += INSERT_CHUNK) {
          const chunk = docs.slice(i, i + INSERT_CHUNK);
          const values = [];
          const params = [];
          chunk.forEach((d, j) => {
            values.push(`($1, $${j * 2 + 2}, $${j * 2 + 3})`);
            params.push(d.id, JSON.stringify(d.data));
          });
          await client.query(
            `INSERT INTO docs (collection, id, data) VALUES ${values.join(', ')}
             ON CONFLICT (collection, id) DO UPDATE SET data = EXCLUDED.data`,
            [collection, ...params],
          );
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },

    async getDoc(collection, id) {
      const { rows } = await pool.query('SELECT id, data FROM docs WHERE collection = $1 AND id = $2', [collection, id]);
      return rows[0] ? { ...rows[0].data, id: rows[0].id } : null;
    },

    // Todos los documentos sin un campo de primer nivel (grande).
    async getDocsWithout(collection, field) {
      const { rows } = await pool.query('SELECT id, data - $2::text AS data FROM docs WHERE collection = $1', [collection, field]);
      return rows.map(r => ({ ...r.data, id: r.id }));
    },

    // data[field][key] de cada documento que lo tenga: [{ id, value }].
    async getNested(collection, field, key) {
      const { rows } = await pool.query(
        'SELECT id, data->$2::text->$3::text AS value FROM docs WHERE collection = $1 AND data->$2::text ? $3::text',
        [collection, field, key],
      );
      return rows.map(r => ({ id: r.id, value: r.value }));
    },

    async putDoc(collection, id, data) {
      await pool.query(
        `INSERT INTO docs (collection, id, data) VALUES ($1, $2, $3)
         ON CONFLICT (collection, id) DO UPDATE SET data = EXCLUDED.data`,
        [collection, id, JSON.stringify(data)],
      );
    },

    async deleteDocs(collection, ids) {
      await pool.query('DELETE FROM docs WHERE collection = $1 AND id = ANY($2)', [collection, ids]);
    },

    async close() {
      await pool.end();
    },
  };
};

// Misma interfaz, guardada en memoria. La usan las pruebas.
export const createMemoryStore = () => {
  const data = new Map();
  const col = (name) => {
    if (!data.has(name)) data.set(name, new Map());
    return data.get(name);
  };
  return {
    async init() {},
    async getDocs(collection) {
      return [...col(collection)].map(([id, d]) => ({ ...d, id }));
    },
    async replaceDocs(collection, docs, where = {}) {
      const c = col(collection);
      for (const [id, d] of c) {
        if (!where.month || d.month === where.month) c.delete(id);
      }
      docs.forEach(d => c.set(d.id, d.data));
    },
    async getDoc(collection, id) {
      const d = col(collection).get(id);
      return d ? { ...d, id } : null;
    },
    async getDocsWithout(collection, field) {
      return [...col(collection)].map(([id, d]) => {
        const { [field]: _omit, ...rest } = d;
        return { ...rest, id };
      });
    },
    async getNested(collection, field, key) {
      return [...col(collection)]
        .filter(([, d]) => d[field] && Object.hasOwn(d[field], key))
        .map(([id, d]) => ({ id, value: d[field][key] }));
    },
    async putDoc(collection, id, d) { col(collection).set(id, d); },
    async deleteDocs(collection, ids) { ids.forEach(id => col(collection).delete(id)); },
    async close() {},
  };
};
