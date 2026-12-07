# Agent instructions

## Project scope

Build a standalone browser based parking management system for Caucasus University, following `PROJECT_SPEC.md`. Treat that specification as the product contract. Implement work in phases and preserve existing behavior. Do not broaden scope without a requirement.

## Architecture

- `frontend/`: React, TypeScript, and Vite single page application.
- `backend/`: FastAPI application, Pydantic schemas, SQLAlchemy persistence, and Alembic migrations.
- PostgreSQL is the persistent datastore. Docker Compose is the target deployment path.
- Keep business rules in backend services. The frontend may preview results but the backend owns validation and persisted state.
- Keep the app usable when optional email and AI integrations are unavailable.

## Development conventions

- Use small, typed modules and clear names. Keep API routes under `/api`.
- Store configuration in environment variables; commit only safe examples in `.env.example`.
- Add dependencies only when needed and keep deployment suitable for an approximately 8 GB Linux VM.
- Document setup, configuration, migrations, and behavior changes.

## Security requirements

- Keep one standard user account type; enforce authentication and data ownership in backend endpoints and services.
- Never log passwords, session secrets, reset/verification tokens, or uploaded image contents.
- Hash passwords with Argon2id and use server managed sessions when authentication is implemented.
- Validate input and uploads, protect secrets, and audit sensitive operations.
- Do not claim the system is perfectly secure.

## Database and migrations

- Model normalized relational data with SQLAlchemy.
- Every schema change must use a new Alembic migration. Do not edit an applied migration to change deployed schema.
- Do not silently discard or overwrite user data.

## AI implementation

- Each of the seven required disciplines must have a real, documented, demonstrable implementation.
- Do not relabel ordinary retrieval or static rules as machine learning, neural networks, or optimization.
- Document model inputs, outputs, limitations, and offline behavior.

## Verification workflow

- Follow the project phases in `PROJECT_SPEC.md`.
- Verify changed behavior and report exactly what was run; never claim checks passed without executing them.
- Keep documentation synchronized with implemented behavior.

## Prohibited changes

- No native mobile apps, real payment processing, mandatory cloud AI, unrelated integrations, or unnecessary microservices.
- Do not integrate with the university portal or assume its authentication APIs.
- Do not change specified reservation, pricing, cancellation, or no-show rules silently.
