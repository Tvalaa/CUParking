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

The first page is registration. Registration creates a pending account and sends a six-digit email verification code. The code expires after 10 minutes, is single-use, and is limited to five attempts. An unverified account cannot sign in or access the dashboard. After the first confirmation, later sign-ins use email and password only. There is one account type: user. Passwords must be at least 12 characters. A temporary test privacy statement appears on registration and must be replaced before production. When SMTP is not configured in development, the code and reset email are kept in a local-only development outbox; the page shows the code for testing. This outbox route is disabled outside development. For Gmail-address testing on this computer, set `ALLOWED_EMAIL_DOMAIN=gmail.com` in the ignored `.env` file. For real delivery, use an SMTP provider. Example Brevo settings are `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_USERNAME` (the Brevo SMTP login), `SMTP_PASSWORD` (the Brevo SMTP key, not its API key), and `SMTP_FROM` (a verified sender). Never use your ordinary email account password or share SMTP credentials in chat. The committed `.env.example` has blank secret fields and retains `cu.edu.ge`; do not commit `.env`.

## Parking, reservations, and movement records

Alembic migrations `0004_parking_spaces` and `0005_profile_reservations` create a persistent 25-space demonstration lot and reservation/profile records. The lot contains 15 standard, 4 VIP, 3 accessible, and 3 staff-designated spaces. The authenticated dashboard shows current available, reserved, occupied, and unavailable counts; the detailed lot page includes a 07:00–00:00 schedule by space. A 30-second refresh picks up recorded changes and expires missed arrivals.

Users can update their name, surname, card number, and vehicle plate in My Profile; email is read-only. A verified signed-in user with a vehicle plate may make one active reservation. The backend enforces same-day future times, opening hours, a one-hour minimum, space conflicts, and user ownership. The quote applies standard or VIP hourly rates and the configured peak multiplier, pro-rated by minute. Demo defaults are GEL 2/hour standard, GEL 4/hour VIP, and 1.5× from 16:00–20:00; these can be adjusted through the local environment configuration.

The dashboard lets the user record arrival and departure. Arrival stores the actual time and whether it was early, on time, or late relative to the reservation; departure stores actual duration and releases the space. Missed arrival windows expire reservations and release spaces. Cancellation is allowed before the arrival deadline; the configured five-minute refund rule is recorded as a simulation only. The app does not collect payment or receive physical sensor data, so demo starting states are synthetic and operational states change only through the user actions and reservation expiry logic.

## Configuration

Copy `.env.example` to `.env`, set `POSTGRES_PASSWORD` and `APP_SECRET` (at least 32 random characters), then start Compose. Compose builds the API's database URL from those local variables. Set `ALLOWED_EMAIL_DOMAIN` to the desired test domain locally; confirm the university domain before production. Keep `.env` private and do not commit it.

## Layout

- `frontend/`: React, TypeScript, Vite, Tailwind CSS, routing, and i18n foundation.
- `backend/`: FastAPI service, SQLAlchemy database setup, and Alembic migration configuration.
- `docker-compose.yml`: PostgreSQL, API, and Nginx-served frontend.

The frontend includes a bilingual responsive campus parking dashboard, email/password account flow, profile editing, reservation quotes and booking, arrival/departure recording, and a daily space timeline. Rates and reservation rules are validated and persisted by the backend. Payment processing, physical sensor integration, notifications, and the seven AI demonstrations remain later implementation phases.
