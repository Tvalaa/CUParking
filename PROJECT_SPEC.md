# Caucasus University Parking Management System

This is the project requirements summary derived from the supplied master specification. The original assignment document is kept outside this public repository; consult the provided copy for detailed rules and acceptance criteria.

## Product and deployment

Create a standalone, operational browser application for a university project defense. Target Linux using Docker Compose and PostgreSQL, with a lightweight footprint suitable for an approximately 8 GB VM. Support Georgian and English, light and dark themes, and responsive layouts. The app must not depend on university portal integration, real payment processing, physical sensors, mandatory cloud AI, or large local language models.

## Required capabilities

- One standard user account type with email/password authentication, mandatory email verification by six-digit code, password recovery, secure sessions, and account protection. The user has explicitly removed the four-role system from the current scope.
- Independent registration and authentication, configurable university email domain, mandatory email verification, password recovery, secure sessions, account protection, one vehicle per account, and duplicate plate protection without exposing another user's identity.
- A configurable parking lot seeded with 25 spaces: 15 standard, 4 VIP, 3 accessible, 3 staff-designated. Distinguish category from availability state; provide a contextual lot layout, shared gate and aisle, directions, legend, and clear space details.
- Configurable operating schedules and exceptions; same-day reservations only; reservation conflict and duration rules; cancellation, simulated refund, arrival/departure, no-show, and appeal workflows.
- Configurable hourly pricing with time-of-day and demand effects; timetable import; simulated payments; email provider abstraction and notification preferences.
- Seven real, demonstrable AI disciplines: search, knowledge representation, uncertainty, optimization, machine learning, neural networks for uploaded plate images, and NLP. Document actual algorithms and limitations; optional external AI must be nonessential.
- A single standard-user workflow; reports and audit logs as needed; bilingual UI; theme switching; responsive behavior; demonstration data and defense walkthrough.

## Architecture and implementation sequence

Recommended stack: React + TypeScript frontend; Python + FastAPI backend; SQLAlchemy + Pydantic; Alembic; PostgreSQL; Docker Compose. Keep business rules centralized in the backend and use persistent storage. Implement in the nine phases in the source specification: foundation; authentication/security; parking; reservations/vehicle operations; pricing/email; AI; dashboards/interface; hardening; deployment/documentation.

## Source contract

The supplied assignment document contains the complete reservation timing, pricing, cancellation/refund, no-show, privacy, security, data model, documentation, and acceptance details. The current user direction narrows the role model to one standard user; preserve the other specified business rules unless the user changes them.
