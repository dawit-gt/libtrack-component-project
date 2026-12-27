# LibTrack — Component-Based University Library Management System

LibTrack is a containerized, microservices-based library management platform built with **NestJS**, **Prisma ORM**, **PostgreSQL**, **RabbitMQ**, and **Next.js 14**.

---

## Architecture Overview

| Component | Service | Port | Owner | Responsibilities |
| :--- | :--- | :--- | :--- | :--- |
| **C1** | `auth-service` (`/services/auth`) | `3001` | Eyob | JWT login, `/auth/verify`, automatic seeding of demo accounts (`auth` schema) |
| **C2** | `catalogue-service` (`/services/catalogue`) | `3002` | Ebawak | Book catalogue, search/filter, Open Library ISBN enrichment, atomic copy counts (`catalogue` schema) |
| **C3** | `borrowing-service` (`/services/borrowing`) | `3003` | Eba | 3-loan cap enforcement, 14-day due dates, returns, overdue scans, RabbitMQ event publishing (`borrowing` schema) |
| **C4** | `notification-service` (`/services/notification`) | `3004` | Dawit T. | RabbitMQ consumer (`libtrack.events` -> `notification.loan.events`), user-scoped inbox (`notification` schema) |
| **C5** | `reports-service` (`/services/reports`) | `3005` | Dawit M. | Librarian KPIs, filtered loan aggregation, ExcelJS (`.xlsx`) & PDFKit (`.pdf`) exports |
| **C6** | `web-client` (`/apps/web`) | `3000` | Fiker | Next.js App Router UI for Members and Librarians |
| **Tests** | `integration.test.js` (`/tests`) | — | Dawit M. | End-to-end integration & OpenAPI contract validation suite |

### Event-Driven Messaging (`RabbitMQ`)

- **Exchange:** `libtrack.events` (`topic`, durable)
- **Queue:** `notification.loan.events` (durable)
- **Routing Keys:** `loan.created`, `loan.returned`, `loan.overdue`
- **Contract:** [`contracts/asyncapi-events.yaml`](./contracts/asyncapi-events.yaml)

---

## Quick Start (Docker Compose)

1. Ensure **Docker** and **Docker Compose** are installed and running.
2. From the `libtrack/` root directory, build and start all services:

```bash
docker-compose up --build
```

3. Access the application:
   - **Web Client:** [http://localhost:3000](http://localhost:3000)
   - **Auth Service:** [http://localhost:3001/health](http://localhost:3001/health)
   - **Catalogue Service:** [http://localhost:3002/health](http://localhost:3002/health)
   - **Borrowing Service:** [http://localhost:3003/health](http://localhost:3003/health)
   - **Notification Service:** [http://localhost:3004/health](http://localhost:3004/health)
   - **Reports Service:** [http://localhost:3005/health](http://localhost:3005/health)
   - **RabbitMQ Management UI:** [http://localhost:15672](http://localhost:15672) (`libtrack` / `libtrack_password`)

---

## Seeded Demo Credentials

On startup, `auth-service` automatically seeds these accounts if they do not exist:

| Role | Name | Email | Password |
| :--- | :--- | :--- | :--- |
| `LIBRARIAN` | Abebe Kebede | `librarian@libtrack.edu` | `Pass123!` |
| `MEMBER` | Sara Tadesse | `student1@libtrack.edu` | `Pass123!` |
| `MEMBER` | Dawit Bekele | `student2@libtrack.edu` | `Pass123!` |

`catalogue-service` also seeds 6 university library books on startup (including *The Pragmatic Programmer* with `availableCopies: 0` for out-of-stock testing).

---

## Running Tests

### 1. Service Unit Tests

Each backend microservice includes Jest unit tests:

```bash
cd services/auth && npm install && npx prisma generate && npm test
cd services/catalogue && npm install && npx prisma generate && npm test
cd services/borrowing && npm install && npx prisma generate && npm test
cd services/notification && npm install && npx prisma generate && npm test
cd services/reports && npm install && npm test
```

### 2. Integration & OpenAPI Contract Tests

With the Docker Compose stack running (`docker-compose up --build`):

```bash
cd tests
npm install
npm test
```

This executes `node --test integration.test.js`, verifying:
- `/health` across all 5 backend services
- Scenario A (login, catalogue search, borrowing, copy decrement, `LoanCreated` isolation)
- Scenario B (0-copy `400` rejection, librarian return, copy increment, `LoanReturned` delivery)
- Scenario C (KPI report JSON, ExcelJS `.xlsx` row verification, PDFKit `.pdf` header verification)
- AJV schema validation against `contracts/openapi-*.yaml`

---

## Third-Party Libraries, APIs & Tooling Citations

- **Open Library Books API** (`https://openlibrary.org/api/books`) — Used by Component C2 (`catalogue-service`) to enrich book title, author, and cover metadata by ISBN.
- **ExcelJS** (`exceljs`) — Used by Component C5 (`reports-service`) and `/tests/integration.test.js` to generate and verify styled `.xlsx` loan reports.
- **PDFKit** (`pdfkit`) — Used by Component C5 (`reports-service`) to generate tabular `.pdf` loan reports in pure Node.js.
- **Docker & Docker Compose** — Containerization and multi-service orchestration for PostgreSQL, RabbitMQ, NestJS microservices, and Next.js.
- **AI-Assisted Development Tools** — Google Antigravity AI coding assistant (powered by Gemini) was used to scaffold services, OpenAPI/AsyncAPI contracts, unit/integration tests, and Next.js UI components.
