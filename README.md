# PS Analytics

Dashboard de utilización y proyectos de Professional Services LATAM.

- **Frontend:** React + Vite + Tailwind + Recharts (`src/`).
- **Backend:** Express (`server/`). Sirve el frontend compilado, guarda los datos en PostgreSQL, valida la contraseña y llama a Gemini para el AI Assistant (la clave nunca llega al navegador).
- **Datos:** tabla `docs` (colección, id, JSON). Colecciones: `ps_entries_v2` (horas por empleado y mes) y `ps_projects_v1` (proyectos de Salesforce).

## Variables de entorno (Secrets en Replit)

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | La crea Replit al agregar la base PostgreSQL. |
| `APP_PASSWORD` | Contraseña de la pantalla de login. |
| `SESSION_SECRET` | Obligatorio, 16 caracteres o más al azar. Firma las sesiones (duran 7 días). |
| `GEMINI_API_KEY` | Clave de Google AI Studio para el AI Assistant. Sin ella, el resto funciona igual. |

## Publicar en Replit

1. En Replit: **Create Repl → Import from GitHub** con este repositorio.
2. En el panel **Database**, crear una base **PostgreSQL** (genera `DATABASE_URL`).
3. En **Secrets**, agregar `APP_PASSWORD`, `SESSION_SECRET` y `GEMINI_API_KEY`.
4. En la **Shell**: `npm install` y luego `npm run import:firestore` para copiar los datos desde la base de Firebase antigua (solo lee; no modifica Firebase). Se puede repetir sin duplicar.
5. **Run** para probar y luego **Publish** (Autoscale). El build y el arranque ya están en `.replit`.

La base de desarrollo y la de producción de Replit son distintas: si se publica, hay que correr el paso 4 también contra la base de producción (o subir los reportes de nuevo desde la app).

## Desarrollo local

```bash
npm install
cp .env.example .env        # completar DATABASE_URL y APP_PASSWORD
npm run dev:server          # API en http://localhost:3000
npm run dev                 # frontend en http://localhost:5173 (redirige /api al servidor)
npm test                    # pruebas del servidor
```
