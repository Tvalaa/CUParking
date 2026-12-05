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

## Local account testing

The first page is registration, with sign-in and password recovery links. Registration and sign-in currently use email and password only. Accounts must confirm their email and sign in before the parking dashboard is available; the API checks this on every protected request. Passwords must be at least 12 characters. A temporary test privacy statement appears on registration and must be replaced before production. When SMTP is not configured in development, verification and reset emails are kept in a local-only development outbox; the UI presents the link for the address just submitted. The development outbox route is disabled outside development. For Gmail-address testing on this computer, set `ALLOWED_EMAIL_DOMAIN=gmail.com` in the ignored `.env` file. This does not send email through Gmail. For actual delivery, configure the optional SMTP values in `.env` with `smtp.gmail.com`, port `587`, your Gmail address, a Google App Password, and a matching sender address. Google requires 2-Step Verification for App Passwords and recommends using Sign in with Google where supported; never use your normal Gmail password here. The committed `.env.example` retains `cu.edu.ge` and contains no credentials; do not commit `.env`.

## Configuration

Copy `.env.example` to `.env`, set `POSTGRES_PASSWORD` to a URL-safe password of your choice, then start Compose. Compose builds the API's database URL from those local variables. Set `ALLOWED_EMAIL_DOMAIN` to the desired test domain locally; confirm the university domain before production. Do not commit `.env`.

## Layout

- `frontend/`: React, TypeScript, Vite, Tailwind CSS, routing, and i18n foundation.
- `backend/`: FastAPI service, SQLAlchemy database setup, and Alembic migration configuration.
- `docker-compose.yml`: PostgreSQL, API, and Nginx-served frontend.

The frontend includes a bilingual responsive campus parking dashboard and email/password account flow. Parking-space occupancy is clearly marked as synthetic. Reservations, payment simulation, notifications, and AI demonstrations remain later implementation phases.
