# Caucasus University Parking

Phase 1 foundation for the standalone university parking management system. Detailed product rules are in [PROJECT_SPEC.md](PROJECT_SPEC.md) and the supplied [master specification](masterinstruction.odt).

## Run with Docker Compose

Requirements: Docker Engine and the Docker Compose plugin.

```sh
cp .env.example .env
docker compose up --build
```

Open http://localhost:8080. The API health status at `/api/health` includes a PostgreSQL connectivity check. The API container applies Alembic migrations before starting.

To stop services, run `docker compose down`. PostgreSQL data remains in the `postgres_data` volume. To remove that data, use `docker compose down --volumes` only when you intend to erase the local database.

## Configuration

Copy `.env.example` to `.env` and adjust the values for your environment. The example credentials are for local development only. `ALLOWED_EMAIL_DOMAIN` is an initial configurable example and must be confirmed before real registration is implemented. Do not commit `.env` or use example credentials for shared deployment.

## Layout

- `frontend/`: React, TypeScript, Vite, Tailwind CSS, routing, and i18n foundation.
- `backend/`: FastAPI service, SQLAlchemy database setup, and Alembic migration configuration.
- `docker-compose.yml`: PostgreSQL, API, and Nginx-served frontend.

This is the phase 1 foundation, not the completed parking product. Authentication, parking workflows, payments simulation, notifications, and AI demonstrations are scheduled for later phases.