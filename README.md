# Caucasus University Parking

Phase 1 foundation for the standalone university parking management system. Product requirements are summarized in [PROJECT_SPEC.md](PROJECT_SPEC.md). The source assignment document is kept outside this public repository.

## Run with Docker Compose

Requirements: Docker Engine and the Docker Compose plugin.

```sh
cp .env.example .env
docker compose up --build
```

Open [http://localhost:8080](http://localhost:8080). The API health status at `/api/health` includes a PostgreSQL connectivity check. The API container applies Alembic migrations before starting.

To stop services, run `docker compose down`. PostgreSQL data remains in the `postgres_data` volume. To remove that data, use `docker compose down --volumes` only when you intend to erase the local database.

## Configuration

Copy `.env.example` to `.env`, set `POSTGRES_PASSWORD` to a URL-safe password of your choice, then start Compose. Compose builds the API's database URL from those local variables. `ALLOWED_EMAIL_DOMAIN` is an initial configurable example and must be confirmed before real registration is implemented. Do not commit `.env`.

## Layout

- `frontend/`: React, TypeScript, Vite, Tailwind CSS, routing, and i18n foundation.
- `backend/`: FastAPI service, SQLAlchemy database setup, and Alembic migration configuration.
- `docker-compose.yml`: PostgreSQL, API, and Nginx-served frontend.

The frontend includes a bilingual campus parking dashboard and registration/sign-in design preview. Parking-space occupancy is clearly marked as synthetic. Authentication, reservations, payments simulation, notifications, and AI demonstrations remain later implementation phases; the auth form explains that it does not yet create accounts.
