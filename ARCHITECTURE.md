# Architecture

## Phase 1 foundation

The application is a single React/TypeScript browser client served by Nginx, a FastAPI JSON API, and PostgreSQL. Docker Compose runs the three services on a private network. Nginx serves the frontend and proxies `/api/` requests to FastAPI; only the web port is required by a browser. The API connects to PostgreSQL using `DATABASE_URL`.

```mermaid
flowchart LR
  Browser -->|HTTP :8080| Web[Nginx + React SPA]
  Web -->|/api proxy| API[FastAPI]
  API -->|SQLAlchemy| DB[(PostgreSQL)]
  API -->|Alembic migrations| DB
```

The initial API exposes a health endpoint that checks database connectivity. Alembic is configured and the baseline migration is applied at API startup. Product models and business workflows are intentionally introduced in later project phases.

## Decisions

- Use a monolithic API and one relational database to keep deployment lightweight.
- Keep optional integrations behind backend service boundaries and configuration.
- Use environment-based configuration; `.env.example` contains development-only placeholders.
- Keep the public browser entry point at port 8080 and route API calls through the same origin.
