# Volunteer Connect Platform

Full-stack volunteering management platform built with **React**, **TypeScript**, **Tailwind CSS**, **Node.js**, **Express**, **PostgreSQL**, **Prisma ORM**, **JWT (`jsonwebtoken`)**, and **bcrypt**.

---

## Core Features

- **Role-Based Authentication & Sessions**: Student & Organizer registration/login with `bcrypt` password hashing (12 rounds), HS256 JWTs, revocable `auth_sessions`, HTTP-only cookies + Bearer header support, and server-side RBAC.
- **Organizer Verification**: Organizers register as `pending` until verified via an invitation code (`ORGANIZER_VERIFICATION_CODE`) or an Admin Reviewer (`ADMIN_ACCESS_PASSCODE` / first-run claim).
- **Opportunity Catalog & Multi-Facet Filters**: Search and filter by cause, category, location, date, status, and **Weekend Education Activities** (`GET /api/opportunities`).
- **Atomic Capacity & Duplicate Signup Protection**: PostgreSQL transactions enforce one active signup per student per opportunity and block registrations when an opportunity is full (`409 Conflict`).
- **Verified Participation & Attendance Approvals**: Only the verified organizer who owns an opportunity can approve attendance and credit `verified_hours` (`PATCH /api/registrations/:id/attendance`). Students cannot self-approve or edit verified hours (`403 Forbidden`).
- **Smart Notifications & Timezone-Aware Reminders**: Persistent PostgreSQL notifications (`event_update`, `event_cancelled`, `registration_confirmed`, `registration_cancelled`, `attendance_approved`, `attendance_absent`, and `24h` / `event_day` / optional `1h` reminders) with atomic duplicate prevention and background polling.
- **Rule-Based Student Recommendations**: Deterministic `GET /api/recommendations` endpoint matching student profile interests, preferred causes, past participation, and open capacity without external AI calls.

---

## Local Development Setup on Windows

### Prerequisites
1. **Node.js 20+** (LTS recommended) — https://nodejs.org/
2. **PostgreSQL 15+** for Windows — https://www.postgresql.org/download/windows/
   - During installation, remember the password you set for the `postgres` superuser (default port `5432`).

### Step 1: Create the PostgreSQL Database
Open **Command Prompt** or **PowerShell** (or **pgAdmin 4** -> Query Tool) and create the local database:

```powershell
psql -U postgres -h localhost -p 5432 -c "CREATE DATABASE volunteer_connect;"
```

### Step 2: Configure Environment Variables
Copy `.env.example` to `.env` in the project root:

```powershell
copy .env.example .env
```

Edit `.env` with your local PostgreSQL credentials and a strong `JWT_SECRET`:

```env
PORT=3000
NODE_ENV=development
APP_URL="http://localhost:3000"
CORS_ORIGIN="http://localhost:3000"

DATABASE_URL="postgresql://postgres:YOUR_POSTGRES_PASSWORD@localhost:5432/volunteer_connect?schema=public"
JWT_SECRET="replace-with-a-random-32-plus-character-secret"

REMINDER_POLL_INTERVAL_MS=30000
CRON_SECRET=""
ORGANIZER_VERIFICATION_CODE="PARTNER-2026"
ADMIN_ACCESS_PASSCODE=""
```

### Step 3: Install Dependencies, Run Migrations & Seed
```powershell
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run seed
```

### Step 4: Start the Full-Stack App
```powershell
npm run dev
```

Open **http://localhost:3000** in your browser.
- Express serves `/api/*` endpoints and mounts Vite middleware on port `3000`.
- Demo Mode lets you preview Student (`Maya Lin`) and Organizer (`Elena Vance`) flows, or you can register real Student and Organizer accounts stored in PostgreSQL.

### Step 5: Run Automated Tests & Build Checks
Make sure PostgreSQL is running locally, then run:

```powershell
npm test
npm run lint
npm run build
```

---

## REST API Overview

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Server & PostgreSQL health check |
| `POST` | `/api/auth/register/student` | Public | Register a student account (`bcrypt` + JWT) |
| `POST` | `/api/auth/register/organizer` | Public | Register an organizer account |
| `POST` | `/api/auth/login` | Public | Email/password login |
| `POST` | `/api/auth/demo` | Public | Sign into Demo Preview (`student` or `organizer`) |
| `GET` | `/api/auth/me` | Authenticated | Restore active session |
| `POST` | `/api/auth/logout` | Authenticated | Revoke session & clear cookie |
| `GET` / `PUT` | `/api/profile` | Authenticated | View or update user profile & interests |
| `GET` | `/api/store` | Authenticated | Hydrate user workspace store |
| `GET` | `/api/opportunities` | Public | List/filter opportunities (`search`, `cause`, `category`, `location`, `date`, `weekendEducationOnly`, `status`) |
| `GET` | `/api/opportunities/:id` | Public | Get single opportunity details |
| `POST` | `/api/opportunities` | Verified Organizer | Create a new opportunity |
| `PUT` | `/api/opportunities/:id` | Owning Organizer | Edit opportunity & notify registered students of diffs |
| `POST` | `/api/opportunities/:id/cancel` | Owning Organizer | Cancel event, notify students, cancel reminders |
| `DELETE` | `/api/opportunities/:id` | Owning Organizer | Delete opportunity & cancel pending reminders |
| `POST` | `/api/opportunities/:id/register` | Student | Atomically claim open seat & schedule reminders |
| `GET` | `/api/registrations` | Authenticated | List registrations scoped by role |
| `POST` | `/api/registrations/:id/cancel` | Owning Student / Organizer | Cancel signup & release seat |
| `PATCH` | `/api/registrations/:id/signup` | Owning Organizer | Update signup status (`Pending`, `Approved`, `Rejected`, `Cancelled`) |
| `PATCH` | `/api/registrations/:id/attendance` | Owning Organizer | Approve/reject attendance & credit `verified_hours` |
| `POST` | `/api/opportunities/:id/approve-all-pending` | Owning Organizer | Bulk approve pending attendance |
| `GET` | `/api/recommendations` | Student | Rule-based matching against interests & open seats |
| `GET` | `/api/notifications` | Authenticated | Fetch notifications (`all`, `unread`, `updates`) & reminders |
| `PATCH` | `/api/notifications/:id/read` | Authenticated | Mark one notification read |
| `POST` | `/api/notifications/mark-all-read` | Authenticated | Mark all notifications read |
| `GET` / `PUT` | `/api/preferences` | Authenticated | Manage 1-hour reminder preference |
| `POST` | `/api/jobs/process-reminders` | Cron Secret / Auth | Trigger due reminder dispatch |

---

## Reminder Scheduler & Rule-Based Matching

- **Reminder Scheduler**: When a student registers for an opportunity, `ScheduledReminder` rows are created in UTC for `24h` before start, `event_day` (1 hour prior or start-of-day window in the event's IANA timezone), and optionally `1h` before start. In local dev, an in-process timer polls every `REMINDER_POLL_INTERVAL_MS` (default `30000` ms) and claims due rows atomically (`status: 'pending' -> 'sent'`) so duplicates cannot fire.
- **Rule-Based Recommendations**: `GET /api/recommendations` evaluates open opportunities with available capacity (`registeredCount < capacity`) that the student has not already joined, scoring matches on `User.interests`, optional `?causes=...`, previous approved causes, and weekend education alignment.

---

## Deployment Services Needed Later (When Ready to Deploy)

1. **Managed PostgreSQL Database** (e.g., Cloud SQL for PostgreSQL, Neon, Supabase Postgres, or RDS) with `npx prisma migrate deploy`.
2. **Node.js Application Host** (e.g., Cloud Run, Render, Railway, or Fly.io) running `npm run build` and `npm start` with `NODE_ENV=production`, `JWT_SECRET`, `APP_URL`, and `CORS_ORIGIN`.
3. **Scheduled Job / Cron Trigger** calling `POST /api/jobs/process-reminders` with `X-Cron-Secret` header every 1–5 minutes for serverless/auto-scaling hosts where background timers may sleep.
4. **Optional Web Push / Email Delivery**: Configure `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` for browser push notifications, or integrate an SMTP/transactional email provider if off-platform email alerts are needed.
