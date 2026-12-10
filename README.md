# PS Analytics

Dashboard de utilización y proyectos de Professional Services LATAM.

- **Frontend:** React + Vite + Tailwind + Recharts (`src/`).
- **Backend:** Express (`server/`). Sirve el frontend compilado, guarda los datos en PostgreSQL, valida la contraseña y llama a Claude (modelo Claude Haiku 5.5) para el AI Assistant (la clave nunca llega al navegador).
- **Datos:** tabla `docs` (colección, id, JSON). Colecciones: `ps_entries_v2` (horas por empleado y mes) y `ps_projects_v1` (proyectos de Salesforce). Antes de cada carga de proyectos, el servidor guarda el backlog anterior en `ps_projects_history` (máximo 52 fotos); la pestaña **Projects → Changes** compara contra ellas.

## Variables de entorno (Secrets en Replit)

| Variable | Para qué |
|---|---|
| `DATABASE_URL` | La crea Replit al agregar la base PostgreSQL. |
| `APP_PASSWORD` | Contraseña de **solo lectura**: ve todo, pero no puede cargar reportes. |
| `ADMIN_PASSWORD` | Contraseña de **administrador**: además puede cargar reportes (Upload Report y Upload Projects) y descargar o restaurar respaldos. Debe ser distinta de `APP_PASSWORD`. Si falta, nadie puede cargar. |
| `SESSION_SECRET` | Obligatorio, 16 caracteres o más al azar. Firma las sesiones (duran 7 días). |
| `ANTHROPIC_API_KEY` | Clave de la API de Claude (console.anthropic.com) para el AI Assistant. Sin ella, el resto funciona igual. El log del servidor muestra los tokens de cada consulta. |

## Publicar en Replit

1. En Replit: **Create Repl → Import from GitHub** con este repositorio.
2. En el panel **Database**, crear una base **PostgreSQL** (genera `DATABASE_URL`).
3. En **Secrets**, agregar `APP_PASSWORD`, `ADMIN_PASSWORD`, `SESSION_SECRET` y `ANTHROPIC_API_KEY`.
4. En la **Shell**: `npm install` y luego cargar los datos. El proyecto de Firebase original se eliminó el 2026-11-27, así que se cargan desde el respaldo (carpeta con `ps_entries_v2.json` y `ps_projects_v1.json`, guardada fuera del repositorio porque tiene datos de empleados): `npm run import:data -- <carpeta>`. Se puede repetir sin duplicar. También se pueden volver a subir los Excel desde la app.
5. **Run** para probar y luego **Publish** (Autoscale). El build y el arranque ya están en `.replit`.

La base de desarrollo y la de producción de Replit son distintas: si se publica, hay que correr el paso 4 también contra la base de producción (o subir los reportes de nuevo desde la app).

## Respaldo

Replit es la única copia en línea. El admin tiene en el menú lateral **Backup**:

- **Download backup** descarga toda la base (`ps_entries_v2`, `ps_projects_v1` y `ps_projects_history`) en un `.json`. Guardarlo fuera del repositorio (p. ej. OneDrive): tiene datos de empleados. El servidor anota la fecha en `ps_meta`, y el menú marca **Due** si no hay respaldo, si tiene más de 7 días o si hubo una carga después.
- **Restore from a backup** reemplaza todo con el contenido del archivo. Antes descarga automáticamente una copia de lo que hay, por si hay que volver atrás. Funciona contra la base en que corre la app (en la publicada, la de producción).

## Desarrollo local

```bash
npm install
cp .env.example .env        # completar DATABASE_URL y APP_PASSWORD
npm run dev:server          # API en http://localhost:3000
npm run dev                 # frontend en http://localhost:5173 (redirige /api al servidor)
npm test                    # pruebas del servidor
```
